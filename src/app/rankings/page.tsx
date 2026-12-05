export const dynamic = 'force-dynamic'

import { cache, Suspense } from 'react'
import { fetchTodosDeputados, fetchProposicoes, fetchTodasVotacoes } from '@/lib/api'
import { contarResultados, ID_PLENARIO, placarDaVotacao } from '@/lib/votacoes'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import RankingDespesas from '@/components/rankings/RankingDespesas'
import DistribuicaoPartidosChart from '@/components/analise/DistribuicaoPartidosChart'
import { data30DiasAtrasISO, dataHojeISO } from '@/lib/utils'
import type { EstatisticaPartido } from '@/lib/types'
import { Users, FileText, Vote, Scale, ListOrdered, MapPin } from 'lucide-react'
import Link from 'next/link'
import FonteDados from '@/components/ui/FonteDados'
import AvisoApiIndisponivel from '@/components/ui/AvisoApiIndisponivel'

/**
 * Dados da API da Câmara usados pelos cards e pelas seções de bancadas, UFs e votações.
 * `cache` divide uma única busca entre os componentes da mesma requisição.
 */
const carregarDados = cache(async () => {
  const periodo = { dataInicio: data30DiasAtrasISO(), dataFim: dataHojeISO() }
  const [resDeputados, resProposicoes, resVotacoes] = await Promise.allSettled([
    fetchTodosDeputados(),
    fetchProposicoes({ itens: 100, ordem: 'DESC', ordenarPor: 'ano' }),
    // Plenário (idOrgao 180): é onde ocorrem as votações nominais com placar
    fetchTodasVotacoes({ ...periodo, idOrgao: ID_PLENARIO }),
  ])

  // Falha na lista de deputados não derruba a página: as seções afetadas mostram o aviso
  const falhaDeputados = resDeputados.status === 'rejected'
  const deputados = resDeputados.status === 'fulfilled' ? resDeputados.value : []
  const proposicoes = resProposicoes.status === 'fulfilled' ? resProposicoes.value.dados : []
  const votacoes = resVotacoes.status === 'fulfilled' ? resVotacoes.value : []
  const falhaVotacoes = resVotacoes.status === 'rejected'
  const falhaProposicoes = resProposicoes.status === 'rejected'
  const dataBR = (iso: string) => iso.split('-').reverse().join('/')
  const periodo30 = `${dataBR(periodo.dataInicio)} a ${dataBR(periodo.dataFim)}`

  // ── Ranking de Partidos por Bancada ─────────────────────
  const bancadaMapa: Record<string, { total: number; ufs: Set<string>; nome: string }> = {}
  for (const d of deputados) {
    if (!bancadaMapa[d.siglaPartido]) bancadaMapa[d.siglaPartido] = { total: 0, ufs: new Set(), nome: d.siglaPartido }
    bancadaMapa[d.siglaPartido].total++
    bancadaMapa[d.siglaPartido].ufs.add(d.siglaUf)
  }
  const estatisticasPartido: EstatisticaPartido[] = Object.entries(bancadaMapa).map(([sigla, v]) => ({
    sigla,
    nome: v.nome,
    totalDeputados: v.total,
    ufs: Array.from(v.ufs),
  })).sort((a, b) => b.totalDeputados - a.totalDeputados)

  // ── Ranking de UFs por representação ────────────────────
  const ufMapa: Record<string, { total: number; partidos: Set<string> }> = {}
  for (const d of deputados) {
    if (!ufMapa[d.siglaUf]) ufMapa[d.siglaUf] = { total: 0, partidos: new Set() }
    ufMapa[d.siglaUf].total++
    ufMapa[d.siglaUf].partidos.add(d.siglaPartido)
  }
  // ── Aprovação em Votações (30 dias) ─────────────────────
  const resultados = falhaVotacoes ? null : contarResultados(votacoes)

  // ── Votações mais disputadas ─────────────────────────────
  const disputadas = votacoes
    .map(v => ({ ...v, placar: placarDaVotacao(v) }))
    .filter((v): v is typeof v & { placar: NonNullable<typeof v.placar> } => v.placar !== null && v.placar.sim + v.placar.nao > 0)
    .map(v => ({ ...v, margem: Math.abs(v.placar.sim - v.placar.nao) }))
    .sort((a, b) => a.margem - b.margem)
    .slice(0, 10)

  // ── Proposições por tipo ─────────────────────────────────
  const tipoMapa: Record<string, number> = {}
  for (const p of proposicoes) {
    tipoMapa[p.siglaTipo] = (tipoMapa[p.siglaTipo] || 0) + 1
  }
  const tipoRanking = Object.entries(tipoMapa).sort(([, a], [, b]) => b - a).slice(0, 8)


  return {
    periodo, periodo30, dataBR, deputados, proposicoes, votacoes, falhaDeputados, falhaVotacoes, falhaProposicoes,
    estatisticasPartido, ufMapa, resultados, disputadas, tipoRanking,
  }
})

async function RankingsTopo() {
  const { estatisticasPartido, proposicoes, resultados, falhaDeputados, falhaVotacoes, falhaProposicoes } = await carregarDados()
  return (
    <>
    {(falhaDeputados || falhaVotacoes || falhaProposicoes) && <AvisoApiIndisponivel />}

    {/* Cards rápidos */}
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
        <Users className="w-6 h-6 text-blue-500 mx-auto mb-2" />
        <p className="text-2xl font-bold text-gray-800">{estatisticasPartido[0]?.sigla ?? '—'}</p>
        <p className="text-xs text-gray-500 mt-1">Maior bancada</p>
        <p className="text-sm text-blue-600 font-medium">{estatisticasPartido[0] ? `${estatisticasPartido[0].totalDeputados} dep.` : "—"}</p>
      </div>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
        <FileText className="w-6 h-6 text-blue-500 mx-auto mb-2" />
        <p className="text-2xl font-bold text-gray-800">{falhaProposicoes ? '—' : proposicoes.length}</p>
        <p className="text-xs text-gray-500 mt-1">Proposições recentes</p>
      </div>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
        <Vote className="w-6 h-6 text-green-500 mx-auto mb-2" />
        <p className="text-2xl font-bold text-green-600">{resultados ? resultados.aprovadas : '—'}</p>
        <p className="text-xs text-gray-500 mt-1">Aprovadas no Plenário (30 dias)</p>
      </div>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
        <Vote className="w-6 h-6 text-red-500 mx-auto mb-2" />
        <p className="text-2xl font-bold text-red-600">{resultados ? resultados.rejeitadas : '—'}</p>
        <p className="text-xs text-gray-500 mt-1">Rejeitadas no Plenário (30 dias)</p>
      </div>
    </div>
    </>
  )
}

async function RankingsDemais() {
  const { periodo, periodo30, dataBR, deputados, falhaDeputados, estatisticasPartido, ufMapa, disputadas, tipoRanking, proposicoes } = await carregarDados()
  return (
    <>
      {!falhaDeputados && (
        <>
          {/* Ranking bancadas */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <ListOrdered className="w-5 h-5 text-blue-600" />
              <div>
                <h2 className="text-lg font-semibold text-gray-800">Bancadas por número de deputados</h2>
                <FonteDados periodo={`composição em ${dataBR(periodo.dataFim)}`} />
              </div>
            </div>
            <DistribuicaoPartidosChart dados={estatisticasPartido} limite={20} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600 uppercase w-10">#</th>
                    <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Partido</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Deputados</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600 uppercase">% Câmara</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Estados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {estatisticasPartido.map((p, i) => (
                    <tr key={p.sigla} className="even:bg-gray-50 hover:bg-blue-50/30">
                      <td className="px-3 py-2.5 text-center text-gray-500 font-medium">{i + 1}</td>
                      <td className="px-4 py-2.5 font-semibold text-gray-800">{p.sigla}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-blue-700">{p.totalDeputados}</td>
                      <td className="px-4 py-2.5 text-right text-gray-600">
                        {((p.totalDeputados / deputados.length) * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-500">{p.ufs.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ranking por UF */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="w-5 h-5 text-blue-600" />
              <div>
                <h2 className="text-lg font-semibold text-gray-800">Deputados por estado (UF)</h2>
                <FonteDados periodo={`composição em ${dataBR(periodo.dataFim)}`} />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600 uppercase w-10">#</th>
                    <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Estado</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Deputados</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600 uppercase">% Câmara</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Partidos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {Object.entries(ufMapa)
                    .sort(([, a], [, b]) => b.total - a.total)
                    .map(([uf, v], i) => (
                      <tr key={uf} className="even:bg-gray-50 hover:bg-blue-50/30">
                        <td className="px-3 py-2.5 text-center text-gray-500 font-medium">{i + 1}</td>
                        <td className="px-4 py-2.5 font-semibold text-gray-800">{uf}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-blue-700">{v.total}</td>
                        <td className="px-4 py-2.5 text-right text-gray-600">
                          {((v.total / deputados.length) * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-500">{v.partidos.size}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Votações mais disputadas */}
          {disputadas.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Scale className="w-5 h-5 text-blue-600" />
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">Votações com menor margem entre Sim e Não (Plenário)</h2>
                  <FonteDados periodo={periodo30} observacao="votações nominais" />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600 uppercase">Votação</th>
                      <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600 uppercase">Sim</th>
                      <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600 uppercase">Não</th>
                      <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600 uppercase">Margem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {disputadas.map((v) => (
                      <tr key={v.id} className="even:bg-gray-50 hover:bg-blue-50/30">
                        <td className="px-4 py-2.5">
                          <Link href={`/votacoes/${v.id}`} className="text-blue-700 hover:underline text-xs font-medium">
                            {(v.descricao ?? v.proposicaoObjeto ?? 'Sem descrição').slice(0, 70)}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-center font-semibold text-green-700">{v.placar.sim}</td>
                        <td className="px-3 py-2.5 text-center font-semibold text-red-700">{v.placar.nao}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full text-xs font-bold">
                            {v.margem}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Proposições por tipo */}
          {tipoRanking.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <FileText className="w-5 h-5 text-blue-600" />
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">Proposições por tipo</h2>
                  <FonteDados periodo={`as ${proposicoes.length} proposições mais recentes`} />
                </div>
              </div>
              <div className="space-y-2.5">
                {tipoRanking.map(([tipo, count]) => (
                  <div key={tipo} className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-gray-800 w-24">{tipo}</span>
                    <div className="flex-1 bg-gray-200 rounded-full h-2.5">
                      <div
                        className="bg-blue-500 h-2.5 rounded-full"
                        style={{ width: `${(count / (tipoRanking[0]?.[1] ?? 1)) * 100}%` }}
                      />
                    </div>
                    <span className="text-sm text-gray-500 w-10 text-right">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}

export default async function RankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const bruto = Number((await searchParams).ano)
  const ano = Number.isInteger(bruto) && bruto > 2000 ? bruto : null
  // Três áreas independentes: o card de despesas lê só o snapshot e não espera a API da Câmara
  return (
    <div className="space-y-8">
    <div>
      <h1 className="text-2xl font-bold text-gray-800">Rankings & Análises</h1>
      <p className="text-gray-500 mt-1">
        Classificações descritivas com dados oficiais da Câmara dos Deputados (legislatura atual)
      </p>
    </div>

      <Suspense fallback={<LoadingSpinner />}>
        <RankingsTopo />
      </Suspense>

      {/* Gastos CEAP — snapshot diário gerado pelo workflow "Ranking de despesas CEAP" */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        {/* Título (com "parcial, até" no ano corrente) fica no componente: depende da data do snapshot */}
        <Suspense fallback={<LoadingSpinner />}>
          <RankingDespesas anoPedido={ano} />
        </Suspense>
      </div>

      <Suspense fallback={<LoadingSpinner />}>
        <RankingsDemais />
      </Suspense>
    </div>
  )
}
