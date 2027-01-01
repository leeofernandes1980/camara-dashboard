import { contarDivergenciasDocumentoGlosa, valorDespesa } from '../despesas'
import { juntarSemDuplicar, legislaturasDoAno } from '../legislaturas'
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
  /** 1: só deputados em exercício e só a legislatura atual; 2: todas as legislaturas do ano. */
  versao: 1 | 2
  ano: number
  geradoEm: string
  fonte: string
  /** Legislaturas que cobrem o ano (versão 2). */
  legislaturas?: number[]
  completo: boolean
  /** Deputados que exerceram mandato no ano, incluindo suplentes (versão 2). */
  deputadosTotal: number
  deputadosAnalisados: number
  /** Deputados com despesa > 0 no ano (versão 2). */
  deputadosComDespesa?: number
  /** Ids dos deputados que ficaram fora (só quando `completo` é false). */
  faltantes: number[]
  /** Versão 2: só quem teve despesa > 0, do maior para o menor total. */
  deputados: DeputadoSnapshot[]
}

export const FONTE_SNAPSHOT =
  'API de Dados Abertos da Câmara dos Deputados — /deputados?idLegislatura e /deputados/{id}/despesas?idLegislatura'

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

async function todasAsPaginas<T>(buscar: BuscarJson, url: (pagina: number) => string, maxPaginas = 50) {
  const itens: T[] = []
  for (let p = 1; p <= maxPaginas; p++) {
    const res = await buscar<Pagina<T>>(url(p))
    itens.push(...res.dados)
    if (!res.links.some((l) => l.rel === 'next')) break
  }
  return itens
}

/**
 * Todos que exerceram mandato nas legislaturas do ano (incluindo suplentes), sem repetir.
 * Partido, UF e foto vêm da legislatura mais recente em que o deputado aparece.
 */
async function deputadosDoAno(buscarJson: BuscarJson, legislaturas: number[]): Promise<DeputadoApi[]> {
  const porId = new Map<number, DeputadoApi>()
  for (const leg of legislaturas) {
    const lista = await todasAsPaginas<DeputadoApi>(
      buscarJson,
      (p) => `${API_CAMARA}/deputados?idLegislatura=${leg}&itens=100&pagina=${p}&ordem=ASC&ordenarPor=nome`
    )
    for (const d of lista) porId.set(d.id, d)
  }
  return [...porId.values()]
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
  const legislaturas = legislaturasDoAno(ano)
  const deputados = await deputadosDoAno(buscarJson, legislaturas)
  let feitos = 0
  const resultados = await mapearComConcorrencia(deputados, concorrencia, async (d) => {
    try {
      const porLegislatura: Despesa[][] = []
      for (const leg of legislaturas) {
        porLegislatura.push(
          await todasAsPaginas<Despesa>(
            buscarJson,
            (p) => `${API_CAMARA}/deputados/${d.id}/despesas?ano=${ano}&idLegislatura=${leg}&itens=100&pagina=${p}`
          )
        )
      }
      const despesas = juntarSemDuplicar(porLegislatura)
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
  const analisados = resultados.filter((r): r is DeputadoSnapshot => !('faltante' in r))
  const faltantes = resultados.flatMap((r) => ('faltante' in r ? [r.faltante] : []))
  const comDespesa = analisados.filter((d) => d.total > 0)
  comDespesa.sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
  return {
    versao: 2,
    ano,
    geradoEm: agora().toISOString(),
    fonte: FONTE_SNAPSHOT,
    legislaturas,
    completo: faltantes.length === 0,
    deputadosTotal: deputados.length,
    deputadosAnalisados: analisados.length,
    deputadosComDespesa: comDespesa.length,
    faltantes,
    deputados: comDespesa,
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

export class RankingInvalidoError extends Error {
  constructor(
    readonly ano: number,
    motivo: string
  ) {
    super(`Ranking de ${ano} rejeitado: ${motivo}`)
    this.name = 'RankingInvalidoError'
  }
}

/** Mínimo de deputados com despesa > 0 num ano já encerrado. */
export const MINIMO_COM_DESPESA_ANO_FECHADO = 400

/**
 * Travas de sanidade, aplicadas sempre (inclusive na primeira geração): falha se a soma do
 * ano for zero; num ano já encerrado, falha também se menos de 400 deputados tiverem
 * despesa > 0. Protege contra respostas vazias da API (ex.: filtro de legislatura).
 */
export function validarSnapshot(snapshot: SnapshotRanking, anoAtual: number): void {
  const soma = snapshot.deputados.reduce((acc, d) => acc + d.total, 0)
  if (soma <= 0) throw new RankingInvalidoError(snapshot.ano, 'soma do ano igual a zero')
  const comDespesa = snapshot.deputados.filter((d) => d.total > 0).length
  if (snapshot.ano < anoAtual && comDespesa < MINIMO_COM_DESPESA_ANO_FECHADO) {
    throw new RankingInvalidoError(
      snapshot.ano,
      `só ${comDespesa} deputado(s) com despesa > 0 (mínimo ${MINIMO_COM_DESPESA_ANO_FECHADO} para ano encerrado)`
    )
  }
}

/** Último mês (1–12) em que o ano corrente pode ainda não ter nenhuma despesa. */
export const ULTIMO_MES_TOLERADO_SEM_DADOS = 2

/**
 * Virada do ano: o ano corrente, sem nenhuma despesa, ainda não é um erro. Vale só até
 * fevereiro, com todas as buscas bem-sucedidas e sem snapshot anterior do ano; fora disso,
 * a soma zero continua sendo rejeitada por `validarSnapshot`.
 */
export function aindaSemDados(
  snapshot: SnapshotRanking,
  { anoAtual, mesAtual, existeAnterior }: { anoAtual: number; mesAtual: number; existeAnterior: boolean }
): boolean {
  return (
    snapshot.ano === anoAtual &&
    mesAtual <= ULTIMO_MES_TOLERADO_SEM_DADOS &&
    !existeAnterior &&
    snapshot.completo &&
    snapshot.deputadosTotal > 0 &&
    snapshot.deputados.length === 0
  )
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
