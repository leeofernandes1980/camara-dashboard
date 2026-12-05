'use client'

import { useState, useEffect } from 'react'
import { getDespesasPagina } from '@/app/actions'
import { MENSAGEM_API_INDISPONIVEL, TITULO_API_INDISPONIVEL } from '@/lib/erros'
import { formatarMoeda, anoAtual } from '@/lib/utils'
import GastosChart from '@/components/cota/GastosChart'
import GastosTable from '@/components/cota/GastosTable'
import Pagination from '@/components/ui/Pagination'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import ErrorMessage from '@/components/ui/ErrorMessage'
import { useResumoDespesas } from '@/hooks/useResumoDespesas'
import type { Despesa } from '@/lib/types'

interface DespesasTabProps {
  deputadoId: number
  ano: number
  onAnoChange: (ano: number) => void
  pagina: number
  onPaginaChange: (pagina: number) => void
}

export default function DespesasTab({ deputadoId, ano, onAnoChange, pagina, onPaginaChange }: DespesasTabProps) {
  const [despesas, setDespesas] = useState<Despesa[]>([])
  const [temProxima, setTemProxima] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  // Totais, categorias e fornecedores: ano inteiro (todas as páginas), não só a página exibida
  const { resumo, erro: erroResumo } = useResumoDespesas(deputadoId, ano, tentativa)

  useEffect(() => {
    setCarregando(true)
    setErro(null)
    getDespesasPagina(deputadoId, ano, pagina)
      .then((r) => {
        setDespesas(r.dados)
        setTemProxima(r.temProxima)
      })
      // Erro de Server Action chega ao navegador com a mensagem trocada: usa a amigável
      .catch(() => setErro(MENSAGEM_API_INDISPONIVEL))
      .finally(() => setCarregando(false))
  }, [deputadoId, ano, pagina, tentativa])

  if (carregando) return <LoadingSpinner />
  if (erro) return <ErrorMessage titulo={TITULO_API_INDISPONIVEL} mensagem={erro} onRetry={() => setTentativa((t) => t + 1)} />

  const gastosCategoria = resumo?.porCategoria ?? []
  const topFornecedores = resumo?.porFornecedor ?? []
  const anos = Array.from({ length: anoAtual() - 2018 }, (_, i) => anoAtual() - i)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500">Total de despesas em {ano}</p>
          <p className="text-2xl font-bold text-blue-700">
            {resumo ? formatarMoeda(resumo.total) : erroResumo ? '—' : 'Calculando...'}
          </p>
          {resumo && <p className="text-xs text-gray-400">{resumo.quantidade} lançamentos no ano</p>}
        </div>
        <select
          value={ano}
          onChange={(e) => { onAnoChange(Number(e.target.value)); onPaginaChange(1) }}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        >
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      {gastosCategoria.length > 0 && (
        <>
          <h3 className="text-sm font-medium text-gray-600">Por categoria</h3>
          <GastosChart dados={gastosCategoria} />
        </>
      )}
      {topFornecedores.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-600 mb-2">Top 5 fornecedores</h3>
          <div className="space-y-1.5 mb-3">
            {topFornecedores.map(({ fornecedor: nome, total: valor }) => (
              <div key={nome} className="flex items-center gap-2">
                <span className="text-xs text-gray-700 flex-1 truncate" title={nome}>{nome}</span>
                <span className="text-xs font-medium text-blue-700 whitespace-nowrap">{formatarMoeda(valor)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <GastosTable despesas={despesas} />
      <Pagination
        paginaAtual={pagina}
        temProxima={temProxima}
        onAnterior={() => onPaginaChange(Math.max(1, pagina - 1))}
        onProxima={() => onPaginaChange(pagina + 1)}
      />
    </div>
  )
}
