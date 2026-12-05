/** Erro HTTP com o status e, se a API mandou, a espera pedida em `Retry-After`. */
export class ErroHttp extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs: number | null = null
  ) {
    super(`HTTP ${status}`)
    this.name = 'ErroHttp'
  }
}

/** Limite para não obedecer cegamente um `Retry-After` muito longo. */
export const ESPERA_MAXIMA_MS = 60_000

/** Lê `Retry-After` em segundos ou como data HTTP. `null` se ausente ou inválido. */
export function lerRetryAfter(valor: string | null, agora = Date.now()): number | null {
  if (!valor) return null
  const s = valor.trim()
  if (/^\d+$/.test(s)) return Math.min(Number(s) * 1000, ESPERA_MAXIMA_MS)
  const data = Date.parse(s)
  if (Number.isNaN(data)) return null
  return Math.min(Math.max(data - agora, 0), ESPERA_MAXIMA_MS)
}

/** Repete em 429, 5xx, timeout e erro de rede; não repete nos outros 4xx. */
export function deveRepetir(err: unknown): boolean {
  if (err instanceof ErroHttp) return err.status === 429 || err.status >= 500
  return true
}

export interface OpcoesRepeticao {
  tentativas?: number
  baseMs?: number
  /** Injetáveis para teste. */
  dormir?: (ms: number) => Promise<void>
  aleatorio?: () => number
  aoRepetir?: (info: { tentativa: number; esperaMs: number; erro: unknown }) => void
}

/** Espera antes da próxima tentativa: base·2^(t−1) + jitter em [0, base). */
export function esperaExponencial(tentativa: number, baseMs: number, aleatorio: () => number): number {
  return baseMs * 2 ** (tentativa - 1) + Math.floor(aleatorio() * baseMs)
}

const dormirPadrao = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Executa `fn` com até `tentativas` tentativas, respeitando `Retry-After` quando houver. */
export async function comRepeticao<T>(fn: () => Promise<T>, opcoes: OpcoesRepeticao = {}): Promise<T> {
  const { tentativas = 4, baseMs = 500, dormir = dormirPadrao, aleatorio = Math.random, aoRepetir } = opcoes
  for (let t = 1; ; t++) {
    try {
      return await fn()
    } catch (erro) {
      if (t >= tentativas || !deveRepetir(erro)) throw erro
      const pedida = erro instanceof ErroHttp ? erro.retryAfterMs : null
      const esperaMs = pedida ?? esperaExponencial(t, baseMs, aleatorio)
      aoRepetir?.({ tentativa: t, esperaMs, erro })
      await dormir(esperaMs)
    }
  }
}
