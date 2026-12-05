export const dynamic = 'force-dynamic'

import { Suspense } from 'react'
import { Users, Vote, Building2, Calendar, FileText, BarChart3 } from 'lucide-react'
import Link from 'next/link'
import StatCard from '@/components/ui/StatCard'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import VotacaoCard from '@/components/votacoes/VotacaoCard'
import DeputadoCard from '@/components/deputados/DeputadoCard'
import ProposicaoCard from '@/components/proposicoes/ProposicaoCard'
import { fetchDeputados, fetchVotacoes, fetchProposicoes, fetchPartidos, fetchTotalVotacoes, fetchTodasVotacoes } from '@/lib/api'
import { contarResultados, ID_PLENARIO } from '@/lib/votacoes'
import { algumaFalha } from '@/lib/erros'
import AvisoApiIndisponivel from '@/components/ui/AvisoApiIndisponivel'
import { data30DiasAtrasISO, dataHojeISO, anoAtual } from '@/lib/utils'

async function HomeContent() {
  const periodo = { dataInicio: data30DiasAtrasISO(), dataFim: dataHojeISO() }
  const [resDeputados, resVotacoes, resProposicoes, resPartidos, resTotal, resPlenario] =
    await Promise.allSettled([
      fetchDeputados({ itens: 8 }),
      fetchVotacoes({ ...periodo, itens: 6, ordem: 'DESC', ordenarPor: 'dataHoraRegistro' }),
      fetchProposicoes({ ano: anoAtual(), itens: 6, ordem: 'DESC', ordenarPor: 'ano' }),
      fetchPartidos({ itens: 100 }),
      // Total do período via X-Total-Count (antes contava só os cards baixados)
      fetchTotalVotacoes(periodo),
      // A API não filtra por resultado: conta aprovadas/rejeitadas nas votações do Plenário
      fetchTodasVotacoes({ ...periodo, idOrgao: ID_PLENARIO }),
    ])

  const deputados = resDeputados.status === 'fulfilled' ? resDeputados.value.dados : []
  const votacoes = resVotacoes.status === 'fulfilled' ? resVotacoes.value.dados : []
  const proposicoes = resProposicoes.status === 'fulfilled' ? resProposicoes.value.dados : []
  const totalPartidos = resPartidos.status === 'fulfilled' ? resPartidos.value.dados.length : '—'
  const houveFalha = algumaFalha(resDeputados, resVotacoes, resProposicoes, resPartidos, resTotal, resPlenario)

  const fmt = (n: number) => n.toLocaleString('pt-BR')
  const totalVotacoes = resTotal.status === 'fulfilled' ? fmt(resTotal.value) : '—'
  const resultados = resPlenario.status === 'fulfilled' ? contarResultados(resPlenario.value) : null
  const aprovadas = resultados ? fmt(resultados.aprovadas) : '—'
  const rejeitadas = resultados ? fmt(resultados.rejeitadas) : '—'

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Painel da Câmara dos Deputados</h1>
        <p className="text-gray-500 mt-1">
          Dados públicos em tempo real via API da Câmara dos Deputados • {dataHojeISO().split('-').reverse().join('/')}
        </p>
      </div>

      {houveFalha && <AvisoApiIndisponivel />}

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard titulo="Deputados Federais" valor={513} icone={Users} cor="blue" />
        <StatCard titulo="Votações (30 dias)" valor={totalVotacoes} icone={Vote} cor="green" />
        <StatCard titulo="Partidos com bancada" valor={totalPartidos} icone={Building2} cor="purple" />
        <StatCard titulo="Aprovadas no Plenário (30 dias)" valor={aprovadas} icone={Vote} cor="green" />
        <StatCard titulo="Rejeitadas no Plenário (30 dias)" valor={rejeitadas} icone={Vote} cor="orange" />
        <StatCard titulo="Legislatura Atual" valor={57} icone={Calendar} cor="blue" />
      </div>

      {/* Links rápidos */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { href: '/rankings', label: 'Rankings', sub: 'Despesas, bancadas, UFs', cor: 'bg-yellow-50 border-yellow-200 text-yellow-700' },
          { href: '/analise', label: 'Análise', sub: 'Composição da Câmara', cor: 'bg-blue-50 border-blue-200 text-blue-700' },
          { href: '/proposicoes', label: 'Proposições', sub: 'PLs, PECs, MPVs', cor: 'bg-green-50 border-green-200 text-green-700' },
          { href: '/partidos', label: 'Partidos', sub: 'Bancadas e membros', cor: 'bg-purple-50 border-purple-200 text-purple-700' },
        ].map(({ href, label, sub, cor }) => (
          <Link key={href} href={href}
            className={`p-4 rounded-lg border ${cor} hover:opacity-80 transition-opacity`}>
            <p className="font-semibold text-sm">{label}</p>
            <p className="text-xs opacity-70 mt-0.5">{sub}</p>
          </Link>
        ))}
      </div>

      {/* Votações recentes */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-700">Votações Recentes (30 dias)</h2>
          <Link href="/votacoes" className="text-sm text-blue-600 hover:underline">Ver todas →</Link>
        </div>
        {resVotacoes.status === 'rejected' ? (
          <p className="text-gray-400 text-sm">Não foi possível carregar as votações (API da Câmara indisponível).</p>
        ) : votacoes.length === 0 ? (
          <p className="text-gray-400 text-sm">Nenhuma votação encontrada no período.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {votacoes.map((v) => <VotacaoCard key={v.id} votacao={v} />)}
          </div>
        )}
      </div>

      {/* Proposições recentes */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-700">Proposições Recentes ({anoAtual()})</h2>
          <Link href="/proposicoes" className="text-sm text-blue-600 hover:underline">Ver todas →</Link>
        </div>
        {resProposicoes.status === 'rejected' ? (
          <p className="text-gray-400 text-sm">Não foi possível carregar as proposições (API da Câmara indisponível).</p>
        ) : proposicoes.length === 0 ? (
          <p className="text-gray-400 text-sm">Nenhuma proposição encontrada.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {proposicoes.map((p) => <ProposicaoCard key={p.id} proposicao={p} />)}
          </div>
        )}
      </div>

      {/* Deputados em destaque */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-700">Deputados em Destaque</h2>
          <Link href="/deputados" className="text-sm text-blue-600 hover:underline">Ver todos →</Link>
        </div>
        {deputados.length === 0 ? (
          <p className="text-gray-400 text-sm">Não foi possível carregar os deputados (API da Câmara indisponível).</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-4">
            {deputados.map((d) => <DeputadoCard key={d.id} deputado={d} />)}
          </div>
        )}
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <HomeContent />
    </Suspense>
  )
}
