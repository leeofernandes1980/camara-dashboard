import { contarDivergenciasDocumentoGlosa, valorDespesa } from '../despesas'
import type { Despesa } from '../types'
import { mapearComConcorrencia } from './concorrencia'

/** Uma linha do ranking: só dados agregados, sem os lançamentos. */
export interface DeputadoSnapshot {
  id: number
  nome: string
  partido: string
  uf: string
  foto: string
  /** Soma do ano em reais, arredondada ao centavo (valorLiquido com sinal corrigido). */
  total: number
  lancamentos: number
}

export interface SnapshotRanking {
  versao: 1
  ano: number
  geradoEm: string
  fonte: string
  completo: boolean
  deputadosTotal: number
  deputadosAnalisados: number
  /** Ids dos deputados que ficaram fora (só quando `completo` é false). */
  faltantes: number[]
  /** Ordenados do maior para o menor total. */
  deputados: DeputadoSnapshot[]
}

export const FONTE_SNAPSHOT =
  'API de Dados Abertos da Câmara dos Deputados — /deputados e /deputados/{id}/despesas'

interface Pagina<T> {
  dados: T[]
  links: Array<{ rel: string; href: string }>
}

interface DeputadoApi {
  id: number
  nome: string
  siglaPartido: string
  siglaUf: string
  urlFoto: string
}

/** Busca JSON de uma URL da API; deve lançar em falha (e já repetir, se for o caso). */
export type BuscarJson = <T>(url: string) => Promise<T>

export const API_CAMARA = 'https://dadosabertos.camara.leg.br/api/v2'

async function todasAsPaginas<T>(buscar: BuscarJson, urlInicial: (pagina: number) => string, maxPaginas = 50) {
  const itens: T[] = []
  for (let p = 1; p <= maxPaginas; p++) {
    const res = await buscar<Pagina<T>>(urlInicial(p))
    itens.push(...res.dados)
    if (!res.links.some((l) => l.rel === 'next')) break
  }
  return itens
}

export interface OpcoesGeracao {
  buscarJson: BuscarJson
  concorrencia?: number
  agora?: () => Date
  aoProgredir?: (feitos: number, total: number) => void
  /** Conferência documento − glosa (> R$ 1,00) por deputado, só para log; não vai para o snapshot. */
  aoConferir?: (id: number, divergentes: number) => void
}

/** Gera o ranking de um ano. Deputados cuja busca falhou entram em `faltantes`. */
export async function gerarRankingAno(ano: number, opcoes: OpcoesGeracao): Promise<SnapshotRanking> {
  const { buscarJson, concorrencia = 6, agora = () => new Date(), aoProgredir, aoConferir } = opcoes
  const deputados = await todasAsPaginas<DeputadoApi>(
    buscarJson,
    (p) => `${API_CAMARA}/deputados?itens=100&pagina=${p}&ordem=ASC&ordenarPor=nome`
  )
  let feitos = 0
  const resultados = await mapearComConcorrencia(deputados, concorrencia, async (d) => {
    try {
      const despesas = await todasAsPaginas<Despesa>(
        buscarJson,
        (p) => `${API_CAMARA}/deputados/${d.id}/despesas?ano=${ano}&itens=100&pagina=${p}`
      )
      aoConferir?.(d.id, contarDivergenciasDocumentoGlosa(despesas))
      const centavos = despesas.reduce((acc, x) => acc + Math.round(valorDespesa(x) * 100), 0)
      const linha: DeputadoSnapshot = {
        id: d.id,
        nome: d.nome,
        partido: d.siglaPartido,
        uf: d.siglaUf,
        foto: d.urlFoto,
        total: centavos / 100,
        lancamentos: despesas.length,
      }
      return linha
    } catch {
      return { faltante: d.id }
    } finally {
      aoProgredir?.(++feitos, deputados.length)
    }
  })
  const ok = resultados.filter((r): r is DeputadoSnapshot => !('faltante' in r))
  const faltantes = resultados.flatMap((r) => ('faltante' in r ? [r.faltante] : []))
  ok.sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
  return {
    versao: 1,
    ano,
    geradoEm: agora().toISOString(),
    fonte: FONTE_SNAPSHOT,
    completo: faltantes.length === 0,
    deputadosTotal: deputados.length,
    deputadosAnalisados: ok.length,
    faltantes,
    deputados: ok,
  }
}

export class RankingIncompletoError extends Error {
  constructor(
    readonly ano: number,
    readonly faltantes: number[]
  ) {
    super(`Ranking de ${ano} incompleto: ${faltantes.length} deputado(s) sem dados após as repetições`)
    this.name = 'RankingIncompletoError'
  }
}

/**
 * Decide o que fazer com o resultado: completo → publica; incompleto com snapshot
 * anterior → falha (mantém o anterior); incompleto sem anterior → publica marcado
 * como incompleto (só na primeiríssima geração do ano).
 */
export function decidirPublicacao(snapshot: SnapshotRanking, existeAnterior: boolean): SnapshotRanking {
  if (snapshot.completo || !existeAnterior) return snapshot
  throw new RankingIncompletoError(snapshot.ano, snapshot.faltantes)
}

/** Anos atualizados por agenda: diário (atual e anterior) e mensal (2019 até atual − 2). */
export function anosDoGrupo(grupo: 'diario' | 'mensal', anoAtual: number): number[] {
  if (grupo === 'diario') return [anoAtual, anoAtual - 1]
  const anos: number[] = []
  for (let a = 2019; a <= anoAtual - 2; a++) anos.push(a)
  return anos
}
