import Link from 'next/link'
import AvatarImage from '@/components/ui/AvatarImage'
import Badge from '@/components/ui/Badge'
import { formatarMoeda } from '@/lib/utils'

export interface RankingItem {
  posicao: number
  id: number
  nome: string
  siglaPartido: string
  siglaUf: string
  urlFoto: string
  valor: number
  tipo: 'moeda' | 'numero'
}

interface RankingTableProps {
  items: RankingItem[]
  titulo?: string
}

export default function RankingTable({ items, titulo }: RankingTableProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200">
      {titulo && (
        <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-700">{titulo}</h3>
        </div>
      )}
      {/* Rolagem horizontal em telas estreitas; focável para quem usa o teclado. */}
      <div
        className="overflow-x-auto"
        role="region"
        aria-label={titulo ?? 'Ranking'}
        tabIndex={0}
      >
        <table className="w-full text-[13px] sm:text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-center px-1 sm:px-3 py-3 text-xs font-semibold text-gray-600 uppercase w-8 sm:w-12">#</th>
              <th className="text-left px-1.5 sm:px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Deputado</th>
              <th className="hidden sm:table-cell text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Partido</th>
              <th className="hidden sm:table-cell text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">UF</th>
              <th className="text-right px-1.5 sm:px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((item) => (
              <tr key={item.id} className="even:bg-gray-50 hover:bg-blue-50/40">
                <td className="px-1 sm:px-3 py-3 text-center">
                  {/* Posição numérica simples: sem medalhas, para não tratar valores como premiação */}
                  <span className="text-gray-500 font-medium">{item.posicao}</span>
                </td>
                <td className="px-1.5 sm:px-4 py-3">
                  <Link href={`/deputados/${item.id}`} className="flex items-center gap-1.5 sm:gap-2 hover:text-blue-600">
                    <div className="relative w-8 h-8 rounded-full overflow-hidden bg-gray-100 flex-shrink-0">
                      <AvatarImage src={item.urlFoto} alt={item.nome} size={32} />
                    </div>
                    <div className="min-w-0">
                      <span className="block font-medium text-gray-800 sm:truncate sm:max-w-[200px]">{item.nome}</span>
                      {/* Abaixo de 640 px as colunas Partido e UF somem; os dois aparecem aqui */}
                      <span className="block text-xs text-gray-500 sm:hidden">
                        {item.siglaPartido} · {item.siglaUf}
                      </span>
                    </div>
                  </Link>
                </td>
                <td className="hidden sm:table-cell px-4 py-3"><Badge texto={item.siglaPartido} cor="blue" /></td>
                <td className="hidden sm:table-cell px-4 py-3"><Badge texto={item.siglaUf} cor="gray" /></td>
                <td className="px-1.5 sm:px-4 py-3 text-right font-semibold text-gray-800 whitespace-nowrap">
                  {item.tipo === 'moeda' ? formatarMoeda(item.valor) : item.valor.toLocaleString('pt-BR')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
