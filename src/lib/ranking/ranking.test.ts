import { afterEach, describe, expect, it, vi } from 'vitest'
import { mapearComConcorrencia } from './concorrencia'
import { comRepeticao, deveRepetir, ErroHttp, esperaExponencial, ESPERA_MAXIMA_MS, lerRetryAfter } from './repeticao'
import { anosDoGrupo, decidirPublicacao, gerarRankingAno, RankingIncompletoError, type BuscarJson } from './snapshot'
import { buscarSnapshot, formatarDataBR, formatarDataHoraBR, snapshotDesatualizado } from './leitura'

const adiar = () => new Promise<void>((r) => setTimeout(r, 1))

describe('mapearComConcorrencia', () => {
  it('nunca passa do limite de execuções simultâneas e mantém a ordem', async () => {
    let ativos = 0
    let pico = 0
    const r = await mapearComConcorrencia([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3, async (n) => {
      ativos++
      pico = Math.max(pico, ativos)
      await adiar()
      ativos--
      return n * 10
    })
    expect(pico).toBe(3)
    expect(r).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })

  it('usa no máximo tantos trabalhadores quantos itens', async () => {
    let pico = 0
    let ativos = 0
    await mapearComConcorrencia([1, 2], 6, async () => {
      pico = Math.max(pico, ++ativos)
      await adiar()
      ativos--
    })
    expect(pico).toBe(2)
  })

  it('rejeita limite inválido', async () => {
    await expect(mapearComConcorrencia([1], 0, async (x) => x)).rejects.toThrow(RangeError)
  })
})

describe('repetição com espera crescente', () => {
  const semEspera = () => {
    const esperas: number[] = []
    return { esperas, dormir: async (ms: number) => void esperas.push(ms) }
  }

  it('lê Retry-After em segundos, como data HTTP e limita esperas longas', () => {
    expect(lerRetryAfter('3')).toBe(3000)
    expect(lerRetryAfter('Sat, 05 Dec 2026 20:00:10 GMT', Date.parse('2026-12-05T20:00:00Z'))).toBe(10_000)
    expect(lerRetryAfter('9999')).toBe(ESPERA_MAXIMA_MS)
    expect(lerRetryAfter(null)).toBeNull()
    expect(lerRetryAfter('amanhã')).toBeNull()
  })

  it('repete em 429, 5xx e erro de rede; não repete em 404', () => {
    expect(deveRepetir(new ErroHttp(429))).toBe(true)
    expect(deveRepetir(new ErroHttp(503))).toBe(true)
    expect(deveRepetir(new TypeError('fetch failed'))).toBe(true)
    expect(deveRepetir(new ErroHttp(404))).toBe(false)
  })

  it('espera base·2^(t−1) mais jitter', () => {
    expect(esperaExponencial(1, 500, () => 0)).toBe(500)
    expect(esperaExponencial(2, 500, () => 0)).toBe(1000)
    expect(esperaExponencial(3, 500, () => 0.5)).toBe(2250)
  })

  it('tenta até 4 vezes com esperas crescentes e então desiste', async () => {
    const { esperas, dormir } = semEspera()
    const fn = vi.fn(() => Promise.reject(new ErroHttp(503)))
    await expect(comRepeticao(fn, { dormir, aleatorio: () => 0 })).rejects.toThrow('HTTP 503')
    expect(fn).toHaveBeenCalledTimes(4)
    expect(esperas).toEqual([500, 1000, 2000])
  })

  it('respeita o Retry-After da resposta 429', async () => {
    const { esperas, dormir } = semEspera()
    let n = 0
    const r = await comRepeticao(
      async () => {
        if (++n === 1) throw new ErroHttp(429, 7000)
        return 'ok'
      },
      { dormir }
    )
    expect(r).toBe('ok')
    expect(esperas).toEqual([7000])
  })

  it('não repete 404', async () => {
    const fn = vi.fn(() => Promise.reject(new ErroHttp(404)))
    await expect(comRepeticao(fn, { dormir: async () => {} })).rejects.toThrow('HTTP 404')
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('gerarRankingAno / decidirPublicacao', () => {
  const deputados = [
    { id: 1, nome: 'Ana', siglaPartido: 'AA', siglaUf: 'SP', urlFoto: 'f1' },
    { id: 2, nome: 'Bruno', siglaPartido: 'BB', siglaUf: 'RJ', urlFoto: 'f2' },
    { id: 3, nome: 'Carla', siglaPartido: 'CC', siglaUf: 'MG', urlFoto: 'f3' },
  ]
  const lanc = (doc: number, liq: number) => ({ valorDocumento: doc, valorGlosa: 0, valorLiquido: liq, mes: 1, tipoDespesa: 'X' })
  const despesas: Record<number, ReturnType<typeof lanc>[][]> = {
    1: [[lanc(100, -100), lanc(-30, -30)], [lanc(50.1, 50.1)]],
    2: [[lanc(500, 500)]],
    3: [[]],
  }

  /** API falsa: `falhas[id]` = quantas vezes as despesas desse deputado falham antes de responder. */
  function apiFalsa(falhas: Record<number, number> = {}): BuscarJson {
    const restantes = { ...falhas }
    return async <T,>(url: string): Promise<T> => {
      const u = new URL(url)
      const pagina = Number(u.searchParams.get('pagina'))
      const m = u.pathname.match(/deputados\/(\d+)\/despesas/)
      if (!m) return { dados: deputados, links: [] } as T
      const id = Number(m[1])
      if ((restantes[id] ?? 0) > 0) {
        restantes[id]--
        throw new ErroHttp(429)
      }
      const paginas = despesas[id]
      return { dados: paginas[pagina - 1], links: pagina < paginas.length ? [{ rel: 'next', href: '' }] : [] } as T
    }
  }

  const agora = () => new Date('2026-12-05T09:00:00Z')

  it('soma todas as páginas com a correção de sinal e ordena do maior para o menor', async () => {
    const s = await gerarRankingAno(2025, { buscarJson: apiFalsa(), agora })
    expect(s).toMatchObject({ versao: 1, ano: 2025, completo: true, deputadosTotal: 3, deputadosAnalisados: 3, faltantes: [] })
    expect(s.geradoEm).toBe('2026-12-05T09:00:00.000Z')
    expect(s.deputados.map((d) => [d.id, d.total, d.lancamentos])).toEqual([
      [2, 500, 1],
      [1, 120.1, 3],
      [3, 0, 0],
    ])
  })

  it('guarda só dados agregados por deputado (sem lançamentos)', async () => {
    const s = await gerarRankingAno(2025, { buscarJson: apiFalsa(), agora })
    expect(Object.keys(s.deputados[0]).sort()).toEqual(['foto', 'id', 'lancamentos', 'nome', 'partido', 'total', 'uf'])
  })

  it('recupera um deputado que respondeu 429 antes de esgotar as tentativas', async () => {
    const api = apiFalsa({ 2: 2 })
    const buscarJson: BuscarJson = (url) => comRepeticao(() => api(url), { dormir: async () => {} })
    const s = await gerarRankingAno(2025, { buscarJson, agora })
    expect(s.completo).toBe(true)
    expect(s.deputadosAnalisados).toBe(3)
  })

  it('marca como faltante quem continua falhando depois das 4 tentativas', async () => {
    const api = apiFalsa({ 2: 99 })
    const buscarJson: BuscarJson = (url) => comRepeticao(() => api(url), { dormir: async () => {} })
    const s = await gerarRankingAno(2025, { buscarJson, agora })
    expect(s.completo).toBe(false)
    expect(s.faltantes).toEqual([2])
    expect(s.deputadosAnalisados).toBe(2)
  })

  it('FALHA de propósito quando incompleto e já existe snapshot anterior', async () => {
    const s = await gerarRankingAno(2025, { buscarJson: apiFalsa({ 2: 99 }), agora })
    expect(() => decidirPublicacao(s, true)).toThrow(RankingIncompletoError)
    try {
      decidirPublicacao(s, true)
    } catch (e) {
      expect((e as RankingIncompletoError).faltantes).toEqual([2])
    }
  })

  it('publica incompleto só na primeiríssima geração (sem anterior)', async () => {
    const s = await gerarRankingAno(2025, { buscarJson: apiFalsa({ 2: 99 }), agora })
    expect(decidirPublicacao(s, false)).toMatchObject({ completo: false, faltantes: [2] })
  })

  it('publica normalmente quando completo, com ou sem anterior', async () => {
    const s = await gerarRankingAno(2025, { buscarJson: apiFalsa(), agora })
    expect(decidirPublicacao(s, true)).toBe(s)
    expect(decidirPublicacao(s, false)).toBe(s)
  })

  it('agenda: diário = ano atual e anterior; mensal = 2019 até atual − 2', () => {
    expect(anosDoGrupo('diario', 2026)).toEqual([2026, 2025])
    expect(anosDoGrupo('mensal', 2026)).toEqual([2019, 2020, 2021, 2022, 2023, 2024])
  })
})

describe('leitura do snapshot pela página', () => {
  afterEach(() => vi.unstubAllGlobals())

  const valido = { versao: 1, ano: 2025, geradoEm: '2026-12-05T09:00:00Z', deputados: [] }
  const resposta = (ok: boolean, corpo: unknown) =>
    vi.fn(() => Promise.resolve({ ok, json: () => Promise.resolve(corpo) })) as unknown as typeof fetch

  it('devolve o snapshot válido do ano', async () => {
    expect(await buscarSnapshot(2025, resposta(true, valido))).toEqual(valido)
  })

  it('devolve null se não existir, vier de outro ano ou a rede falhar', async () => {
    expect(await buscarSnapshot(2025, resposta(false, {}))).toBeNull()
    expect(await buscarSnapshot(2024, resposta(true, valido))).toBeNull()
    const quebrado = vi.fn(() => Promise.reject(new TypeError('fetch failed'))) as unknown as typeof fetch
    expect(await buscarSnapshot(2025, quebrado)).toBeNull()
  })

  it('avisa só quando geradoEm tem mais de 3 dias', () => {
    const gerado = '2026-12-01T09:00:00Z'
    expect(snapshotDesatualizado(gerado, new Date('2026-12-04T09:00:00Z'))).toBe(false)
    expect(snapshotDesatualizado(gerado, new Date('2026-12-04T09:00:01Z'))).toBe(true)
  })

  it('formata data e hora no horário de Brasília', () => {
    expect(formatarDataBR('2026-12-05T02:30:00Z')).toBe('04/12/2026')
    expect(formatarDataHoraBR('2026-12-05T09:00:00Z')).toBe('05/12/2026 às 06:00')
  })
})
