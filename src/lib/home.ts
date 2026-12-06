import { cache } from 'react'
import { fetchDeputados, fetchPartidos, fetchProposicoes, fetchTodasVotacoes, fetchVotacoesComTotal } from './api'
import { contarResultados, ID_PLENARIO } from './votacoes'
import { anoAtual, data30DiasAtrasISO, dataHojeISO } from './utils'

/** Os dados da Home não precisam mudar a cada segundo: 5 min de cache de dados (Next/Vercel). */
export const REVALIDATE_HOME_S = 300

const periodo = () => ({ dataInicio: data30DiasAtrasISO(), dataFim: dataHojeISO() })

/**
 * Cada loader é memoizado por renderização (React `cache`), para os cards que usam o mesmo dado
 * (ex.: total e lista recente de votações) fazerem uma só requisição. Os loaders LANÇAM em falha:
 * quem os usa decide o aviso, e nenhum erro vira "resultado vazio" em cache.
 */

/** Seis votações mais recentes e o total do período (uma requisição; total = X-Total-Count). */
export const carregarVotacoesRecentes = cache(() =>
  fetchVotacoesComTotal({ ...periodo(), itens: 6, ordem: 'DESC', ordenarPor: 'dataHoraRegistro' }, REVALIDATE_HOME_S)
)

/** Aprovadas e rejeitadas no Plenário no período (a API não filtra por resultado: pagina e conta). */
export const carregarResultadosPlenario = cache(async () =>
  contarResultados(await fetchTodasVotacoes({ ...periodo(), idOrgao: ID_PLENARIO }, 20, REVALIDATE_HOME_S))
)

export const carregarPartidos = cache(() => fetchPartidos({ itens: 100 }, REVALIDATE_HOME_S))

export const carregarProposicoesRecentes = cache(() =>
  fetchProposicoes({ ano: anoAtual(), itens: 6, ordem: 'DESC', ordenarPor: 'ano' }, REVALIDATE_HOME_S)
)

export const carregarDeputadosDestaque = cache(() => fetchDeputados({ itens: 8 }))
