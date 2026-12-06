// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ApiCamaraError } from '@/lib/erros'

vi.mock('@/lib/home', () => ({
  carregarDeputadosDestaque: vi.fn(),
  carregarPartidos: vi.fn(),
  carregarProposicoesRecentes: vi.fn(),
  carregarResultadosPlenario: vi.fn(),
  carregarVotacoesRecentes: vi.fn(),
}))
vi.mock('@/components/votacoes/VotacaoCard', () => ({ default: ({ votacao }: { votacao: { id: string } }) => <div>votação {votacao.id}</div> }))
vi.mock('@/components/proposicoes/ProposicaoCard', () => ({ default: ({ proposicao }: { proposicao: { id: number } }) => <div>proposição {proposicao.id}</div> }))
vi.mock('@/components/deputados/DeputadoCard', () => ({ default: ({ deputado }: { deputado: { id: number } }) => <div>deputado {deputado.id}</div> }))

import * as home from '@/lib/home'
import { IndicadorPartidos, IndicadorPlenario, IndicadorVotacoes, ListaDeputados, ListaProposicoes, ListaVotacoes } from './BlocosHome'

const props = { titulo: 'Indicador', icone: (() => null) as never, cor: 'blue' as const }
const falhaApi = () => new ApiCamaraError('http', 'HTTP 429', 429)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('indicadores com aviso próprio', () => {
  it('mostra o valor quando a chamada funciona', async () => {
    vi.mocked(home.carregarVotacoesRecentes).mockResolvedValue({ dados: [], total: 1882 })
    render(await IndicadorVotacoes(props))
    expect(screen.getByText('1.882')).toBeTruthy()
    expect(screen.queryByText(/indisponível/i)).toBeNull()
  })

  it('mostra "—" e o aviso só no card que falhou', async () => {
    vi.mocked(home.carregarVotacoesRecentes).mockRejectedValue(falhaApi())
    vi.mocked(home.carregarPartidos).mockResolvedValue({ dados: new Array(21).fill({}), links: [] })
    render(<>{await IndicadorVotacoes({ ...props, titulo: 'Votações' })}{await IndicadorPartidos({ ...props, titulo: 'Partidos' })}</>)
    expect(screen.getAllByText('—')).toHaveLength(1)
    expect(screen.getAllByText('API da Câmara indisponível')).toHaveLength(1)
    expect(screen.getByText('21')).toBeTruthy()
  })

  it('Plenário: aprovadas e rejeitadas', async () => {
    vi.mocked(home.carregarResultadosPlenario).mockResolvedValue({ aprovadas: 392, rejeitadas: 26 })
    render(<>{await IndicadorPlenario({ ...props, campo: 'aprovadas' })}{await IndicadorPlenario({ ...props, campo: 'rejeitadas' })}</>)
    expect(screen.getByText('392')).toBeTruthy()
    expect(screen.getByText('26')).toBeTruthy()
  })
})

describe('blocos de lista: uma falha não derruba os outros', () => {
  it('votações indisponíveis, proposições e deputados normais', async () => {
    vi.mocked(home.carregarVotacoesRecentes).mockRejectedValue(falhaApi())
    vi.mocked(home.carregarProposicoesRecentes).mockResolvedValue({ dados: [{ id: 7 }] as never, links: [] })
    vi.mocked(home.carregarDeputadosDestaque).mockResolvedValue({ dados: [{ id: 3 }] as never, links: [] })
    render(<>{await ListaVotacoes()}{await ListaProposicoes()}{await ListaDeputados()}</>)
    expect(screen.getAllByText(/API da Câmara indisponível/)).toHaveLength(1)
    expect(screen.getByText('proposição 7')).toBeTruthy()
    expect(screen.getByText('deputado 3')).toBeTruthy()
  })

  it('lista vazia (sem erro) mostra a mensagem neutra, sem aviso de indisponível', async () => {
    vi.mocked(home.carregarVotacoesRecentes).mockResolvedValue({ dados: [], total: 0 })
    render(await ListaVotacoes())
    expect(screen.getByText('Nenhuma votação encontrada no período.')).toBeTruthy()
    expect(screen.queryByText(/indisponível/i)).toBeNull()
  })

  it('erro que não é da API (bug) não vira aviso: sobe para error.tsx', async () => {
    vi.mocked(home.carregarVotacoesRecentes).mockRejectedValue(new TypeError('bug'))
    await expect(ListaVotacoes()).rejects.toThrow('bug')
  })
})
