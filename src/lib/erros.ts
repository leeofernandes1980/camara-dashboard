/** Mensagem mostrada ao usuário quando a API da Câmara falha ou demora demais. */
export const MENSAGEM_API_INDISPONIVEL =
  'API da Câmara indisponível no momento. Os dados oficiais não puderam ser carregados — tente novamente em alguns minutos.'

export type TipoErroApi = 'timeout' | 'http' | 'rede'

/**
 * Erro de comunicação com a API da Câmara. `message` é sempre a mensagem amigável
 * (sem URL); os detalhes técnicos ficam em `detalhe`, para log em desenvolvimento.
 */
export class ApiCamaraError extends Error {
  readonly tipo: TipoErroApi
  readonly status?: number
  readonly detalhe: string

  constructor(tipo: TipoErroApi, detalhe: string, status?: number) {
    super(MENSAGEM_API_INDISPONIVEL)
    this.name = 'ApiCamaraError'
    this.tipo = tipo
    this.status = status
    this.detalhe = detalhe
  }
}

/** true só quando a própria API respondeu 404 (recurso inexistente). */
export function isNaoEncontrado(err: unknown): boolean {
  return err instanceof ApiCamaraError && err.status === 404
}

/** true se algum dos resultados de Promise.allSettled falhou. */
export function algumaFalha(...resultados: PromiseSettledResult<unknown>[]): boolean {
  return resultados.some((r) => r.status === 'rejected')
}

/** Mantém tipo/status de um ApiCamaraError e acrescenta o contexto ao detalhe técnico. */
export function comContexto(err: unknown, contexto: string): ApiCamaraError {
  if (err instanceof ApiCamaraError) return new ApiCamaraError(err.tipo, `${contexto}: ${err.detalhe}`, err.status)
  return new ApiCamaraError('rede', `${contexto}: ${(err as Error)?.message ?? String(err)}`)
}
