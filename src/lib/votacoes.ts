import type { Orientacao, Votacao, Voto } from './types'

/** idOrgao do Plenário na API da Câmara */
export const ID_PLENARIO = 180

export interface Placar {
  sim: number
  nao: number
  outros: number
}

function normalizar(texto: string | undefined | null): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase()
}

/** Conta o placar a partir dos votos nominais (`/votacoes/{id}/votos`). */
export function contarPlacar(votos: Pick<Voto, 'tipoVoto'>[]): Placar {
  const placar: Placar = { sim: 0, nao: 0, outros: 0 }
  for (const v of votos) {
    const tipo = normalizar(v.tipoVoto)
    if (tipo === 'SIM') placar.sim++
    else if (tipo === 'NAO') placar.nao++
    else if (tipo) placar.outros++
  }
  return placar
}

/**
 * Extrai o placar do texto da descrição oficial, ex.:
 * "Aprovada a Subemenda ... Sim: 311; Não: 160; Abstenção: 2; Total: 473."
 * Retorna null quando a descrição não traz placar (votações simbólicas).
 */
export function extrairPlacarDaDescricao(descricao: string | undefined | null): Placar | null {
  if (!descricao) return null
  const texto = normalizar(descricao)
  const numero = (rotulo: string) => {
    const m = texto.match(new RegExp(`\\b${rotulo}\\s*:\\s*(\\d+)`))
    return m ? Number(m[1]) : null
  }
  const sim = numero('SIM')
  const nao = numero('NAO')
  if (sim === null && nao === null) return null
  const total = numero('TOTAL')
  const s = sim ?? 0
  const n = nao ?? 0
  const outros = total !== null ? Math.max(total - s - n, 0) : 0
  return { sim: s, nao: n, outros }
}

/**
 * Placar de uma votação da listagem: usa os campos numéricos se a API voltar a
 * enviá-los; senão, o placar escrito na descrição.
 */
export function placarDaVotacao(v: Pick<Votacao, 'descricao' | 'votosSim' | 'votosNao' | 'votosOutros'>): Placar | null {
  if (typeof v.votosSim === 'number' || typeof v.votosNao === 'number') {
    return { sim: v.votosSim ?? 0, nao: v.votosNao ?? 0, outros: v.votosOutros ?? 0 }
  }
  return extrairPlacarDaDescricao(v.descricao)
}

/** Conta aprovadas (aprovacao = 1) e rejeitadas (aprovacao = 0); outros valores são ignorados. */
export function contarResultados(votacoes: Pick<Votacao, 'aprovacao'>[]): { aprovadas: number; rejeitadas: number } {
  let aprovadas = 0
  let rejeitadas = 0
  for (const v of votacoes) {
    if (v.aprovacao === 1) aprovadas++
    else if (v.aprovacao === 0) rejeitadas++
  }
  return { aprovadas, rejeitadas }
}

/** A API v2 usa `orientacaoVoto`; versões antigas usavam `orientacao`. */
export function lerOrientacao(o: Pick<Orientacao, 'orientacaoVoto' | 'orientacao'>): string {
  return (o.orientacaoVoto || o.orientacao || '').trim()
}

/**
 * Mapa partido → orientação. Federações ("Fdr PT-PCdoB-PV") orientam todos os
 * partidos que as compõem; a orientação do próprio partido, se houver, prevalece.
 * Blocos ("Bl UniPpPsd...") vêm com nome abreviado pela API e não são expandidos.
 */
export function mapaOrientacoes(orientacoes: Orientacao[]): Record<string, string> {
  const mapa: Record<string, string> = {}
  const diretas: [string, string][] = []
  for (const o of orientacoes) {
    const ori = lerOrientacao(o)
    const sigla = o.siglaPartidoBloco?.trim()
    if (!sigla || !ori) continue
    const fed = sigla.match(/^Fdr\.?\s+(.+)$/i)
    if (fed) {
      for (const p of fed[1].split('-')) if (p.trim()) mapa[p.trim()] = ori
    } else {
      diretas.push([sigla, ori])
    }
  }
  for (const [sigla, ori] of diretas) mapa[sigla] = ori
  return mapa
}

/**
 * true = votou como a bancada orientou; false = votou diferente;
 * null = sem orientação aplicável (sem registro, "Liberado" ou partido dentro de bloco).
 */
export function alinhamento(
  tipoVoto: string | undefined,
  siglaPartido: string | undefined,
  oriMap: Record<string, string>
): boolean | null {
  if (!tipoVoto || !siglaPartido) return null
  const ori = oriMap[siglaPartido]
  if (!ori || normalizar(ori) === 'LIBERADO') return null
  return normalizar(tipoVoto) === normalizar(ori)
}

export interface AlinhamentoPartido {
  partido: string
  total: number
  alinhados: number
  pct: number
}

/** Percentual de votos alinhados à orientação, por partido (mín. de votos contabilizados). */
export function alinhamentoPorPartido(votos: Voto[], oriMap: Record<string, string>, minimo = 3): AlinhamentoPartido[] {
  const mapa: Record<string, { alinhados: number; divergentes: number }> = {}
  for (const v of votos) {
    const partido = v.deputado_?.siglaPartido
    const ali = alinhamento(v.tipoVoto, partido, oriMap)
    if (!partido || ali === null) continue
    mapa[partido] ??= { alinhados: 0, divergentes: 0 }
    if (ali) mapa[partido].alinhados++
    else mapa[partido].divergentes++
  }
  return Object.entries(mapa)
    .map(([partido, d]) => {
      const total = d.alinhados + d.divergentes
      return { partido, total, alinhados: d.alinhados, pct: (d.alinhados / total) * 100 }
    })
    .filter((p) => p.total >= minimo)
    // Ordem alfabética: a tela descreve o alinhamento, não classifica partidos
    .sort((a, b) => a.partido.localeCompare(b.partido, 'pt-BR'))
}
