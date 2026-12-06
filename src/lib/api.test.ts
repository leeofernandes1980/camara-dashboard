import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { ApiCamaraError, isNaoEncontrado, MENSAGEM_API_INDISPONIVEL } from './erros'
import {
  fetchDeputados,
  fetchTodosDeputados,
  fetchDespesasDeputado,
  fetchTotalVotacoes,
  fetchTodasVotacoes,
  fetchVotacao,
  ESPERA_REPETICAO_MS,
  PRIMEIRA_TENTATIVA_MS,
  TIMEOUT_MS,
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
  afterEach(() => {
    vi.useRealTimers()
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

  it('lança ApiCamaraError com mensagem amigável e contexto técnico no detalhe', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: () => Promise.resolve({}) }))

    const pendente = fetchDeputados().catch((e) => e)
    await vi.runAllTimersAsync()
    const err = await pendente
    vi.useRealTimers()
    expect(err).toBeInstanceOf(ApiCamaraError)
    expect(err.message).toBe(MENSAGEM_API_INDISPONIVEL)
    expect(err.message).not.toContain('http')
    expect(err.status).toBe(500)
    expect(err.detalhe).toContain('Falha ao buscar deputados')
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

describe('fetchTotalVotacoes', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  const resposta = (cabecalho: string | null) => ({
    ok: true,
    status: 200,
    headers: { get: (n: string) => (n.toLowerCase() === 'x-total-count' ? cabecalho : null) },
    json: () => Promise.resolve({ dados: [], links: [] }),
  })

  it('lê o total do cabeçalho X-Total-Count pedindo só 1 item', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(resposta('1894'))
    vi.stubGlobal('fetch', fetchMock)

    const total = await fetchTotalVotacoes({ dataInicio: '2026-11-05', dataFim: '2026-12-05' })

    expect(total).toBe(1894)
    const [url] = fetchMock.mock.calls[0]
    expect(url).toContain('itens=1')
    expect(url).not.toContain('aprovacao')
  })

  it('falha quando o cabeçalho não vem (em vez de mostrar 0)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(resposta(null)))
    const err = await fetchTotalVotacoes({}).catch((e) => e)
    expect(err).toBeInstanceOf(ApiCamaraError)
    expect(err.detalhe).toContain('Falha ao contar votações')
  })
})

describe('timeout e classificação de erros', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it(`aborta a chamada e a repetição dentro de ${TIMEOUT_MS / 1000}s no total e lança erro do tipo timeout`, async () => {
    vi.useFakeTimers()
    // fetch que só termina quando o sinal de abort dispara (API travada)
    const fetchMock = vi.fn((_url: string, init: RequestInit) => new Promise((_, rejeitar) => {
      init.signal?.addEventListener('abort', () => rejeitar(new DOMException('aborted', 'AbortError')))
    }))
    vi.stubGlobal('fetch', fetchMock)

    const promessa = fetchVotacao('1-1').catch((e) => e)
    let terminou = false
    void promessa.then(() => { terminou = true })

    await vi.advanceTimersByTimeAsync(PRIMEIRA_TENTATIVA_MS)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(ESPERA_REPETICAO_MS)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS - PRIMEIRA_TENTATIVA_MS - ESPERA_REPETICAO_MS - 1)
    expect(terminou).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    const err = await promessa
    expect(err).toBeInstanceOf(ApiCamaraError)
    expect(err.tipo).toBe('timeout')
    expect(err.message).toBe(MENSAGEM_API_INDISPONIVEL)
  })

  it('falha de rede vira ApiCamaraError do tipo rede', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    const pendente = fetchVotacao('1-1').catch((e) => e)
    await vi.runAllTimersAsync()
    const err = await pendente
    expect(err).toBeInstanceOf(ApiCamaraError)
    expect(err.tipo).toBe('rede')
  })

  it('isNaoEncontrado só é verdadeiro quando a API respondeu 404', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 404, json: () => Promise.resolve({}) })
      .mockResolvedValue({ ok: false, status: 503, json: () => Promise.resolve({}) }))
    expect(isNaoEncontrado(await fetchVotacao('1-1').catch((e) => e))).toBe(true)
    const pendente = fetchVotacao('1-1').catch((e) => e)
    await vi.runAllTimersAsync()
    expect(isNaoEncontrado(await pendente)).toBe(false)
  })
})

describe('repetição única em falha transitória', () => {
  const ok = (corpo: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve(corpo) })
  const falha = (status: number) => ({ ok: false, status, json: () => Promise.resolve({}) })

  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('repete uma vez, após ~500 ms, quando a conexão falha, e devolve os dados', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(ok({ dados: [{ id: 7 }], links: [] }))
    vi.stubGlobal('fetch', fetchMock)

    const promessa = fetchDeputados()
    await vi.advanceTimersByTimeAsync(ESPERA_REPETICAO_MS - 1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect((await promessa).dados).toEqual([{ id: 7 }])
  })

  it('repete uma vez em 5xx e devolve os dados', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(falha(503)).mockResolvedValueOnce(ok({ dados: [], links: [] }))
    vi.stubGlobal('fetch', fetchMock)

    const promessa = fetchDeputados()
    await vi.runAllTimersAsync()
    await expect(promessa).resolves.toEqual({ dados: [], links: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('repete uma vez quando o primeiro prazo estoura', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_, rejeitar) => {
        init.signal?.addEventListener('abort', () => rejeitar(new DOMException('aborted', 'AbortError')))
      }))
      .mockResolvedValueOnce(ok({ dados: [], links: [] }))
    vi.stubGlobal('fetch', fetchMock)

    const promessa = fetchDeputados()
    await vi.runAllTimersAsync()
    await expect(promessa).resolves.toEqual({ dados: [], links: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each([400, 404, 429])('não repete em HTTP %i', async (status) => {
    const fetchMock = vi.fn().mockResolvedValue(falha(status))
    vi.stubGlobal('fetch', fetchMock)

    const err = await fetchDeputados().catch((e) => e)
    expect(err.status).toBe(status)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('faz no máximo uma repetição (2 chamadas no total)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(falha(500))
    vi.stubGlobal('fetch', fetchMock)

    const pendente = fetchDeputados().catch((e) => e)
    await vi.runAllTimersAsync()
    expect((await pendente).tipo).toBe('http')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('registra no log do servidor a classe do erro e a URL de cada tentativa que falha', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(falha(503)).mockRejectedValueOnce(new TypeError('fetch failed')))

    const pendente = fetchDeputados({ nome: 'Ana' }).catch((e) => e)
    await vi.runAllTimersAsync()
    await pendente

    const linhas = aviso.mock.calls.map((c) => String(c[0]))
    expect(linhas).toHaveLength(2)
    expect(linhas[0]).toContain('1ª tentativa falhou: classe=http status=503')
    expect(linhas[0]).toContain('repetindo')
    expect(linhas[0]).toContain('/deputados?nome=Ana')
    expect(linhas[1]).toContain('2ª tentativa falhou: classe=rede')
    expect(linhas[1]).toContain('desistiu')
    aviso.mockRestore()
  })

  it('a duração total nunca passa de TIMEOUT_MS', async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) => new Promise((_, rejeitar) => {
      init.signal?.addEventListener('abort', () => rejeitar(new DOMException('aborted', 'AbortError')))
    }))
    vi.stubGlobal('fetch', fetchMock)

    const inicio = Date.now()
    const pendente = fetchDeputados().catch((e) => e)
    await vi.runAllTimersAsync()
    await pendente
    expect(Date.now() - inicio).toBeLessThanOrEqual(TIMEOUT_MS)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('fetchTodasVotacoes', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('segue a paginação até não haver link "next"', async () => {
    const pagina = (ids: number[], temProxima: boolean) => ({
      ok: true,
      json: () => Promise.resolve({
        dados: ids.map((id) => ({ id: String(id), aprovacao: 1 })),
        links: temProxima ? [{ rel: 'next', href: 'x' }] : [],
      }),
    })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(pagina([1, 2], true))
      .mockResolvedValueOnce(pagina([3], false))
    vi.stubGlobal('fetch', fetchMock)

    const todas = await fetchTodasVotacoes({ idOrgao: 180 })

    expect(todas.map((v) => v.id)).toEqual(['1', '2', '3'])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toContain('pagina=2')
    expect(fetchMock.mock.calls[0][0]).toContain('idOrgao=180')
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
