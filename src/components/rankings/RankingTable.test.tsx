// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import RankingTable, { type RankingItem } from './RankingTable'

const itens: RankingItem[] = [
  { posicao: 1, id: 1, nome: 'Fulano', siglaPartido: 'AAA', siglaUf: 'SP', urlFoto: '', valor: 1234.5, tipo: 'moeda' },
]

afterEach(cleanup)

describe('RankingTable', () => {
  it('mantém a rolagem horizontal como reserva e rótulos acessíveis', () => {
    render(<RankingTable items={itens} titulo="Ranking de teste" />)
    const regiao = screen.getByRole('region', { name: 'Ranking de teste' })
    expect(regiao.className).toContain('overflow-x-auto')
    expect(regiao.getAttribute('tabindex')).toBe('0')
    expect(regiao.querySelector('table')).toBeTruthy()
  })

  it('abaixo de 640 px mostra Partido e UF sob o nome e oculta as colunas', () => {
    const { container } = render(<RankingTable items={itens} />)
    const subLinha = screen.getByText('AAA · SP')
    expect(subLinha.className).toContain('sm:hidden')
    // colunas Partido e UF só a partir de 640 px
    const cabecalhos = Array.from(container.querySelectorAll('th'))
    for (const rotulo of ['Partido', 'UF']) {
      expect(cabecalhos.find((th) => th.textContent === rotulo)?.className).toContain('hidden sm:table-cell')
    }
    const celulas = Array.from(container.querySelectorAll('tbody td'))
    expect(celulas[2].className).toContain('hidden sm:table-cell')
    expect(celulas[3].className).toContain('hidden sm:table-cell')
    // # e Total (e o nome) continuam sempre visíveis
    expect(cabecalhos.find((th) => th.textContent === 'Total')?.className).not.toContain('hidden')
    expect(screen.getByText('R$ 1.234,50')).toBeTruthy()
  })
})
