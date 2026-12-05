import { afterEach, describe, expect, it, vi } from 'vitest'
import { resumirDespesas, somarDespesas, valorDespesa, contarDivergenciasDocumentoGlosa } from './despesas'
import { fetchTodasDespesasDeputado } from './api'
import type { Despesa } from './types'

const despesa = (p: Partial<Despesa>) =>
  ({ ano: 2025, mes: 1, tipoDespesa: 'A', nomeFornecedor: 'F', valorDocumento: 0, valorGlosa: 0, valorLiquido: 0, ...p }) as Despesa

const BASE = 'https://dadosabertos.camara.leg.br/api/v2/deputados/1/despesas?ano=2025'

describe('valorDespesa (correção de sinal do valorLiquido)', () => {
  it('sinal invertido: documento positivo com líquido negativo vira positivo', () => {
    expect(valorDespesa({ valorDocumento: 750, valorGlosa: 0, valorLiquido: -750 })).toBe(750)
  })

  it('crédito legítimo (documento negativo) continua negativo', () => {
    expect(valorDespesa({ valorDocumento: -954.26, valorGlosa: 0, valorLiquido: -954.26 })).toBe(-954.26)
  })

  it('valor já positivo (API corrigida) é usado como veio', () => {
    expect(valorDespesa({ valorDocumento: 1469.95, valorGlosa: 0, valorLiquido: 1469.95 })).toBe(1469.95)
  })

  it('glosa ausente na API: usa o líquido corrigido (3.309,04), não documento − glosa (3.548,49)', () => {
    expect(valorDespesa({ valorDocumento: 3548.49, valorGlosa: 0, valorLiquido: -3309.04 })).toBe(3309.04)
  })

  it('trata campos ausentes como zero', () => {
    expect(valorDespesa({ valorDocumento: 0, valorGlosa: 0, valorLiquido: undefined as unknown as number })).toBe(0)
  })

  it('somarDespesas aplica a correção em cada lançamento', () => {
    expect(somarDespesas([
      despesa({ valorDocumento: 100, valorLiquido: -100 }),
      despesa({ valorDocumento: -30, valorLiquido: -30 }),
      despesa({ valorDocumento: 50, valorLiquido: 50 }),
    ])).toBe(120)
  })
})

describe('contarDivergenciasDocumentoGlosa (conferência para log)', () => {
  it('conta só divergências acima de R$ 1,00', () => {
    expect(contarDivergenciasDocumentoGlosa([
      { valorDocumento: 750, valorGlosa: 0, valorLiquido: -750 },
      { valorDocumento: 100.5, valorGlosa: 0, valorLiquido: 100 },
      { valorDocumento: 3548.49, valorGlosa: 0, valorLiquido: -3309.04 },
      { valorDocumento: -30.95, valorGlosa: 0, valorLiquido: -30.95 },
    ])).toBe(1)
  })
})

describe('resumirDespesas', () => {
  it('soma por mês, categoria e fornecedor, ordenando do maior para o menor', () => {
    const r = resumirDespesas([
      despesa({ mes: 1, tipoDespesa: 'Passagens', nomeFornecedor: 'Cia X', valorLiquido: 100 }),
      despesa({ mes: 1, tipoDespesa: 'Combustível', nomeFornecedor: 'Posto', valorLiquido: 50 }),
      despesa({ mes: 3, tipoDespesa: 'Passagens', nomeFornecedor: 'Cia X', valorLiquido: 200 }),
    ])
    expect(r.total).toBe(350)
    expect(r.quantidade).toBe(3)
    expect(r.porMes[0]).toEqual({ mes: 1, label: 'Jan', total: 150 })
    expect(r.porMes[2].total).toBe(200)
    expect(r.porMes).toHaveLength(12)
    expect(r.porCategoria).toEqual([{ categoria: 'Passagens', total: 300 }, { categoria: 'Combustível', total: 50 }])
    expect(r.porFornecedor[0]).toEqual({ fornecedor: 'Cia X', total: 300 })
  })

  it('respeita os limites de categorias e fornecedores', () => {
    const ds = ['a', 'b', 'c'].map((t, i) => despesa({ tipoDespesa: t, nomeFornecedor: t, valorLiquido: i + 1 }))
    const r = resumirDespesas(ds, { categorias: 2, fornecedores: 1 })
    expect(r.porCategoria.map((c) => c.categoria)).toEqual(['c', 'b'])
    expect(r.porFornecedor).toHaveLength(1)
  })
})

describe('fetchTodasDespesasDeputado (soma paginada)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const totalDoAno = async (id: number, ano: number, esperaMs?: number) =>
    somarDespesas(await fetchTodasDespesasDeputado(id, ano, esperaMs))

  const resposta = (url: string, paginas: number[][]) => {
    const p = Number(new URL(url).searchParams.get('pagina') ?? 1)
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        dados: paginas[p - 1].map((v) => despesa({ valorDocumento: v, valorLiquido: v })),
        links: p < paginas.length ? [{ rel: 'next', href: `${BASE}&pagina=${p + 1}` }] : [],
      }),
    }
  }

  function mockPaginas(paginas: number[][]) {
    const fetchMock = vi.fn((url: string) => Promise.resolve(resposta(url, paginas)))
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('segue o link "next" e busca as páginas em sequência', async () => {
    const fetchMock = mockPaginas([[100, 200], [300], [400]])
    const todas = await fetchTodasDespesasDeputado(1, 2025)
    expect(todas).toHaveLength(4)
    expect(fetchMock.mock.calls.map(([u]) => new URL(u).searchParams.get('pagina'))).toEqual(['1', '2', '3'])
  })

  it('registra em log de servidor os lançamentos que divergem de documento − glosa', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        dados: [
          despesa({ valorDocumento: 750, valorLiquido: -750 }),
          despesa({ valorDocumento: 3548.49, valorLiquido: -3309.04 }),
        ],
        links: [],
      }),
    })))
    expect(await totalDoAno(7, 2025)).toBeCloseTo(4059.04)
    expect(aviso).toHaveBeenCalledTimes(1)
    expect(aviso.mock.calls[0][0]).toContain('deputado 7, 2025: 1 de 2')
    aviso.mockRestore()
  })

  it('soma o ano inteiro, não só a primeira página', async () => {
    mockPaginas([[100, 200], [300], [400]])
    expect(await totalDoAno(1, 2025)).toBe(1000)
  })

  it('tenta de novo uma página que falhou', async () => {
    const paginas = [[100], [50]]
    let falhou = false
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('pagina=2') && !falhou) {
        falhou = true
        return Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) })
      }
      return Promise.resolve(resposta(url, paginas))
    })
    vi.stubGlobal('fetch', fetchMock)
    expect(await totalDoAno(1, 2025, 0)).toBe(150)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('rejeita (e não devolve 0) quando a API falha de novo', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) })))
    await expect(totalDoAno(1, 2025, 0)).rejects.toThrow()
  })
})

describe('somarDespesas', () => {
  it('soma lista vazia como zero', () => {
    expect(somarDespesas([])).toBe(0)
  })
})
