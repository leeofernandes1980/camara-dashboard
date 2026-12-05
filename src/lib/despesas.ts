import type { Despesa } from './types'

type CamposValor = Pick<Despesa, 'valorLiquido' | 'valorDocumento' | 'valorGlosa'>

/**
 * Valor de um lançamento da CEAP usado em somas e tabelas.
 *
 * A API devolve `valorLiquido` com o sinal invertido em boa parte dos lançamentos
 * (verificado em dez/2026 contra o arquivo anual oficial da Câmara: ver
 * docs/validacao-despesas.md). Regra: se `valorLiquido` < 0 e `valorDocumento` > 0,
 * usa |valorLiquido|. Créditos legítimos (documento negativo, ex.: crédito de
 * passagem aérea) continuam negativos, e se a API corrigir o sinal a regra deixa
 * de agir sozinha.
 */
export function valorDespesa(d: CamposValor): number {
  const liquido = d.valorLiquido || 0
  if (liquido < 0 && (d.valorDocumento || 0) > 0) return Math.abs(liquido)
  return liquido
}

/** Diferença máxima tolerada entre a regra e documento − glosa na conferência. */
export const TOLERANCIA_CONFERENCIA = 1

/**
 * Conferência (só para log de servidor): quantos lançamentos divergem mais de
 * R$ 1,00 entre `valorDespesa` e `valorDocumento − valorGlosa`.
 */
export function contarDivergenciasDocumentoGlosa(despesas: CamposValor[]): number {
  let n = 0
  for (const d of despesas) {
    const docMenosGlosa = (d.valorDocumento || 0) - (d.valorGlosa || 0)
    if (Math.abs(valorDespesa(d) - docMenosGlosa) > TOLERANCIA_CONFERENCIA) n++
  }
  return n
}

export const NOTA_SINAL_VALOR_LIQUIDO =
  'O sinal do campo valorLiquido da API é corrigido quando vem negativo em documentos de valor positivo (inconsistência verificada em dezembro/2026 contra o arquivo anual oficial da Câmara: 1.131 de 1.131 lançamentos conferidos).'

export function somarDespesas(despesas: Despesa[]): number {
  return despesas.reduce((acc, d) => acc + valorDespesa(d), 0)
}

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export interface ResumoDespesas {
  total: number
  quantidade: number
  porMes: Array<{ mes: number; label: string; total: number }>
  porCategoria: Array<{ categoria: string; total: number }>
  porFornecedor: Array<{ fornecedor: string; total: number }>
}

function ranking<K extends string>(mapa: Record<string, number>, chave: K, limite: number) {
  return Object.entries(mapa)
    .map(([nome, total]) => ({ [chave]: nome, total }) as { [P in K]: string } & { total: number })
    .sort((a, b) => b.total - a.total)
    .slice(0, limite)
}

/** Resumo anual a partir de TODOS os lançamentos do ano (não só da página exibida). */
export function resumirDespesas(
  despesas: Despesa[],
  limites: { categorias?: number; fornecedores?: number } = {}
): ResumoDespesas {
  const mes: Record<number, number> = {}
  const cat: Record<string, number> = {}
  const forn: Record<string, number> = {}
  for (const d of despesas) {
    const v = valorDespesa(d)
    if (d.mes >= 1 && d.mes <= 12) mes[d.mes] = (mes[d.mes] || 0) + v
    cat[d.tipoDespesa] = (cat[d.tipoDespesa] || 0) + v
    const f = d.nomeFornecedor || 'Sem nome'
    forn[f] = (forn[f] || 0) + v
  }
  return {
    total: somarDespesas(despesas),
    quantidade: despesas.length,
    porMes: MESES.map((label, i) => ({ mes: i + 1, label, total: mes[i + 1] || 0 })),
    porCategoria: ranking(cat, 'categoria', limites.categorias ?? 10),
    porFornecedor: ranking(forn, 'fornecedor', limites.fornecedores ?? 5),
  }
}
