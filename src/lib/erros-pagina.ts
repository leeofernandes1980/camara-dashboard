import { notFound } from 'next/navigation'
import { ApiCamaraError, isApiIndisponivel, isNaoEncontrado } from './erros'

/**
 * Para o dado principal de uma página de detalhe: 404 só quando a API respondeu 404;
 * qualquer outra falha (timeout, 5xx, rede) segue para a tela de erro (error.tsx).
 */
export function tratarFalhaPrincipal(motivo: unknown): never {
  if (isNaoEncontrado(motivo)) notFound()
  throw motivo
}

export type ResultadoPrincipal<T> = { ok: true; dados: T } | { ok: false }

/**
 * Como tratarFalhaPrincipal, mas a página decide o que mostrar quando a API falha:
 * 404 → notFound(); falha da API (conexão, timeout, 5xx) → { ok: false }, com o detalhe
 * técnico só no log do servidor; qualquer outro erro é relançado (vai para error.tsx).
 */
export async function carregarPrincipal<T>(promessa: Promise<T>, contexto: string): Promise<ResultadoPrincipal<T>> {
  try {
    return { ok: true, dados: await promessa }
  } catch (err) {
    if (isNaoEncontrado(err)) notFound()
    if (!isApiIndisponivel(err)) throw err
    const detalhe = err instanceof ApiCamaraError ? err.detalhe : String((err as Error)?.message ?? err)
    console.error(`[api] ${contexto}: ${detalhe}`)
    return { ok: false }
  }
}
