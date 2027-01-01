import { afterEach, describe, expect, it, vi } from 'vitest'
import { mapearComConcorrencia } from './concorrencia'
import { comRepeticao, deveRepetir, ErroHttp, esperaExponencial, ESPERA_MAXIMA_MS, lerRetryAfter } from './repeticao'
import {
  aindaSemDados,
  anosDoGrupo,
  decidirPublicacao,
  gerarRankingAno,
  RankingIncompletoError,
  RankingInvalidoError,
  validarSnapshot,
  type BuscarJson,
} from './snapshot'
import {
  buscarAnosPublicados,
  buscarSnapshot,
  contarComDespesa,
  formatarDataBR,
  formatarDataHoraBR,
  snapshotDesatualizado,
} from './leitura'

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

describe('gerarRankingAno / travas / decidirPublicacao', () => {
  const dep = (id: number, nome: string) => ({ id, nome, siglaPartido: 'P' + id, siglaUf: 'UF', urlFoto: 'f' + id })
  const lanc = (doc: number, liq: number, mes = 3, cod = doc) => ({
    codDocumento: cod, numDocumento: 'n' + cod, dataDocumento: `2025-0${mes}-10`, cnpjCpfFornecedor: 'x',
    valorDocumento: doc, valorGlosa: 0, valorLiquido: liq, mes, tipoDespesa: 'X',
  })
  // Deputados e despesas por legislatura (a API filtra por idLegislatura)
  const deputadosPorLeg: Record<number, ReturnType<typeof dep>[]> = {
    56: [dep(1, 'Ana'), dep(4, 'Davi (só jan/2023, ex-deputado)')],
    57: [dep(1, 'Ana'), dep(2, 'Bruno'), dep(3, 'Carla')],
  }
  const despesasPorLeg: Record<number, Record<number, ReturnType<typeof lanc>[][]>> = {
    56: { 1: [[lanc(40, -40, 1)]], 4: [[lanc(300, -300, 1)]] },
    57: { 1: [[lanc(100, -100), lanc(-30, -30)], [lanc(50.1, 50.1)]], 2: [[lanc(500, 500)]], 3: [[]] },
  }

  /** API falsa: `falhas[id]` = quantas vezes as despesas desse deputado falham antes de responder. */
  function apiFalsa(falhas: Record<number, number> = {}): BuscarJson {
    const restantes = { ...falhas }
    return async <T,>(url: string): Promise<T> => {
      const u = new URL(url)
      const pagina = Number(u.searchParams.get('pagina'))
      const leg = Number(u.searchParams.get('idLegislatura'))
      const m = u.pathname.match(/deputados\/(\d+)\/despesas/)
      if (!m) return { dados: deputadosPorLeg[leg] ?? [], links: [] } as T
      const id = Number(m[1])
      if ((restantes[id] ?? 0) > 0) {
        restantes[id]--
        throw new ErroHttp(429)
      }
      const paginas = despesasPorLeg[leg]?.[id] ?? [[]]
      return { dados: paginas[pagina - 1], links: pagina < paginas.length ? [{ rel: 'next', href: '' }] : [] } as T
    }
  }

  const agora = () => new Date('2026-12-05T09:00:00Z')

  it('2025 (só legislatura 57): soma todas as páginas com a correção de sinal; ranqueia só despesa > 0', async () => {
    const s = await gerarRankingAno(2025, { buscarJson: apiFalsa(), agora })
    expect(s).toMatchObject({
      versao: 2, ano: 2025, legislaturas: [57], completo: true,
      deputadosTotal: 3, deputadosAnalisados: 3, deputadosComDespesa: 2, faltantes: [],
    })
    expect(s.geradoEm).toBe('2026-12-05T09:00:00.000Z')
    expect(s.deputados.map((d) => [d.id, d.total, d.lancamentos])).toEqual([
      [2, 500, 1],
      [1, 120.1, 3],
    ])
  })

  it('2023 (legislaturas 56 e 57): inclui janeiro e quem só exerceu mandato na legislatura anterior', async () => {
    const s = await gerarRankingAno(2023, { buscarJson: apiFalsa(), agora })
    expect(s.legislaturas).toEqual([56, 57])
    expect(s.deputadosTotal).toBe(4) // Ana aparece nas duas legislaturas e conta uma vez
    expect(s.deputados.map((d) => [d.id, d.total, d.lancamentos])).toEqual([
      [2, 500, 1],
      [4, 300, 1],
      [1, 160.1, 4],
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

  describe('travas (validarSnapshot)', () => {
    const snap = (ano: number, totais: number[]) =>
      ({
        ano,
        deputados: totais.map((total, i) => ({ id: i, nome: '', partido: '', uf: '', foto: '', total, lancamentos: 1 })),
      }) as unknown as Parameters<typeof validarSnapshot>[0]

    it('falha se a soma do ano for zero, inclusive no ano corrente', () => {
      expect(() => validarSnapshot(snap(2021, []), 2026)).toThrow(RankingInvalidoError)
      expect(() => validarSnapshot(snap(2026, []), 2026)).toThrow('soma do ano igual a zero')
    })

    it('ano encerrado: falha com menos de 400 deputados com despesa > 0', () => {
      expect(() => validarSnapshot(snap(2025, Array(399).fill(10)), 2026)).toThrow('só 399 deputado(s)')
      expect(() => validarSnapshot(snap(2025, Array(400).fill(10)), 2026)).not.toThrow()
    })

    it('ano corrente: só a trava da soma zero', () => {
      expect(() => validarSnapshot(snap(2026, [10, 20]), 2026)).not.toThrow()
    })

    it('o cenário que zerou 2019–2022 (todos sem despesa) é rejeitado', async () => {
      const vazia: BuscarJson = async <T,>(url: string) =>
        (/\/despesas/.test(url) ? { dados: [], links: [] } : { dados: [dep(1, 'Ana'), dep(2, 'Bruno')], links: [] }) as T
      const s = await gerarRankingAno(2021, { buscarJson: vazia, agora })
      expect(s.completo).toBe(true)
      expect(() => validarSnapshot(s, 2026)).toThrow(RankingInvalidoError)
    })
  })

  describe('virada do ano (aindaSemDados)', () => {
    const semDespesas =
      (falhar = false): BuscarJson =>
      async <T,>(url: string) => {
        if (!/\/despesas/.test(url)) return { dados: [dep(1, 'Ana'), dep(2, 'Bruno')], links: [] } as T
        if (falhar) throw new Error('falha de rede')
        return { dados: [], links: [] } as T
      }
    const janeiro = { anoAtual: 2027, mesAtual: 1, existeAnterior: false }
    const gerar = (ano: number, falhar = false) => gerarRankingAno(ano, { buscarJson: semDespesas(falhar), agora })

    it('tolera o ano corrente sem despesas em janeiro e fevereiro', async () => {
      const s = await gerar(2027)
      expect(aindaSemDados(s, janeiro)).toBe(true)
      expect(aindaSemDados(s, { ...janeiro, mesAtual: 2 })).toBe(true)
    })

    it('não tolera a partir de março, nem se já existir snapshot do ano', async () => {
      const s = await gerar(2027)
      expect(aindaSemDados(s, { ...janeiro, mesAtual: 3 })).toBe(false)
      expect(aindaSemDados(s, { ...janeiro, existeAnterior: true })).toBe(false)
    })

    it('não tolera ano encerrado', async () => {
      expect(aindaSemDados(await gerar(2026), janeiro)).toBe(false)
    })

    it('não tolera quando as buscas falharam ou a lista de deputados veio vazia', async () => {
      expect(aindaSemDados(await gerar(2027, true), janeiro)).toBe(false)
      const s = await gerar(2027)
      expect(aindaSemDados({ ...s, deputadosTotal: 0 }, janeiro)).toBe(false)
    })

    it('não se aplica quando já há alguma despesa', async () => {
      const s = await gerarRankingAno(2025, { buscarJson: apiFalsa(), agora })
      expect(aindaSemDados(s, { ...janeiro, anoAtual: 2025 })).toBe(false)
    })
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

  it('lê o índice de anos publicados, do mais recente ao mais antigo', async () => {
    expect(await buscarAnosPublicados(resposta(true, { anos: [2023, 2026, 2024, 2025] }))).toEqual([2026, 2025, 2024, 2023])
    expect(await buscarAnosPublicados(resposta(false, {}))).toBeNull()
    expect(await buscarAnosPublicados(resposta(true, { anos: ['x'] }))).toBeNull()
  })

  it('aceita snapshot da versão 1 e conta quem teve despesa > 0', async () => {
    const v1 = { ...valido, deputados: [{ total: 10 }, { total: 0 }] }
    const s = await buscarSnapshot(2025, resposta(true, v1))
    expect(s && contarComDespesa(s)).toBe(1)
    expect(contarComDespesa({ ...v1, versao: 2, deputadosComDespesa: 7 } as never)).toBe(7)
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
