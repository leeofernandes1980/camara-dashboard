import { afterEach, describe, expect, it, vi } from 'vitest'
import { resumirDespesas, somarDespesas } from './despesas'
import { fetchDespesasTotalDeputado, fetchTodasDespesasDeputado } from './api'
import type { Despesa } from './types'

const despesa = (p: Partial<Despesa>) =>
  ({ ano: 2025, mes: 1, tipoDespesa: 'A', nomeFornecedor: 'F', valorDocumento: 0, valorGlosa: 0, valorLiquido: 0, ...p }) as Despesa

const BASE = 'https://dadosabertos.camara.leg.br/api/v2/deputados/1/despesas?ano=2025'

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

describe('fetchTodasDespesasDeputado / fetchDespesasTotalDeputado (soma paginada)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const resposta = (url: string, paginas: number[][]) => {
    const p = Number(new URL(url).searchParams.get('pagina') ?? 1)
    return {
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        dados: paginas[p - 1].map((v) => despesa({ valorLiquido: v })),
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

  it('soma o ano inteiro, não só a primeira página', async () => {
    mockPaginas([[100, 200], [300], [400]])
    expect(await fetchDespesasTotalDeputado(1, 2025)).toBe(1000)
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
    expect(await fetchDespesasTotalDeputado(1, 2025, 0)).toBe(150)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('devolve null (e não 0) quando a API falha de novo', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) })))
    expect(await fetchDespesasTotalDeputado(1, 2025, 0)).toBeNull()
  })
})

describe('somarDespesas', () => {
  it('soma lista vazia como zero', () => {
    expect(somarDespesas([])).toBe(0)
  })
})
