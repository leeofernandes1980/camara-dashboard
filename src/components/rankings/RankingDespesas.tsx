import { Receipt } from 'lucide-react'
import RankingTable, { type RankingItem } from './RankingTable'
import SeletorAnoRanking from './SeletorAnoRanking'
import FonteDados from '@/components/ui/FonteDados'
import { NOTA_SINAL_VALOR_LIQUIDO } from '@/lib/despesas'
import {
  buscarAnosPublicados,
  buscarSnapshot,
  contarComDespesa,
  formatarDataBR,
  formatarDataHoraBR,
  snapshotDesatualizado,
} from '@/lib/ranking/leitura'
import { anoAtual } from '@/lib/utils'

function Titulo({ ano, parcialAte }: { ano: number; parcialAte?: string }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <Receipt className="w-5 h-5 text-blue-600" />
      <h2 className="text-lg font-semibold text-gray-800">
        Maiores despesas CEAP registradas em {ano}
        {parcialAte && <span className="ml-2 text-sm font-normal text-gray-500">(parcial, até {parcialAte})</span>}
      </h2>
    </div>
  )
}

/** Ranking anual de despesas CEAP lido de um snapshot gerado diariamente (GitHub Actions). */
export default async function RankingDespesas({ anoPedido }: { anoPedido: number | null }) {
  // O seletor lista os anos com snapshot publicado (index.json da branch dados-ranking) e o
  // ano corrente, mesmo antes de ter dados. A página abre no último ano publicado.
  const publicados = await buscarAnosPublicados()
  const atual = anoAtual()
  const atualSemDados = publicados !== null && publicados.length > 0 && !publicados.includes(atual)
  const anoDisponivel =
    publicados === null || (anoPedido !== null && publicados.includes(anoPedido)) || (atualSemDados && anoPedido === atual)
  const ano = anoPedido !== null && anoDisponivel ? anoPedido : (publicados?.[0] ?? atual)
  const anos = !publicados?.length ? [ano] : atualSemDados ? [atual, ...publicados] : publicados

  if (atualSemDados && ano === atual) {
    return (
      <>
        <Titulo ano={ano} />
        <div className="flex flex-col items-center gap-4 py-10">
          <p className="text-center text-sm text-gray-600">
            Ainda não há despesas publicadas para {ano}. O ranking aparece aqui depois dos primeiros lançamentos; a
            atualização é diária.
          </p>
          <SeletorAnoRanking ano={ano} anos={anos} />
        </div>
      </>
    )
  }

  const snapshot = await buscarSnapshot(ano)

  if (!snapshot) {
    return (
      <>
        <Titulo ano={ano} />
        <div className="flex flex-col items-center gap-4 py-10">
          <p className="text-sm text-gray-600">Ranking temporariamente indisponível.</p>
          <SeletorAnoRanking ano={ano} anos={anos} />
        </div>
      </>
    )
  }

  const corrente = snapshot.ano === anoAtual()
  const ate = formatarDataBR(snapshot.geradoEm)
  const items: RankingItem[] = snapshot.deputados.slice(0, 50).map((d, i) => ({
    posicao: i + 1,
    id: d.id,
    nome: d.nome,
    siglaPartido: d.partido,
    siglaUf: d.uf,
    urlFoto: d.foto,
    valor: d.total,
    tipo: 'moeda',
  }))
  const faltaram = snapshot.deputadosTotal - snapshot.deputadosAnalisados

  return (
    <>
      <Titulo ano={snapshot.ano} parcialAte={corrente ? ate : undefined} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="text-sm text-gray-500 space-y-0.5">
            <p>
              50 maiores totais de despesas CEAP registradas em <strong>{snapshot.ano}</strong> —{' '}
              {snapshot.deputadosAnalisados} deputados analisados
              {snapshot.versao === 2 && ' (todos que exerceram mandato no ano, incluindo suplentes)'},{' '}
              {contarComDespesa(snapshot)} com despesas no ano
            </p>
            <FonteDados
              periodo={corrente ? `01/01/${snapshot.ano} a ${ate}` : `01/01 a 31/12/${snapshot.ano}`}
              observacao="valores reembolsados pela cota parlamentar; não indicam irregularidade"
            />
            <p className="text-xs text-gray-400">
              Atualizado em {formatarDataHoraBR(snapshot.geradoEm)} (horário de Brasília)
              {snapshotDesatualizado(snapshot.geradoEm) && (
                <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">Dados de {ate}</span>
              )}
            </p>
            {!snapshot.completo && faltaram > 0 && (
              <p className="text-amber-700">
                {faltaram} deputado(s) ficaram fora porque a API da Câmara não respondeu durante a geração.
              </p>
            )}
            <p className="text-xs text-gray-400">{NOTA_SINAL_VALOR_LIQUIDO}</p>
          </div>
          <SeletorAnoRanking ano={ano} anos={anos} />
        </div>
        <RankingTable items={items} />
      </div>
    </>
  )
}
