'use server'

import {
  fetchDeputados,
  fetchTodasDespesasDeputado,
} from '@/lib/api'
import { resumirDespesas, type ResumoDespesas } from '@/lib/despesas'
import type { Deputado } from '@/lib/types'

export async function buscarDeputados(nome: string): Promise<Deputado[]> {
  if (!nome || nome.length < 2) return []
  try {
    const res = await fetchDeputados({ nome, itens: 20 })
    return res.dados
  } catch {
    return []
  }
}

/** Resumo anual (todas as páginas) para gráficos e totais de despesas CEAP. */
export async function getCeapResumo(id: number, ano: number): Promise<ResumoDespesas> {
  return resumirDespesas(await fetchTodasDespesasDeputado(id, ano), { categorias: 8 })
}
