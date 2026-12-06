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
  /** Espera pedida pela API em `Retry-After` (só em 429), em ms. */
  readonly retryAfterMs: number | null

  constructor(tipo: TipoErroApi, detalhe: string, status?: number, retryAfterMs: number | null = null) {
    super(MENSAGEM_API_INDISPONIVEL)
    this.name = 'ApiCamaraError'
    this.tipo = tipo
    this.status = status
    this.detalhe = detalhe
    this.retryAfterMs = retryAfterMs
  }
}

/** true só quando a própria API respondeu 404 (recurso inexistente). */
export function isNaoEncontrado(err: unknown): boolean {
  return err instanceof ApiCamaraError && err.status === 404
}

/** Título das telas de falha da API (o texto explicativo é MENSAGEM_API_INDISPONIVEL). */
export const TITULO_API_INDISPONIVEL = 'API da Câmara indisponível'

/** Códigos de erro de conexão do Node/undici (o fetch do Node os põe em `cause.code`). */
const CODIGOS_CONEXAO = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
])

/**
 * true para falhas em que a API não respondeu ou respondeu com erro: ApiCamaraError
 * (exceto 404), `fetch failed`, AbortError/TimeoutError e códigos de conexão do undici.
 * Erros de programação (ex.: TypeError comum) ficam de fora e seguem para error.tsx.
 */
export function isApiIndisponivel(err: unknown): boolean {
  if (err instanceof ApiCamaraError) return !isNaoEncontrado(err)
  const e = err as { name?: string; message?: string; code?: string; cause?: { code?: string } } | null
  if (!e || typeof e !== 'object') return false
  if (e.name === 'AbortError' || e.name === 'TimeoutError') return true
  if (/fetch failed/i.test(e.message ?? '')) return true
  return CODIGOS_CONEXAO.has(e.code ?? '') || CODIGOS_CONEXAO.has(e.cause?.code ?? '')
}

/** true se algum dos resultados de Promise.allSettled falhou. */
export function algumaFalha(...resultados: PromiseSettledResult<unknown>[]): boolean {
  return resultados.some((r) => r.status === 'rejected')
}

/** Mantém tipo/status de um ApiCamaraError e acrescenta o contexto ao detalhe técnico. */
export function comContexto(err: unknown, contexto: string): ApiCamaraError {
  if (err instanceof ApiCamaraError) return new ApiCamaraError(err.tipo, `${contexto}: ${err.detalhe}`, err.status, err.retryAfterMs)
  return new ApiCamaraError('rede', `${contexto}: ${(err as Error)?.message ?? String(err)}`)
}
