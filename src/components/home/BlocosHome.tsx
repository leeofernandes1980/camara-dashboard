import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { Building2, Vote } from 'lucide-react'
import StatCard from '@/components/ui/StatCard'
import AvisoApiIndisponivel from '@/components/ui/AvisoApiIndisponivel'
import VotacaoCard from '@/components/votacoes/VotacaoCard'
import DeputadoCard from '@/components/deputados/DeputadoCard'
import ProposicaoCard from '@/components/proposicoes/ProposicaoCard'
import { isApiIndisponivel } from '@/lib/erros'
import {
  carregarDeputadosDestaque,
  carregarPartidos,
  carregarProposicoesRecentes,
  carregarResultadosPlenario,
  carregarVotacoesRecentes,
} from '@/lib/home'
import { anoAtual } from '@/lib/utils'

const fmt = (n: number) => n.toLocaleString('pt-BR')
const NOTA_INDISPONIVEL = 'API da Câmara indisponível'

/**
 * Executa o loader; se a API da Câmara falhar devolve `null` (o bloco mostra o próprio aviso).
 * Erros de programação continuam subindo para error.tsx.
 */
async function tentarCarregar<T>(carregar: () => Promise<T>): Promise<T | null> {
  try {
    return await carregar()
  } catch (err) {
    if (isApiIndisponivel(err)) return null
    throw err
  }
}

function Carregando({ texto = 'Carregando...' }: { texto?: string }) {
  return <p className="text-gray-400 text-sm py-4">{texto}</p>
}

// ── Indicadores: cada card tem o próprio Suspense e o próprio aviso ──

type PropsIndicador = { titulo: string; icone: typeof Vote; cor: 'blue' | 'green' | 'purple' | 'orange' }

export async function IndicadorVotacoes(props: PropsIndicador) {
  const res = await tentarCarregar(carregarVotacoesRecentes)
  return <StatCard {...props} valor={res ? fmt(res.total) : '—'} nota={res ? undefined : NOTA_INDISPONIVEL} />
}

export async function IndicadorPartidos(props: PropsIndicador) {
  const res = await tentarCarregar(carregarPartidos)
  return <StatCard {...props} valor={res ? res.dados.length : '—'} nota={res ? undefined : NOTA_INDISPONIVEL} />
}

export async function IndicadorPlenario({ campo, ...props }: PropsIndicador & { campo: 'aprovadas' | 'rejeitadas' }) {
  const res = await tentarCarregar(carregarResultadosPlenario)
  return <StatCard {...props} valor={res ? fmt(res[campo]) : '—'} nota={res ? undefined : NOTA_INDISPONIVEL} />
}

function IndicadorComSuspense({ children, titulo, icone, cor }: PropsIndicador & { children: ReactNode }) {
  return <Suspense fallback={<StatCard titulo={titulo} valor="…" icone={icone} cor={cor} />}>{children}</Suspense>
}

export function indicadoresDinamicos() {
  const votacoes: PropsIndicador = { titulo: 'Votações (30 dias)', icone: Vote, cor: 'green' }
  const partidos: PropsIndicador = { titulo: 'Partidos com bancada', icone: Building2, cor: 'purple' }
  const aprovadas: PropsIndicador = { titulo: 'Aprovadas no Plenário (30 dias)', icone: Vote, cor: 'green' }
  const rejeitadas: PropsIndicador = { titulo: 'Rejeitadas no Plenário (30 dias)', icone: Vote, cor: 'orange' }
  return {
    votacoes: <IndicadorComSuspense {...votacoes}><IndicadorVotacoes {...votacoes} /></IndicadorComSuspense>,
    partidos: <IndicadorComSuspense {...partidos}><IndicadorPartidos {...partidos} /></IndicadorComSuspense>,
    aprovadas: <IndicadorComSuspense {...aprovadas}><IndicadorPlenario {...aprovadas} campo="aprovadas" /></IndicadorComSuspense>,
    rejeitadas: <IndicadorComSuspense {...rejeitadas}><IndicadorPlenario {...rejeitadas} campo="rejeitadas" /></IndicadorComSuspense>,
  }
}

// ── Blocos de lista: título fora do Suspense, conteúdo e aviso por bloco ──

function Secao({ titulo, href, rotuloLink, children }: { titulo: string; href: string; rotuloLink: string; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-700">{titulo}</h2>
        <Link href={href} className="text-sm text-blue-600 hover:underline">{rotuloLink}</Link>
      </div>
      <Suspense fallback={<Carregando />}>{children}</Suspense>
    </div>
  )
}

export async function ListaVotacoes() {
  const res = await tentarCarregar(carregarVotacoesRecentes)
  if (!res) return <AvisoApiIndisponivel parcial={false} />
  if (res.dados.length === 0) return <p className="text-gray-400 text-sm">Nenhuma votação encontrada no período.</p>
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {res.dados.map((v) => <VotacaoCard key={v.id} votacao={v} />)}
    </div>
  )
}

export async function ListaProposicoes() {
  const res = await tentarCarregar(carregarProposicoesRecentes)
  if (!res) return <AvisoApiIndisponivel parcial={false} />
  if (res.dados.length === 0) return <p className="text-gray-400 text-sm">Nenhuma proposição encontrada.</p>
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {res.dados.map((p) => <ProposicaoCard key={p.id} proposicao={p} />)}
    </div>
  )
}

export async function ListaDeputados() {
  const res = await tentarCarregar(carregarDeputadosDestaque)
  if (!res) return <AvisoApiIndisponivel parcial={false} />
  if (res.dados.length === 0) return <p className="text-gray-400 text-sm">Nenhum deputado encontrado.</p>
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-4">
      {res.dados.map((d) => <DeputadoCard key={d.id} deputado={d} />)}
    </div>
  )
}

export function VotacoesRecentes() {
  return (
    <Secao titulo="Votações Recentes (30 dias)" href="/votacoes" rotuloLink="Ver todas →">
      <ListaVotacoes />
    </Secao>
  )
}

export function ProposicoesRecentes() {
  return (
    <Secao titulo={`Proposições Recentes (${anoAtual()})`} href="/proposicoes" rotuloLink="Ver todas →">
      <ListaProposicoes />
    </Secao>
  )
}

export function DeputadosEmDestaque() {
  return (
    <Secao titulo="Deputados em Destaque" href="/deputados" rotuloLink="Ver todos →">
      <ListaDeputados />
    </Secao>
  )
}

