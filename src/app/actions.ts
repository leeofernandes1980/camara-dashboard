'use server'

import {
  fetchDeputados,
  fetchTodasDespesasDeputado,
} from '@/lib/api'
import { resumirDespesas, type ResumoDespesas } from '@/lib/despesas'
import type { Deputado, Despesa } from '@/lib/types'

export async function buscarDeputados(nome: string): Promise<Deputado[]> {
  if (!nome || nome.length < 2) return []
  try {
    const res = await fetchDeputados({ nome, itens: 20 })
    return res.dados
  } catch {
    return []
  }
}

/**
 * Uma página da tabela de lançamentos do ano. O ano vem inteiro (todas as legislaturas
 * que o cobrem, com cache no servidor) e é fatiado aqui, porque a paginação da API é por
 * legislatura e janeiro pertence à legislatura anterior.
 */
export async function getDespesasPagina(
  id: number,
  ano: number,
  pagina: number,
  itens = 50
): Promise<{ dados: Despesa[]; temProxima: boolean }> {
  const todas = await fetchTodasDespesasDeputado(id, ano)
  const inicio = (Math.max(1, pagina) - 1) * itens
  return { dados: todas.slice(inicio, inicio + itens), temProxima: todas.length > inicio + itens }
}

/** Resumo anual (todas as páginas) para gráficos e totais de despesas CEAP. */
export async function getCeapResumo(id: number, ano: number): Promise<ResumoDespesas> {
  return resumirDespesas(await fetchTodasDespesasDeputado(id, ano), { categorias: 8 })
}
