import type { Despesa } from './types'

/**
 * Valor de um lançamento da CEAP usado em somas e tabelas.
 * (Regra dos valores negativos: definida em fix/despesas-ceap após comparação
 * com o arquivo anual oficial — ver README, seção "Despesas CEAP".)
 */
export function valorDespesa(d: Pick<Despesa, 'valorLiquido' | 'valorDocumento' | 'valorGlosa'>): number {
  return d.valorLiquido || 0
}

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
