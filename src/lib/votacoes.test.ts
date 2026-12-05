import { describe, expect, it } from 'vitest'
import {
  alinhamento,
  alinhamentoPorPartido,
  contarPlacar,
  contarResultados,
  extrairPlacarDaDescricao,
  lerOrientacao,
  mapaOrientacoes,
  placarDaVotacao,
} from './votacoes'
import type { Orientacao, Voto } from './types'

const voto = (tipoVoto: string, siglaPartido = 'AAA') =>
  ({ tipoVoto, deputado_: { siglaPartido } }) as unknown as Voto

const ori = (siglaPartidoBloco: string, campos: Partial<Orientacao>) =>
  ({ siglaPartidoBloco, codPartidoBloco: '1', ...campos }) as Orientacao

describe('contarPlacar', () => {
  it('conta Sim, Não (com e sem acento) e agrupa os demais em outros', () => {
    const votos = [voto('Sim'), voto('Sim'), voto('Não'), voto('NAO'), voto('Abstenção'), voto('Obstrução'), voto('Artigo 17')]
    expect(contarPlacar(votos)).toEqual({ sim: 2, nao: 2, outros: 3 })
  })

  it('retorna zeros para lista vazia e ignora tipo vazio', () => {
    expect(contarPlacar([])).toEqual({ sim: 0, nao: 0, outros: 0 })
    expect(contarPlacar([voto('')])).toEqual({ sim: 0, nao: 0, outros: 0 })
  })
})

describe('extrairPlacarDaDescricao', () => {
  it('lê Sim, Não e calcula outros pelo Total', () => {
    const d = 'Aprovada a Subemenda Substitutiva. Sim: 311; Não: 160; Abstenção: 2; Total: 473.'
    expect(extrairPlacarDaDescricao(d)).toEqual({ sim: 311, nao: 160, outros: 2 })
  })

  it('aceita placar só com Sim (unanimidade)', () => {
    expect(extrairPlacarDaDescricao('Aprovada a PEC. Sim: 465; Total: 465.')).toEqual({ sim: 465, nao: 0, outros: 0 })
  })

  it('retorna null quando não há placar (votação simbólica)', () => {
    expect(extrairPlacarDaDescricao('Aprovada a Redação Final assinada pela relatora.')).toBeNull()
    expect(extrairPlacarDaDescricao(undefined)).toBeNull()
  })

  it('não confunde palavras que terminam em "sim"', () => {
    expect(extrairPlacarDaDescricao('Assim: 12 itens')).toBeNull()
  })
})

describe('placarDaVotacao', () => {
  it('prefere os campos numéricos se a API voltar a enviá-los', () => {
    expect(placarDaVotacao({ descricao: 'Sim: 1; Não: 1', votosSim: 10, votosNao: 5, votosOutros: 1 }))
      .toEqual({ sim: 10, nao: 5, outros: 1 })
  })

  it('usa a descrição quando os campos não vêm', () => {
    expect(placarDaVotacao({ descricao: 'Rejeitado o Requerimento. Sim: 166; Não: 277; Abstenção: 2; Total: 445.' }))
      .toEqual({ sim: 166, nao: 277, outros: 2 })
  })
})

describe('lerOrientacao / mapaOrientacoes', () => {
  it('lê orientacaoVoto (nome atual da API)', () => {
    expect(lerOrientacao({ orientacaoVoto: 'Sim' })).toBe('Sim')
  })

  it('aceita orientacao (nome antigo) como alternativa', () => {
    expect(lerOrientacao({ orientacao: 'Não' })).toBe('Não')
  })

  it('devolve string vazia quando a bancada não orientou', () => {
    expect(lerOrientacao({ orientacaoVoto: '' })).toBe('')
  })

  it('aplica a orientação da federação a cada partido membro', () => {
    const mapa = mapaOrientacoes([ori('Fdr PT-PCdoB-PV', { orientacaoVoto: 'Sim' })])
    expect(mapa).toEqual({ PT: 'Sim', PCdoB: 'Sim', PV: 'Sim' })
  })

  it('a orientação do próprio partido prevalece sobre a da federação', () => {
    const mapa = mapaOrientacoes([
      ori('PSOL', { orientacaoVoto: 'Não' }),
      ori('Fdr PSOL-REDE', { orientacaoVoto: 'Sim' }),
    ])
    expect(mapa).toEqual({ PSOL: 'Não', REDE: 'Sim' })
  })

  it('não expande blocos com nome abreviado', () => {
    expect(mapaOrientacoes([ori('Bl UniPpPsd...', { orientacaoVoto: 'Sim' })])).toEqual({ 'Bl UniPpPsd...': 'Sim' })
  })

  it('monta o mapa ignorando bancadas sem orientação', () => {
    const mapa = mapaOrientacoes([
      ori('PL', { orientacaoVoto: 'Não' }),
      ori('AVANTE', { orientacaoVoto: '' }),
      ori('PSB', { orientacao: 'Sim' }),
    ])
    expect(mapa).toEqual({ PL: 'Não', PSB: 'Sim' })
  })
})

describe('alinhamento', () => {
  const mapa = { PL: 'Não', NOVO: 'Liberado' }

  it('compara voto e orientação sem diferenciar acento/caixa', () => {
    expect(alinhamento('NAO', 'PL', mapa)).toBe(true)
    expect(alinhamento('Sim', 'PL', mapa)).toBe(false)
  })

  it('retorna null para Liberado, sem orientação ou dados ausentes', () => {
    expect(alinhamento('Sim', 'NOVO', mapa)).toBeNull()
    expect(alinhamento('Sim', 'PT', mapa)).toBeNull()
    expect(alinhamento(undefined, 'PL', mapa)).toBeNull()
  })
})

describe('contarResultados', () => {
  it('conta aprovadas e rejeitadas e ignora valores fora de 0/1', () => {
    expect(contarResultados([{ aprovacao: 1 }, { aprovacao: 1 }, { aprovacao: 0 }, { aprovacao: -1 }]))
      .toEqual({ aprovadas: 2, rejeitadas: 1 })
  })
})

describe('alinhamentoPorPartido', () => {
  it('calcula percentual por partido e descarta partidos com menos de 3 votos', () => {
    const votos = [
      voto('Não', 'PL'), voto('Não', 'PL'), voto('Sim', 'PL'), voto('Não', 'PL'),
      voto('Sim', 'PSB'), voto('Sim', 'PSB'),
    ]
    const res = alinhamentoPorPartido(votos, { PL: 'Não', PSB: 'Sim' })
    expect(res).toEqual([{ partido: 'PL', total: 4, alinhados: 3, pct: 75 }])
  })

  it('ordena os partidos em ordem alfabética, não por percentual', () => {
    const votos = ['PT', 'PT', 'PT', 'NOVO', 'NOVO', 'NOVO'].map((p, i) => voto(i === 0 ? 'Não' : 'Sim', p))
    const res = alinhamentoPorPartido(votos, { PT: 'Sim', NOVO: 'Sim' })
    expect(res.map((p) => p.partido)).toEqual(['NOVO', 'PT'])
  })
})
