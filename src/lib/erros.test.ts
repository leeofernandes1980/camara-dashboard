import { describe, expect, it, vi } from 'vitest'
import { algumaFalha, ApiCamaraError, comContexto, isNaoEncontrado, MENSAGEM_API_INDISPONIVEL } from './erros'

import { tratarFalhaPrincipal } from './erros-pagina'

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
