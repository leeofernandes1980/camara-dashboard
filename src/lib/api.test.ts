import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  fetchDeputados,
  fetchTodosDeputados,
  fetchDespesasDeputado,
} from './api'

function mockFetchOnce(body: unknown, ok = true, status = 200) {
  return vi.fn().mockResolvedValueOnce({
    ok,
    status,
    json: () => Promise.resolve(body),
  })
}

describe('fetchDeputados', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('monta a URL com os parâmetros de busca', async () => {
    const fetchMock = mockFetchOnce({ dados: [], links: [] })
    vi.stubGlobal('fetch', fetchMock)

    await fetchDeputados({ nome: 'Ana', siglaUF: 'SP', itens: 10 })

    const [url] = fetchMock.mock.calls[0]
    expect(url).toContain('https://dadosabertos.camara.leg.br/api/v2/deputados')
    expect(url).toContain('nome=Ana')
    expect(url).toContain('siglaUF=SP')
    expect(url).toContain('itens=10')
  })

  it('retorna os dados da resposta quando ok', async () => {
    const dados = [{ id: 1, nome: 'Deputado Teste' }]
    vi.stubGlobal('fetch', mockFetchOnce({ dados, links: [] }))

    const res = await fetchDeputados()
    expect(res.dados).toEqual(dados)
  })

  it('lança erro descritivo quando a resposta não é ok', async () => {
    vi.stubGlobal('fetch', mockFetchOnce({}, false, 500))

    await expect(fetchDeputados()).rejects.toThrow('Falha ao buscar deputados')
  })
})

describe('fetchTodosDeputados', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('percorre todas as páginas seguindo o link "next"', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          dados: [{ id: 1 }],
          links: [{ rel: 'next', href: 'pagina2' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          dados: [{ id: 2 }],
          links: [{ rel: 'self', href: 'pagina2' }],
        }),
      })
    vi.stubGlobal('fetch', fetchMock)

    const todos = await fetchTodosDeputados()

    expect(todos).toHaveLength(2)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('fetchDespesasDeputado (cache por ano)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  const umaDespesa = { dados: [{ valorLiquido: 10 }], links: [] }

  it('usa cache longo (24h) para ano anterior ao atual', async () => {
    const fetchMock = mockFetchOnce(umaDespesa)
    vi.stubGlobal('fetch', fetchMock)

    const anoPassado = new Date().getFullYear() - 1
    await fetchDespesasDeputado(123, { ano: anoPassado })

    const [, options] = fetchMock.mock.calls[0]
    expect(options.next).toEqual({ revalidate: 86400 })
  })

  it('usa cache curto (1h) para o ano corrente', async () => {
    const fetchMock = mockFetchOnce(umaDespesa)
    vi.stubGlobal('fetch', fetchMock)

    await fetchDespesasDeputado(123, { ano: new Date().getFullYear() })

    const [, options] = fetchMock.mock.calls[0]
    expect(options.next).toEqual({ revalidate: 3600 })
  })

  it('confirma sem cache quando a primeira página vem vazia', async () => {
    const vazio = { ok: true, status: 200, json: () => Promise.resolve({ dados: [], links: [] }) }
    const fetchMock = vi.fn().mockResolvedValueOnce(vazio).mockResolvedValueOnce(vazio)
    vi.stubGlobal('fetch', fetchMock)

    await fetchDespesasDeputado(123, { ano: new Date().getFullYear() })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][1].cache).toBe('no-store')
  })
})
