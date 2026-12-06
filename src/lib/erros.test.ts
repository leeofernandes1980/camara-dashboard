import { describe, expect, it, vi } from 'vitest'
import { algumaFalha, ApiCamaraError, comContexto, isApiIndisponivel, isNaoEncontrado, MENSAGEM_API_INDISPONIVEL } from './erros'

import { carregarPrincipal, tratarFalhaPrincipal } from './erros-pagina'

const { notFound } = vi.hoisted(() => ({ notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND') }) }))
vi.mock('next/navigation', () => ({ notFound }))

describe('ApiCamaraError / comContexto', () => {
  it('mensagem é sempre a amigável, sem URL', () => {
    const e = new ApiCamaraError('http', 'HTTP 503 — https://dadosabertos.camara.leg.br/api/v2/x', 503)
    expect(e.message).toBe(MENSAGEM_API_INDISPONIVEL)
    expect(e.message).not.toMatch(/https?:/)
  })

  it('comContexto preserva tipo e status e acrescenta o contexto ao detalhe', () => {
    const e = comContexto(new ApiCamaraError('http', 'HTTP 404', 404), 'Falha ao buscar votação 1')
    expect(e.status).toBe(404)
    expect(e.tipo).toBe('http')
    expect(e.detalhe).toBe('Falha ao buscar votação 1: HTTP 404')
    expect(isNaoEncontrado(e)).toBe(true)
  })

  it('comContexto converte erros genéricos em erro de rede', () => {
    const e = comContexto(new TypeError('fetch failed'), 'ctx')
    expect(e).toBeInstanceOf(ApiCamaraError)
    expect(e.tipo).toBe('rede')
    expect(isNaoEncontrado(e)).toBe(false)
  })
})

describe('algumaFalha', () => {
  it('detecta resultado rejeitado em Promise.allSettled', async () => {
    const [ok, falha] = await Promise.allSettled([Promise.resolve(1), Promise.reject(new Error('x'))])
    expect(algumaFalha(ok)).toBe(false)
    expect(algumaFalha(ok, falha)).toBe(true)
  })
})

describe('tratarFalhaPrincipal (404 só quando a API devolve 404)', () => {
  it('chama notFound para 404', () => {
    expect(() => tratarFalhaPrincipal(new ApiCamaraError('http', 'x', 404))).toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(1)
  })

  it('relança timeout, 5xx e erros de rede para a tela de erro', () => {
    notFound.mockClear()
    const timeout = new ApiCamaraError('timeout', 'x')
    const indisponivel = new ApiCamaraError('http', 'x', 503)
    expect(() => tratarFalhaPrincipal(timeout)).toThrow(timeout)
    expect(() => tratarFalhaPrincipal(indisponivel)).toThrow(indisponivel)
    expect(notFound).not.toHaveBeenCalled()
  })
})

/** Como o fetch do Node (undici) reporta falha de conexão: TypeError com `cause.code`. */
function falhaDeConexao(code: string) {
  return Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) })
}

describe('isApiIndisponivel', () => {
  it('reconhece falhas de conexão, abort e timeout', () => {
    expect(isApiIndisponivel(falhaDeConexao('UND_ERR_CONNECT_TIMEOUT'))).toBe(true)
    expect(isApiIndisponivel(new TypeError('fetch failed'))).toBe(true)
    expect(isApiIndisponivel(new DOMException('This operation was aborted', 'AbortError'))).toBe(true)
    expect(isApiIndisponivel(new DOMException('signal timed out', 'TimeoutError'))).toBe(true)
    expect(isApiIndisponivel(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(true)
  })

  it('reconhece ApiCamaraError de timeout, rede e 5xx, mas não 404', () => {
    expect(isApiIndisponivel(new ApiCamaraError('timeout', 'x'))).toBe(true)
    expect(isApiIndisponivel(new ApiCamaraError('rede', 'x'))).toBe(true)
    expect(isApiIndisponivel(new ApiCamaraError('http', 'x', 503))).toBe(true)
    expect(isApiIndisponivel(new ApiCamaraError('http', 'x', 404))).toBe(false)
  })

  it('não confunde erro de programação com indisponibilidade', () => {
    expect(isApiIndisponivel(new TypeError("Cannot read properties of undefined (reading 'nome')"))).toBe(false)
    expect(isApiIndisponivel(null)).toBe(false)
    expect(isApiIndisponivel('falhou')).toBe(false)
  })
})

describe('carregarPrincipal', () => {
  it('devolve os dados quando a API responde', async () => {
    expect(await carregarPrincipal(Promise.resolve({ dados: 1 }), 'ctx')).toEqual({ ok: true, dados: { dados: 1 } })
  })

  it('UND_ERR_CONNECT_TIMEOUT, fetch failed, AbortError e timeout viram { ok: false }, com log só no servidor', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const err of [
      falhaDeConexao('UND_ERR_CONNECT_TIMEOUT'),
      new TypeError('fetch failed'),
      new DOMException('aborted', 'AbortError'),
      comContexto(falhaDeConexao('UND_ERR_CONNECT_TIMEOUT'), 'Falha ao buscar deputado 136811'),
      new ApiCamaraError('timeout', 'Sem resposta em 15s'),
    ]) {
      expect(await carregarPrincipal(Promise.reject(err), 'perfil do deputado 136811')).toEqual({ ok: false })
    }
    expect(log).toHaveBeenCalledTimes(5)
    expect(String(log.mock.calls[3][0])).toContain('[api] perfil do deputado 136811: Falha ao buscar deputado 136811')
    log.mockRestore()
  })

  it('404 continua indo para notFound', async () => {
    notFound.mockClear()
    await expect(carregarPrincipal(Promise.reject(new ApiCamaraError('http', 'x', 404)), 'ctx')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(1)
  })

  it('erro de programação é relançado (tela de erro genérica)', async () => {
    const bug = new TypeError("Cannot read properties of undefined (reading 'dados')")
    await expect(carregarPrincipal(Promise.reject(bug), 'ctx')).rejects.toBe(bug)
  })
})
