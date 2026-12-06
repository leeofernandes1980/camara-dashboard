export const dynamic = 'force-dynamic'

import { Users, Calendar } from 'lucide-react'
import Link from 'next/link'
import StatCard from '@/components/ui/StatCard'
import { DeputadosEmDestaque, indicadoresDinamicos, ProposicoesRecentes, VotacoesRecentes } from '@/components/home/BlocosHome'
import { dataHojeISO } from '@/lib/utils'

/**
 * Cada bloco da Home carrega (e falha) sozinho, com o próprio Suspense e o próprio aviso:
 * uma chamada lenta ou com erro não derruba a página inteira. Os dados vêm do cache de 5 min.
 */
export default function HomePage() {
  const indicadores = indicadoresDinamicos()
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Painel da Câmara dos Deputados</h1>
        <p className="text-gray-500 mt-1">
          Dados públicos em tempo real via API da Câmara dos Deputados • {dataHojeISO().split('-').reverse().join('/')}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard titulo="Deputados Federais" valor={513} icone={Users} cor="blue" />
        {indicadores.votacoes}
        {indicadores.partidos}
        {indicadores.aprovadas}
        {indicadores.rejeitadas}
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

      <VotacoesRecentes />

      <ProposicoesRecentes />

      <DeputadosEmDestaque />
    </div>
  )
}
