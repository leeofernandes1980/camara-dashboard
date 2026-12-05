import { notFound } from 'next/navigation'
import { isNaoEncontrado } from './erros'

/**
 * Para o dado principal de uma página de detalhe: 404 só quando a API respondeu 404;
 * qualquer outra falha (timeout, 5xx, rede) segue para a tela de erro (error.tsx).
 */
export function tratarFalhaPrincipal(motivo: unknown): never {
  if (isNaoEncontrado(motivo)) notFound()
  throw motivo
}
