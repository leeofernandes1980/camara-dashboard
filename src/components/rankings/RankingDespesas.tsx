import RankingTable, { type RankingItem } from './RankingTable'
import SeletorAnoRanking from './SeletorAnoRanking'
import { NOTA_SINAL_VALOR_LIQUIDO } from '@/lib/despesas'
import { buscarSnapshot, formatarDataBR, formatarDataHoraBR, snapshotDesatualizado } from '@/lib/ranking/leitura'
import { anoAtual } from '@/lib/utils'

export const ANO_INICIAL_RANKING = 2019

export function anosDoRanking(): number[] {
  return Array.from({ length: anoAtual() - ANO_INICIAL_RANKING + 1 }, (_, i) => anoAtual() - i)
}

/** Ranking anual de despesas CEAP lido de um snapshot gerado diariamente (GitHub Actions). */
export default async function RankingDespesas({ ano }: { ano: number }) {
  const snapshot = await buscarSnapshot(ano)
  const anos = anosDoRanking()

  if (!snapshot) {
    return (
      <div className="flex flex-col items-center gap-4 py-10">
        <p className="text-sm text-gray-600">Ranking temporariamente indisponível.</p>
        <SeletorAnoRanking ano={ano} anos={anos} />
      </div>
    )
  }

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="text-sm text-gray-500 space-y-0.5">
          <p>
            Top 50 maiores gastos CEAP em <strong>{snapshot.ano}</strong> — {snapshot.deputadosAnalisados} deputados
            analisados
          </p>
          <p className="text-xs text-gray-400">
            Atualizado em {formatarDataHoraBR(snapshot.geradoEm)}
            {snapshotDesatualizado(snapshot.geradoEm) && (
              <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
                Dados de {formatarDataBR(snapshot.geradoEm)}
              </span>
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
  )
}
