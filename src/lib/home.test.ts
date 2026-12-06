import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({
  fetchDeputados: vi.fn().mockResolvedValue({ dados: [], links: [] }),
  fetchPartidos: vi.fn().mockResolvedValue({ dados: [], links: [] }),
  fetchProposicoes: vi.fn().mockResolvedValue({ dados: [], links: [] }),
  fetchTodasVotacoes: vi.fn().mockResolvedValue([{ aprovacao: 1 }, { aprovacao: 1 }, { aprovacao: 0 }, { aprovacao: -1 }]),
  fetchVotacoesComTotal: vi.fn().mockResolvedValue({ dados: [], total: 5 }),
}))

import * as api from './api'
import {
  carregarPartidos,
  carregarProposicoesRecentes,
  carregarResultadosPlenario,
  carregarVotacoesRecentes,
  REVALIDATE_HOME_S,
} from './home'

afterEach(() => vi.clearAllMocks())

describe('loaders da Home', () => {
  it('cache de 5 minutos para os dados da Home', () => {
    expect(REVALIDATE_HOME_S).toBe(300)
  })

  it('votações recentes e total vêm de UMA chamada, com revalidate de 5 min', async () => {
    await carregarVotacoesRecentes()
    expect(api.fetchVotacoesComTotal).toHaveBeenCalledTimes(1)
    const [params, revalidate] = vi.mocked(api.fetchVotacoesComTotal).mock.calls[0]
    expect(params).toMatchObject({ itens: 6, ordem: 'DESC', ordenarPor: 'dataHoraRegistro' })
    expect(revalidate).toBe(REVALIDATE_HOME_S)
  })

  it('Plenário: pagina com revalidate de 5 min e conta aprovadas e rejeitadas', async () => {
    const res = await carregarResultadosPlenario()
    expect(res).toEqual({ aprovadas: 2, rejeitadas: 1 })
    const [params, , revalidate] = vi.mocked(api.fetchTodasVotacoes).mock.calls[0]
    expect(params).toMatchObject({ idOrgao: 180 })
    expect(revalidate).toBe(REVALIDATE_HOME_S)
  })

  it('partidos e proposições recentes usam revalidate de 5 min', async () => {
    await carregarPartidos()
    await carregarProposicoesRecentes()
    expect(vi.mocked(api.fetchPartidos).mock.calls[0][1]).toBe(REVALIDATE_HOME_S)
    expect(vi.mocked(api.fetchProposicoes).mock.calls[0][1]).toBe(REVALIDATE_HOME_S)
  })

  it('não engole erro: se a API falhar, o loader lança (nada de resultado vazio como sucesso)', async () => {
    vi.mocked(api.fetchVotacoesComTotal).mockRejectedValueOnce(new Error('falhou'))
    await expect(carregarVotacoesRecentes()).rejects.toThrow('falhou')
  })
})
