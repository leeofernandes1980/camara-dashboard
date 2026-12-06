// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import RankingTable, { type RankingItem } from './RankingTable'

const itens: RankingItem[] = [
  { posicao: 1, id: 1, nome: 'Fulano', siglaPartido: 'AAA', siglaUf: 'SP', urlFoto: '', valor: 1234.5, tipo: 'moeda' },
]

describe('RankingTable', () => {
  it('mantém Partido, UF e Total alcançáveis por rolagem horizontal em telas estreitas', () => {
    render(<RankingTable items={itens} titulo="Ranking de teste" />)
    const regiao = screen.getByRole('region', { name: 'Ranking de teste' })
    expect(regiao.className).toContain('overflow-x-auto')
    expect(regiao.getAttribute('tabindex')).toBe('0')
    expect(regiao.querySelector('table')).toBeTruthy()
    for (const rotulo of ['Partido', 'UF', 'Total']) expect(screen.getByText(rotulo)).toBeTruthy()
  })
})
