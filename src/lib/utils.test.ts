import { describe, expect, it, vi, afterEach } from 'vitest'
import {
  formatarData,
  formatarMoeda,
  formatarPlacar,
  corVoto,
  corAprovacao,
  truncarTexto,
  anoAtual,
  anosDisponiveis,
  dataHojeISO,
  data30DiasAtrasISO,
} from './utils'

describe('formatarData', () => {
  it('converte ISO para dd/mm/aaaa', () => {
    expect(formatarData('2024-03-15T10:00:00')).toBe('15/03/2024')
  })

  it('retorna travessão para string vazia', () => {
    expect(formatarData('')).toBe('—')
  })
})

describe('formatarMoeda', () => {
  it('formata número como BRL', () => {
    const resultado = formatarMoeda(1500.5)
    expect(resultado).toContain('R$')
    expect(resultado.replace(/ /g, ' ')).toContain('1.500,50')
  })

  it('formata zero corretamente', () => {
    expect(formatarMoeda(0).replace(/ /g, ' ')).toContain('0,00')
  })
})

describe('formatarPlacar', () => {
  it('monta a string de placar', () => {
    expect(formatarPlacar(300, 150, 5)).toBe('Sim: 300 | Não: 150 | Outros: 5')
  })
})

describe('corVoto', () => {
  it.each([
    ['Sim', 'green'],
    ['Não', 'red'],
    ['Abstenção', 'yellow'],
    ['Obstrução', 'orange'],
    ['Art. 17', 'purple'],
    ['Desconhecido', 'gray'],
  ])('classifica "%s" com cor %s', (voto, corEsperada) => {
    expect(corVoto(voto)).toContain(corEsperada)
  })
})

describe('corAprovacao', () => {
  it('retorna green para aprovado (1)', () => {
    expect(corAprovacao(1)).toBe('green')
  })

  it('retorna red para não aprovado (0)', () => {
    expect(corAprovacao(0)).toBe('red')
  })
})

describe('truncarTexto', () => {
  it('não trunca texto menor que o limite', () => {
    expect(truncarTexto('curto', 10)).toBe('curto')
  })

  it('trunca e adiciona reticências quando excede o limite', () => {
    expect(truncarTexto('um texto bem longo', 8)).toBe('um texto...')
  })

  it('retorna travessão para texto vazio', () => {
    expect(truncarTexto('', 10)).toBe('—')
  })
})

describe('funções de data', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('anoAtual reflete o ano do sistema', () => {
    vi.setSystemTime(new Date('2025-06-01'))
    expect(anoAtual()).toBe(2025)
  })

  it('anosDisponiveis vai do ano atual até 2019', () => {
    vi.setSystemTime(new Date('2022-06-15'))
    expect(anosDisponiveis()).toEqual([2022, 2021, 2020, 2019])
  })

  it('dataHojeISO retorna data de hoje no formato ISO', () => {
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'))
    expect(dataHojeISO()).toBe('2025-06-15')
  })

  it('data30DiasAtrasISO retorna 30 dias antes de hoje', () => {
    vi.setSystemTime(new Date('2025-06-15T12:00:00Z'))
    expect(data30DiasAtrasISO()).toBe('2025-05-16')
  })
})
