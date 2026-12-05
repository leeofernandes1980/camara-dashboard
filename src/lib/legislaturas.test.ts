import { describe, expect, it } from 'vitest'
import { juntarSemDuplicar, legislaturasDoAno } from './legislaturas'

describe('legislaturasDoAno (legislaturas começam em 1º de fevereiro)', () => {
  it('2019: janeiro na 55ª, fevereiro–dezembro na 56ª', () => {
    expect(legislaturasDoAno(2019)).toEqual([55, 56])
  })

  it('2020–2022: só a 56ª', () => {
    expect(legislaturasDoAno(2020)).toEqual([56])
    expect(legislaturasDoAno(2021)).toEqual([56])
    expect(legislaturasDoAno(2022)).toEqual([56])
  })

  it('2023: janeiro na 56ª, fevereiro–dezembro na 57ª', () => {
    expect(legislaturasDoAno(2023)).toEqual([56, 57])
  })

  it('2024–2026: só a 57ª; 2027 volta a ter duas (57ª e 58ª)', () => {
    expect(legislaturasDoAno(2024)).toEqual([57])
    expect(legislaturasDoAno(2025)).toEqual([57])
    expect(legislaturasDoAno(2026)).toEqual([57])
    expect(legislaturasDoAno(2027)).toEqual([57, 58])
  })
})

describe('juntarSemDuplicar', () => {
  const l = (cod: number, valor: number, mes = 1) => ({
    codDocumento: cod, numDocumento: 'n', dataDocumento: '2023-01-10', mes, valorDocumento: valor, valorLiquido: valor, cnpjCpfFornecedor: 'x',
  })

  it('junta janeiro (legislatura anterior) com o restante do ano', () => {
    expect(juntarSemDuplicar([[l(1, 10)], [l(2, 20, 2), l(3, 30, 3)]]).map((d) => d.codDocumento)).toEqual([1, 2, 3])
  })

  it('não duplica um lançamento que vier nas duas legislaturas', () => {
    expect(juntarSemDuplicar([[l(1, 10)], [l(1, 10), l(2, 20, 2)]]).map((d) => d.codDocumento)).toEqual([1, 2])
  })

  it('mantém lançamentos iguais dentro da mesma legislatura (ex.: codDocumento 0)', () => {
    expect(juntarSemDuplicar([[l(0, 5), l(0, 5)], []])).toHaveLength(2)
    expect(juntarSemDuplicar([[l(0, 5)], [l(0, 5), l(0, 5)]])).toHaveLength(2)
  })
})
