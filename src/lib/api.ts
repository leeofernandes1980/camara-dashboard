import type {
  Deputado,
  DeputadoDetalhe,
  Despesa,
  Votacao,
  VotacaoDeputado,
  Voto,
  Orientacao,
  Orgao,
  OrgaoMembro,
  Discurso,
  Proposicao,
  ProposicaoDetalhe,
  AutorProposicao,
  TramitacaoProposicao,
  PartidoItem,
  Partido,
  Evento,
  PaginatedResponse,
} from './types'
import { contarDivergenciasDocumentoGlosa } from './despesas'
import { juntarSemDuplicar, legislaturasDoAno } from './legislaturas'
import { ApiCamaraError, comContexto } from './erros'
import { lerRetryAfter } from './ranking/repeticao'

const BASE_URL = 'https://dadosabertos.camara.leg.br/api/v2'
const defaultHeaders = { Accept: 'application/json' }

function buildUrl(path: string, params?: Record<string, string | number | undefined>): string {
  const url = new URL(`${BASE_URL}${path}`)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') {
        url.searchParams.append(key, String(value))
      }
    }
  }
  return url.toString()
}

/** Tempo máximo de cada chamada à API da Câmara, somando a tentativa e a repetição (inclui a leitura do corpo). */
export const TIMEOUT_MS = 15_000

/** Espera antes da repetição de uma falha transitória (conexão, timeout, 5xx). */
export const ESPERA_REPETICAO_MS = 500

/** Espera antes de repetir um 429 quando a API não manda Retry-After: sorteio entre o mínimo e o máximo. */
export const ESPERA_429_MIN_MS = 1_000
export const ESPERA_429_MAX_MS = 2_000

/** Só repete se, depois da espera, ainda sobrarem pelo menos isto do TIMEOUT_MS. */
export const PRAZO_MINIMO_REPETICAO_MS = 2_000

/**
 * Limite da primeira tentativa: o que sobra do TIMEOUT_MS fica para a repetição quando
 * a primeira estoura o tempo (se ela falhar rápido, a repetição usa quase todo o prazo).
 */
export const PRIMEIRA_TENTATIVA_MS = 10_000

/** Falha transitória (vale 1 repetição): conexão, timeout, 5xx e 429. Não repete os outros 4xx. */
function transitoria(err: ApiCamaraError): boolean {
  if (err.tipo === 'http') return (err.status ?? 0) >= 500 || err.status === 429
  return true
}

/** 429: respeita Retry-After; sem ele, 1 a 2 s com jitter. Demais falhas: ESPERA_REPETICAO_MS. */
export function esperaAntesDeRepetir(err: ApiCamaraError, aleatorio: () => number = Math.random): number {
  if (err.status !== 429) return ESPERA_REPETICAO_MS
  return err.retryAfterMs ?? ESPERA_429_MIN_MS + Math.floor(aleatorio() * (ESPERA_429_MAX_MS - ESPERA_429_MIN_MS))
}

/**
 * Faz a requisição com timeout e converte qualquer falha em ApiCamaraError.
 * `ler` consome a resposta ainda dentro do prazo (o corpo também pode travar).
 * Em falha transitória repete uma vez, sempre dentro do TIMEOUT_MS total.
 */
async function requisitar<T>(url: string, init: RequestInit, ler: (res: Response) => Promise<T>): Promise<T> {
  const inicio = Date.now()
  try {
    return await tentar(url, init, ler, Math.min(PRIMEIRA_TENTATIVA_MS, TIMEOUT_MS))
  } catch (err) {
    if (!(err instanceof ApiCamaraError)) throw err
    const espera = esperaAntesDeRepetir(err)
    const prazoOk = Date.now() - inicio + espera + PRAZO_MINIMO_REPETICAO_MS <= TIMEOUT_MS
    const repete = transitoria(err) && prazoOk
    registrarFalha(1, err, Date.now() - inicio, repete ? `repetindo em ${espera} ms` : transitoria(err) ? 'sem prazo para repetir' : 'sem repetição')
    if (!repete) throw err
    await new Promise((r) => setTimeout(r, espera))
    const inicio2 = Date.now()
    try {
      const dados = await tentar(url, init, ler, TIMEOUT_MS - (Date.now() - inicio))
      console.warn(`[api-camara] repetição funcionou em ${Date.now() - inicio2} ms — ${url}`)
      return dados
    } catch (err2) {
      if (err2 instanceof ApiCamaraError) registrarFalha(2, err2, Date.now() - inicio2, 'desistiu')
      throw err2
    }
  }
}

/** Log de servidor: qual chamada falhou e de que classe (rede, timeout ou http), para achar padrões. */
function registrarFalha(tentativa: number, err: ApiCamaraError, ms: number, destino: string) {
  const status = err.status ? ` status=${err.status}` : ''
  console.warn(`[api-camara] ${tentativa}ª tentativa falhou: classe=${err.tipo}${status} em ${ms} ms (${destino}) — ${err.detalhe}`)
}

async function tentar<T>(
  url: string,
  init: RequestInit,
  ler: (res: Response) => Promise<T>,
  limiteMs: number
): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), limiteMs)
  try {
    // `signal` só desliga a memoização por renderização; o cache de dados continua valendo
    const res = await fetch(url, { headers: defaultHeaders, ...init, signal: ctrl.signal })
    if (!res.ok) {
      const retryAfter = res.status === 429 ? lerRetryAfter(res.headers?.get?.('retry-after') ?? null) : null
      throw new ApiCamaraError('http', `HTTP ${res.status} — ${url}`, res.status, retryAfter)
    }
    return await ler(res)
  } catch (err) {
    if (err instanceof ApiCamaraError) throw err
    if (ctrl.signal.aborted) throw new ApiCamaraError('timeout', `Sem resposta em ${limiteMs / 1000}s — ${url}`)
    const causa = (err as { cause?: { code?: string; message?: string } })?.cause
    const sufixo = causa ? ` (${causa.code ?? causa.message})` : ''
    throw new ApiCamaraError('rede', `${(err as Error)?.message ?? String(err)}${sufixo} — ${url}`)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Como apiFetch, mas uma 1ª página vazia pode ser a instabilidade da API (200 com lista vazia):
 * confirma sem cache antes de aceitá-la, para uma lista vazia não ficar em cache até o revalidate.
 */
async function apiFetchConfirmandoVazio<T extends { dados: unknown[] }>(url: string, revalidate: number, pagina: number): Promise<T> {
  const res = await apiFetch<T>(url, revalidate)
  if (res.dados.length > 0 || pagina > 1) return res
  return apiFetch<T>(url)
}

async function apiFetch<T>(url: string, revalidate?: number): Promise<T> {
  // No Vercel (Next.js 16), o Runtime/Data Cache só passa a persistir fetches
  // entre invocações serverless com `cache: 'force-cache'` explícito — só
  // `next.revalidate` não é suficiente (ver docs/runtime-cache do Vercel).
  const cacheOpt: RequestInit = revalidate
    ? ({ cache: 'force-cache', next: { revalidate } } as RequestInit)
    : { cache: 'no-store' }
  return requisitar(url, cacheOpt, (res) => res.json() as Promise<T>)
}

// ── Deputados ────────────────────────────────────────────

export async function fetchDeputados(params?: {
  siglaUF?: string
  siglaPartido?: string
  nome?: string
  siglaSexo?: string
  itens?: number
  pagina?: number
}): Promise<PaginatedResponse<Deputado>> {
  try {
    return await apiFetch(buildUrl('/deputados', params as Record<string, string | number | undefined>), 3600)
  } catch (err) {
    throw comContexto(err, `Falha ao buscar deputados`)
  }
}

export async function fetchTodosDeputados(): Promise<Deputado[]> {
  const todos: Deputado[] = []
  let pagina = 1
  while (true) {
    const res = await fetchDeputados({ itens: 100, pagina })
    todos.push(...res.dados)
    if (!res.links.some((l) => l.rel === 'next')) break
    pagina++
  }
  return todos
}

export async function fetchDeputado(id: number): Promise<{ dados: DeputadoDetalhe }> {
  try {
    return await apiFetch(buildUrl(`/deputados/${id}`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar deputado ${id}`)
  }
}

export async function fetchDespesasDeputado(
  id: number,
  params?: { ano?: number; mes?: number; itens?: number; pagina?: number; idLegislatura?: number }
): Promise<PaginatedResponse<Despesa>> {
  try {
    // Anos fechados não mudam mais: cache longo. Ano corrente ainda recebe lançamentos: cache curto.
    const revalidate = params?.ano && params.ano < new Date().getFullYear() ? 86400 : 3600
    const url = buildUrl(`/deputados/${id}/despesas`, params as Record<string, string | number | undefined>)
    const res = await apiFetch<PaginatedResponse<Despesa>>(url, revalidate)
    if (res.dados.length > 0 || (params?.pagina ?? 1) > 1) return res

    // A API da Câmara responde 200 com "dados: []" de forma intermitente (instabilidade
    // observada no endpoint), e um resultado vazio ficaria em cache até o revalidate acima
    // expirar. Confirma sem cache antes de aceitar que realmente não há despesas.
    return await apiFetch<PaginatedResponse<Despesa>>(url)
  } catch (err) {
    throw comContexto(err, `Falha ao buscar despesas do deputado ${id}`)
  }
}

export async function fetchDiscursosDeputado(
  id: number,
  params?: { dataInicio?: string; dataFim?: string; itens?: number; pagina?: number }
): Promise<PaginatedResponse<Discurso>> {
  try {
    return await apiFetch(buildUrl(`/deputados/${id}/discursos`, params as Record<string, string | number | undefined>))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar discursos do deputado ${id}`)
  }
}

export async function fetchVotacoesDeputado(
  id: number,
  params?: { dataInicio?: string; dataFim?: string; itens?: number; pagina?: number }
): Promise<PaginatedResponse<VotacaoDeputado>> {
  try {
    return await apiFetch(buildUrl(`/deputados/${id}/votacoes`, params as Record<string, string | number | undefined>))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar votações do deputado ${id}`)
  }
}

export async function fetchOrgaosDeputado(id: number): Promise<PaginatedResponse<OrgaoMembro>> {
  try {
    return await apiFetch(buildUrl(`/deputados/${id}/orgaos`, { itens: 100 }))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar órgãos do deputado ${id}`)
  }
}

export async function fetchProposicoesDeputado(
  id: number,
  params?: { itens?: number; pagina?: number }
): Promise<PaginatedResponse<Proposicao>> {
  try {
    return await apiFetch(buildUrl('/proposicoes', {
      idDeputadoAutor: id,
      itens: params?.itens ?? 20,
      pagina: params?.pagina ?? 1,
      ordem: 'DESC',
      ordenarPor: 'ano',
    }))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar proposições do deputado ${id}`)
  }
}

// ── Votações ─────────────────────────────────────────────

export async function fetchVotacoes(params?: {
  dataInicio?: string
  dataFim?: string
  idOrgao?: number
  // Sem `aprovacao`: a API responde 400 a esse parâmetro (filtrar localmente).
  itens?: number
  pagina?: number
  ordem?: 'ASC' | 'DESC'
  ordenarPor?: string
}): Promise<PaginatedResponse<Votacao>> {
  try {
    return await apiFetch(buildUrl('/votacoes', params as Record<string, string | number | undefined>))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar votações`)
  }
}

/**
 * Todas as votações do filtro, seguindo a paginação (cache de 15 min).
 * Útil para contagens: a API não aceita filtrar por `aprovacao` (responde 400).
 */
export async function fetchTodasVotacoes(
  params: { dataInicio?: string; dataFim?: string; idOrgao?: number },
  maxPaginas = 20,
  revalidate = 900
): Promise<Votacao[]> {
  const todas: Votacao[] = []
  for (let pagina = 1; pagina <= maxPaginas; pagina++) {
    let res: PaginatedResponse<Votacao>
    try {
      res = await apiFetchConfirmandoVazio(buildUrl('/votacoes', { ...params, itens: 100, pagina }), revalidate, pagina)
    } catch (err) {
      throw comContexto(err, `Falha ao buscar votações`)
    }
    todas.push(...res.dados)
    if (!res.links.some((l) => l.rel === 'next')) break
  }
  return todas
}

/**
 * Votações do filtro (a página pedida) e o total do filtro, numa única requisição:
 * o total vem do cabeçalho X-Total-Count. Substitui fetchVotacoes + fetchTotalVotacoes.
 * Lança se o cabeçalho faltar ou se a resposta for incoerente (lista vazia com total > 0).
 */
export async function fetchVotacoesComTotal(
  params: { dataInicio?: string; dataFim?: string; idOrgao?: number; itens?: number; ordem?: 'ASC' | 'DESC'; ordenarPor?: string },
  revalidate?: number
): Promise<{ dados: Votacao[]; total: number }> {
  const url = buildUrl('/votacoes', params as Record<string, string | number | undefined>)
  const ler = async (res: Response) => {
    const cabecalho = res.headers.get('x-total-count')
    const total = Number(cabecalho)
    if (cabecalho === null || !Number.isFinite(total)) throw new ApiCamaraError('http', `Cabeçalho X-Total-Count ausente — ${url}`)
    const corpo = (await res.json()) as PaginatedResponse<Votacao>
    if (corpo.dados.length === 0 && total > 0) throw new ApiCamaraError('http', `Lista vazia com X-Total-Count ${total} — ${url}`)
    return { dados: corpo.dados, total }
  }
  const cache = revalidate ? ({ cache: 'force-cache', next: { revalidate } } as RequestInit) : { cache: 'no-store' as const }
  try {
    const res = await requisitar(url, cache, ler)
    // Resultado vazio pode ser a instabilidade da API (200 com lista vazia): confirma sem cache.
    if (revalidate && res.dados.length === 0) return await requisitar(url, { cache: 'no-store' }, ler)
    return res
  } catch (err) {
    throw comContexto(err, 'Falha ao buscar votações')
  }
}

/** Total de votações do filtro, lido do cabeçalho X-Total-Count (1 item baixado). */
export async function fetchTotalVotacoes(params: {
  dataInicio?: string
  dataFim?: string
  idOrgao?: number
}): Promise<number> {
  const url = buildUrl('/votacoes', { ...params, itens: 1 })
  try {
    return await requisitar(url, { cache: 'no-store' }, async (res) => {
      const cabecalho = res.headers.get('x-total-count')
      const total = Number(cabecalho)
      if (cabecalho === null || !Number.isFinite(total)) throw new ApiCamaraError('http', `Cabeçalho X-Total-Count ausente — ${url}`)
      return total
    })
  } catch (err) {
    throw comContexto(err, 'Falha ao contar votações')
  }
}

export async function fetchVotacao(id: string): Promise<{ dados: Votacao }> {
  try {
    return await apiFetch(buildUrl(`/votacoes/${id}`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar votação ${id}`)
  }
}

export async function fetchVotos(id: string): Promise<PaginatedResponse<Voto>> {
  try {
    return await apiFetch(buildUrl(`/votacoes/${id}/votos`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar votos da votação ${id}`)
  }
}

export async function fetchOrientacoes(id: string): Promise<PaginatedResponse<Orientacao>> {
  try {
    return await apiFetch(buildUrl(`/votacoes/${id}/orientacoes`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar orientações da votação ${id}`)
  }
}

// ── Proposições ──────────────────────────────────────────

export async function fetchProposicoes(params?: {
  siglaTipo?: string
  numero?: number
  ano?: number
  autor?: string
  idDeputadoAutor?: number
  tema?: number
  keywords?: string
  itens?: number
  pagina?: number
  ordem?: string
  ordenarPor?: string
}, revalidate?: number): Promise<PaginatedResponse<Proposicao>> {
  try {
    return await apiFetch(buildUrl('/proposicoes', params as Record<string, string | number | undefined>), revalidate)
  } catch (err) {
    throw comContexto(err, `Falha ao buscar proposições`)
  }
}

export async function fetchProposicao(id: number): Promise<{ dados: ProposicaoDetalhe }> {
  try {
    return await apiFetch(buildUrl(`/proposicoes/${id}`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar proposição ${id}`)
  }
}

export async function fetchAutoresProposicao(id: number): Promise<PaginatedResponse<AutorProposicao>> {
  try {
    return await apiFetch(buildUrl(`/proposicoes/${id}/autores`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar autores da proposição ${id}`)
  }
}

export async function fetchTramitacoesProposicao(id: number): Promise<PaginatedResponse<TramitacaoProposicao>> {
  try {
    return await apiFetch(buildUrl(`/proposicoes/${id}/tramitacoes`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar tramitações da proposição ${id}`)
  }
}

// ── Partidos ─────────────────────────────────────────────

export async function fetchPartidos(params?: { itens?: number; pagina?: number }, revalidate?: number): Promise<PaginatedResponse<PartidoItem>> {
  try {
    return await apiFetch(buildUrl('/partidos', { itens: 100, ...params } as Record<string, string | number | undefined>), revalidate)
  } catch (err) {
    throw comContexto(err, `Falha ao buscar partidos`)
  }
}

export async function fetchPartido(id: number): Promise<{ dados: Partido }> {
  try {
    return await apiFetch(buildUrl(`/partidos/${id}`))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar partido ${id}`)
  }
}

export async function fetchMembrosPartido(
  id: number,
  params?: { itens?: number; pagina?: number }
): Promise<PaginatedResponse<Deputado>> {
  try {
    return await apiFetch(buildUrl(`/partidos/${id}/membros`, params as Record<string, string | number | undefined>))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar membros do partido ${id}`)
  }
}

// ── Órgãos ───────────────────────────────────────────────

export async function fetchOrgaos(params?: { itens?: number; pagina?: number }): Promise<PaginatedResponse<Orgao>> {
  try {
    return await apiFetch(buildUrl('/orgaos', { itens: 100, ...params } as Record<string, string | number | undefined>))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar órgãos`)
  }
}

// ── Eventos / Sessões ────────────────────────────────────

export async function fetchEventos(params?: {
  dataInicio?: string
  dataFim?: string
  idOrgao?: number
  itens?: number
  pagina?: number
}): Promise<PaginatedResponse<Evento>> {
  try {
    return await apiFetch(buildUrl('/eventos', params as Record<string, string | number | undefined>))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar eventos`)
  }
}

// ── Rankings (batch fetching) ────────────────────────────

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Todos os lançamentos do ano, seguindo o link "next" (antes só a 1ª página de 100
 * era somada). Páginas em sequência para não multiplicar a carga sobre a API; cada
 * página tem uma nova tentativa após `esperaMs`.
 *
 * A API filtra despesas por legislatura (sem `idLegislatura`, só a atual) e janeiro
 * pertence à legislatura anterior: busca cada legislatura do ano e junta sem duplicar.
 */
export async function fetchTodasDespesasDeputado(id: number, ano: number, esperaMs = 1000): Promise<Despesa[]> {
  const porLegislatura: Despesa[][] = []
  for (const idLegislatura of legislaturasDoAno(ano)) {
    const daLegislatura: Despesa[] = []
    for (let pagina = 1; pagina <= 50; pagina++) {
      let res: PaginatedResponse<Despesa>
      try {
        res = await fetchDespesasDeputado(id, { ano, itens: 100, pagina, idLegislatura })
      } catch {
        await esperar(esperaMs)
        res = await fetchDespesasDeputado(id, { ano, itens: 100, pagina, idLegislatura })
      }
      daLegislatura.push(...res.dados)
      if (!res.links.some((l) => l.rel === 'next')) break
    }
    porLegislatura.push(daLegislatura)
  }
  const todas = juntarSemDuplicar(porLegislatura)
  // Conferência da regra de sinal contra documento − glosa: só log de servidor, nunca na tela
  const divergentes = contarDivergenciasDocumentoGlosa(todas)
  if (divergentes > 0) {
    console.warn(
      `[despesas] deputado ${id}, ${ano}: ${divergentes} de ${todas.length} lançamento(s) divergem mais de R$ 1,00 entre valorLiquido corrigido e documento − glosa`
    )
  }
  return todas
}

export async function fetchTodosDeputadosFiltrados(params: {
  siglaSexo?: 'F' | 'M'
  siglaUF?: string
  siglaPartido?: string
}): Promise<Deputado[]> {
  const todos: Deputado[] = []
  let pagina = 1
  while (true) {
    const res = await fetchDeputados({ ...params, itens: 100, pagina })
    todos.push(...res.dados)
    if (!res.links.some((l) => l.rel === 'next')) break
    pagina++
  }
  return todos
}

export async function fetchVotacoesRecentes(itens = 100): Promise<PaginatedResponse<Votacao>> {
  try {
    return await apiFetch(buildUrl('/votacoes', {
      dataInicio: (() => { const d = new Date(); d.setDate(d.getDate() - 90); return d.toISOString().slice(0, 10) })(),
      dataFim:    new Date().toISOString().slice(0, 10),
      itens,
      ordem: 'DESC',
      ordenarPor: 'dataHoraRegistro',
    }))
  } catch (err) {
    throw comContexto(err, `Falha ao buscar votações recentes`)
  }
}
