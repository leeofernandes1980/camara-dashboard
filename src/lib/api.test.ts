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
  ESPERA_429_MAX_MS,
  ESPERA_429_MIN_MS,
  esperaAntesDeRepetir,
  fetchVotacoesComTotal,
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

  it.each([400, 404])('não repete em HTTP %i', async (status) => {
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

  it('429 sem Retry-After: espera de 1 a 2 s (com jitter) e repete uma vez', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const fetchMock = vi.fn().mockResolvedValueOnce(falha(429)).mockResolvedValueOnce(ok({ dados: [], links: [] }))
    vi.stubGlobal('fetch', fetchMock)

    const promessa = fetchDeputados()
    const espera = ESPERA_429_MIN_MS + Math.floor(0.5 * (ESPERA_429_MAX_MS - ESPERA_429_MIN_MS))
    await vi.advanceTimersByTimeAsync(espera - 1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await expect(promessa).resolves.toEqual({ dados: [], links: [] })
    vi.restoreAllMocks()
  })

  it('429 com Retry-After: espera o que a API pediu', async () => {
    const com429 = { ok: false, status: 429, headers: { get: (k: string) => (k === 'retry-after' ? '3' : null) }, json: () => Promise.resolve({}) }
    const fetchMock = vi.fn().mockResolvedValueOnce(com429).mockResolvedValueOnce(ok({ dados: [], links: [] }))
    vi.stubGlobal('fetch', fetchMock)

    const promessa = fetchDeputados()
    await vi.advanceTimersByTimeAsync(2_999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await promessa
  })

  it('429 com Retry-After que não cabe nos 15 s: não repete', async () => {
    const com429 = { ok: false, status: 429, headers: { get: () => '20' }, json: () => Promise.resolve({}) }
    const fetchMock = vi.fn().mockResolvedValue(com429)
    vi.stubGlobal('fetch', fetchMock)

    const pendente = fetchDeputados().catch((e) => e)
    await vi.runAllTimersAsync()
    expect((await pendente).status).toBe(429)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('429 persistente: uma repetição só e o erro final é o 429', async () => {
    const fetchMock = vi.fn().mockResolvedValue(falha(429))
    vi.stubGlobal('fetch', fetchMock)

    const pendente = fetchDeputados().catch((e) => e)
    await vi.runAllTimersAsync()
    expect((await pendente).status).toBe(429)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('esperaAntesDeRepetir: 500 ms para 5xx; 1–2 s para 429; Retry-After manda', () => {
    expect(esperaAntesDeRepetir(new ApiCamaraError('http', 'x', 503))).toBe(ESPERA_REPETICAO_MS)
    expect(esperaAntesDeRepetir(new ApiCamaraError('http', 'x', 429), () => 0)).toBe(ESPERA_429_MIN_MS)
    expect(esperaAntesDeRepetir(new ApiCamaraError('http', 'x', 429), () => 0.999)).toBe(ESPERA_429_MAX_MS - 1)
    expect(esperaAntesDeRepetir(new ApiCamaraError('http', 'x', 429, 4_000), () => 0)).toBe(4_000)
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

describe('fetchVotacoesComTotal (uma requisição: lista + X-Total-Count)', () => {
  const resposta = (dados: unknown[], total: string | null) => ({
    ok: true,
    status: 200,
    headers: { get: (k: string) => (k === 'x-total-count' ? total : null) },
    json: () => Promise.resolve({ dados, links: [] }),
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('devolve a lista e o total com uma só chamada, usando o cache pedido', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(resposta([{ id: '1' }], '1882'))
    vi.stubGlobal('fetch', fetchMock)

    const res = await fetchVotacoesComTotal({ dataInicio: '2026-11-06', dataFim: '2026-12-06', itens: 6 }, 300)
    expect(res).toEqual({ dados: [{ id: '1' }], total: 1882 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('/votacoes?')
    expect(url).toContain('itens=6')
    expect(init.cache).toBe('force-cache')
    expect(init.next.revalidate).toBe(300)
  })

  it('lança (em vez de devolver vazio) quando o cabeçalho X-Total-Count falta', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta([{ id: '1' }], null)))
    const pendente = fetchVotacoesComTotal({ itens: 6 }, 300).catch((e) => e)
    await vi.runAllTimersAsync()
    expect(await pendente).toBeInstanceOf(ApiCamaraError)
  })

  it('lança quando a lista vem vazia mas o total diz que há votações (resposta incoerente)', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta([], '40')))
    const pendente = fetchVotacoesComTotal({ itens: 6 }, 300).catch((e) => e)
    await vi.runAllTimersAsync()
    const err = await pendente
    expect(err).toBeInstanceOf(ApiCamaraError)
    expect(err.detalhe).toContain('Lista vazia')
  })

  it('lista vazia com total 0 é confirmada sem cache antes de ser aceita', async () => {
    const fetchMock = vi.fn().mockResolvedValue(resposta([], '0'))
    vi.stubGlobal('fetch', fetchMock)

    const res = await fetchVotacoesComTotal({ itens: 6 }, 300)
    expect(res).toEqual({ dados: [], total: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][1].cache).toBe('no-store')
  })

  it('a confirmação sem cache pode trazer dados: vale o resultado novo', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(resposta([], '0')).mockResolvedValueOnce(resposta([{ id: '9' }], '12'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchVotacoesComTotal({ itens: 6 }, 300)).toEqual({ dados: [{ id: '9' }], total: 12 })
  })
})

describe('fetchTodasVotacoes (cache configurável)', () => {
  afterEach(() => vi.unstubAllGlobals())
  const pagina = { ok: true, status: 200, json: () => Promise.resolve({ dados: [{ id: '1', aprovacao: 1 }], links: [] }) }

  it('usa 15 min por padrão e o revalidate pedido quando informado', async () => {
    const fetchMock = vi.fn().mockResolvedValue(pagina)
    vi.stubGlobal('fetch', fetchMock)
    await fetchTodasVotacoes({ idOrgao: 180 })
    await fetchTodasVotacoes({ idOrgao: 180 }, 20, 300)
    expect(fetchMock.mock.calls[0][1].next.revalidate).toBe(900)
    expect(fetchMock.mock.calls[1][1].next.revalidate).toBe(300)
  })
})
