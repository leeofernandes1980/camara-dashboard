'use client'

import { useState, useEffect, useRef } from 'react'
import CotatFiltros from '@/components/cota/CotatFiltros'
import GastosChart from '@/components/cota/GastosChart'
import GastosTable from '@/components/cota/GastosTable'
import Pagination from '@/components/ui/Pagination'
import LoadingSpinner from '@/components/ui/LoadingSpinner'
import ErrorMessage from '@/components/ui/ErrorMessage'
import { fetchDeputados } from '@/lib/api'
import { getDespesasPagina } from '@/app/actions'
import { MENSAGEM_API_INDISPONIVEL } from '@/lib/erros'
import { formatarMoeda, anoAtual } from '@/lib/utils'
import { usePaginacao } from '@/hooks/usePaginacao'
import { useDebounce } from '@/hooks/useDebounce'
import { useResumoDespesas } from '@/hooks/useResumoDespesas'
import type { Deputado, Despesa } from '@/lib/types'

export default function CotaPage() {
  const [busca, setBusca] = useState('')
  const [deputadoSelecionado, setDeputadoSelecionado] = useState<Deputado | null>(null)
  const [sugestoes, setSugestoes] = useState<Deputado[]>([])
  const [ano, setAno] = useState(anoAtual())
  const [despesas, setDespesas] = useState<Despesa[]>([])
  const [carregandoDespesas, setCarregandoDespesas] = useState(false)
  const [erroDespesas, setErroDespesas] = useState<string | null>(null)
  const [temProxima, setTemProxima] = useState(false)
  const buscaDebounced = useDebounce(busca, 400)
  const { pagina, proximaPagina, paginaAnterior, resetar } = usePaginacao()
  const buscandoRef = useRef(false)
  // Total e categorias do ano inteiro (todas as páginas), não só da página exibida
  const { resumo, erro: erroResumo } = useResumoDespesas(deputadoSelecionado?.id ?? null, ano)

  useEffect(() => {
    if (!buscaDebounced || deputadoSelecionado) {
      setSugestoes([])
      return
    }
    if (buscandoRef.current) return
    buscandoRef.current = true
    fetchDeputados({ nome: buscaDebounced, itens: 8 })
      .then((r) => setSugestoes(r.dados))
      .catch(() => setSugestoes([]))
      .finally(() => { buscandoRef.current = false })
  }, [buscaDebounced, deputadoSelecionado])

  useEffect(() => {
    if (!deputadoSelecionado) {
      setDespesas([])
      return
    }
    setCarregandoDespesas(true)
    setErroDespesas(null)
    getDespesasPagina(deputadoSelecionado.id, ano, pagina)
      .then((r) => {
        setDespesas(r.dados)
        setTemProxima(r.temProxima)
      })
      // Erro de Server Action chega ao navegador com a mensagem trocada: usa a amigável
      .catch(() => setErroDespesas(MENSAGEM_API_INDISPONIVEL))
      .finally(() => setCarregandoDespesas(false))
  }, [deputadoSelecionado, ano, pagina])

  function handleSelecionarDeputado(d: Deputado) {
    setDeputadoSelecionado(d)
    setBusca(d.nome)
    setSugestoes([])
    resetar()
  }

  function handleBusca(v: string) {
    setBusca(v)
    if (deputadoSelecionado) setDeputadoSelecionado(null)
  }

  function handleAno(v: number) {
    setAno(v)
    resetar()
  }

  const gastosCategoria = resumo?.porCategoria ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Cota Parlamentar (CEAP)</h1>
        <p className="text-gray-500 mt-1">
          Cota para o Exercício da Atividade Parlamentar — despesas reembolsadas
        </p>
      </div>

      <CotatFiltros
        busca={busca}
        ano={ano}
        sugestoes={sugestoes}
        onBusca={handleBusca}
        onAno={handleAno}
        onSelecionarDeputado={handleSelecionarDeputado}
      />

      {!deputadoSelecionado && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg">Selecione um deputado para visualizar as despesas</p>
          <p className="text-sm mt-2">Digite o nome no campo acima e clique no resultado</p>
        </div>
      )}

      {deputadoSelecionado && (
        <div className="space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center justify-between">
            <div>
              <p className="font-semibold text-blue-800">{deputadoSelecionado.nome}</p>
              <p className="text-sm text-blue-600">
                {deputadoSelecionado.siglaPartido} — {deputadoSelecionado.siglaUf} — Ano: {ano}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-blue-600">Total no ano{resumo ? ` (${resumo.quantidade} lançamentos)` : ''}</p>
              <p className="text-2xl font-bold text-blue-800">
                {resumo ? formatarMoeda(resumo.total) : erroResumo ? '—' : 'Calculando...'}
              </p>
            </div>
          </div>

          {carregandoDespesas && <LoadingSpinner />}

          {erroDespesas && !carregandoDespesas && (
            <ErrorMessage mensagem={erroDespesas} />
          )}

          {!carregandoDespesas && !erroDespesas && despesas.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              Nenhuma despesa encontrada para o período selecionado.
            </div>
          )}

          {!carregandoDespesas && !erroDespesas && despesas.length > 0 && (
            <>
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-800 mb-4">Gastos por Categoria no ano</h2>
                <GastosChart dados={gastosCategoria} />
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-800 mb-4">Registros de Despesas</h2>
                <GastosTable despesas={despesas} />
                <Pagination
                  paginaAtual={pagina}
                  temProxima={temProxima}
                  onAnterior={paginaAnterior}
                  onProxima={proximaPagina}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
