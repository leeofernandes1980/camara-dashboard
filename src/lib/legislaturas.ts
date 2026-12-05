import type { Despesa } from './types'

/**
 * Legislaturas da Câmara: a 57ª vai de 01/02/2023 a 31/01/2027, e cada uma dura 4 anos
 * começando em 1º de fevereiro. A API de despesas filtra pela legislatura (sem
 * `idLegislatura`, só a atual), e janeiro pertence à legislatura anterior — verificado em
 * dez/2026: jan/2019 só vem com idLegislatura=55 e jan/2023 só com 56
 * (docs/validacao-despesas.md).
 */
const LEGISLATURA_REFERENCIA = 57
const ANO_INICIO_REFERENCIA = 2023

/** Legislatura em vigor de fevereiro a dezembro do ano. */
function legislaturaDeFevereiro(ano: number): number {
  return LEGISLATURA_REFERENCIA + Math.floor((ano - ANO_INICIO_REFERENCIA) / 4)
}

/** Legislaturas que cobrem o ano civil: a de janeiro e a de fevereiro–dezembro (sem repetir). */
export function legislaturasDoAno(ano: number): number[] {
  const janeiro = legislaturaDeFevereiro(ano - 1)
  const resto = legislaturaDeFevereiro(ano)
  return janeiro === resto ? [resto] : [janeiro, resto]
}

/** Chave de um lançamento para comparar listas de legislaturas diferentes. */
function chave(d: Partial<Despesa>): string {
  return [d.codDocumento, d.numDocumento, d.dataDocumento, d.mes, d.valorDocumento, d.valorLiquido, d.cnpjCpfFornecedor].join('|')
}

/**
 * Junta as listas de cada legislatura sem duplicar lançamentos. A comparação é entre
 * listas (multiconjunto): lançamentos iguais dentro da mesma lista são mantidos, pois a
 * API tem lançamentos legítimos com os mesmos campos (ex.: codDocumento 0).
 */
export function juntarSemDuplicar<T extends Partial<Despesa>>(listas: T[][]): T[] {
  const resultado: T[] = []
  const vistos = new Map<string, number>()
  for (const lista of listas) {
    const daLista = new Map<string, number>()
    for (const d of lista) {
      const k = chave(d)
      const jaVistos = vistos.get(k) ?? 0
      const usados = daLista.get(k) ?? 0
      daLista.set(k, usados + 1)
      if (usados < jaVistos) continue // já veio de uma legislatura anterior
      resultado.push(d)
    }
    for (const [k, n] of daLista) vistos.set(k, Math.max(vistos.get(k) ?? 0, n))
  }
  return resultado
}
