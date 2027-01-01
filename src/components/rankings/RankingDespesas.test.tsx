// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import RankingDespesas from './RankingDespesas'

const snapshot = (ano: number) => ({
  versao: 2,
  ano,
  geradoEm: '2027-01-01T18:00:00Z',
  completo: true,
  deputadosTotal: 1,
  deputadosAnalisados: 1,
  deputadosComDespesa: 1,
  faltantes: [],
  deputados: [{ id: 1, nome: 'Fulano', partido: 'AAA', uf: 'SP', foto: '', total: 10, lancamentos: 1 }],
})

/** Simula a branch dados-ranking com os anos informados. */
const publicar = (anos: number[]) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('/index.json')) return { ok: true, json: async () => ({ anos }) }
      const ano = Number(url.match(/(\d{4})\.json$/)?.[1])
      return { ok: anos.includes(ano), json: async () => snapshot(ano) }
    })
  )

const opcoes = () => screen.getAllByRole('option').map((o) => o.textContent)
const selecionado = () => (screen.getByRole('combobox') as HTMLSelectElement).value
const titulo = () => screen.getByRole('heading').textContent

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-02T12:00:00Z'))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ano corrente ainda sem dados', () => {
  it('lista o ano corrente, mas abre no último ano publicado', async () => {
    publicar([2026, 2025])
    render(await RankingDespesas({ anoPedido: null }))
    expect(opcoes()).toEqual(['2027', '2026', '2025'])
    expect(selecionado()).toBe('2026')
    expect(screen.queryByText(/Ainda não há despesas/)).toBeNull()
  })

  it('ao escolher o ano corrente, avisa que ainda não há despesas', async () => {
    publicar([2026, 2025])
    render(await RankingDespesas({ anoPedido: 2027 }))
    expect(selecionado()).toBe('2027')
    expect(titulo()).toContain('2027')
    expect(screen.getByText(/Ainda não há despesas publicadas para 2027/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('com o ano publicado, mostra o ranking sem repetir o ano na lista', async () => {
    publicar([2027, 2026])
    render(await RankingDespesas({ anoPedido: null }))
    expect(opcoes()).toEqual(['2027', '2026'])
    expect(selecionado()).toBe('2027')
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.queryByText(/Ainda não há despesas/)).toBeNull()
  })
})
