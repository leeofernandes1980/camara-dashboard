'use client'

import { useState, useEffect, useCallback } from 'react'
import { fetchVotacoes } from '@/lib/api'
import type { Votacao } from '@/lib/types'

interface FiltrosVotacoes {
  dataInicio?: string
  dataFim?: string
  idOrgao?: number
  aprovacao?: number
  pagina?: number
}

export function useVotacoes(filtros: FiltrosVotacoes = {}) {
  const [votacoes, setVotacoes] = useState<Votacao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [temProxima, setTemProxima] = useState(false)

  // Chave estável (comparação por valor) usada como dependência no lugar do objeto filtros.
  const filtrosKey = JSON.stringify(filtros)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      // A API responde 400 ao parâmetro `aprovacao`: o filtro de resultado é aplicado
      // aqui, sobre páginas maiores, para a página filtrada não ficar quase vazia.
      const { aprovacao, ...paraApi } = filtros
      const filtrarResultado = aprovacao === 0 || aprovacao === 1
      const data = await fetchVotacoes({ ...paraApi, itens: filtrarResultado ? 100 : 20 })
      setVotacoes(filtrarResultado ? data.dados.filter((v) => v.aprovacao === aprovacao) : data.dados)
      setTemProxima(data.links.some((l) => l.rel === 'next'))
    } catch (err) {
      setErro((err as Error).message)
    } finally {
      setCarregando(false)
    }
  }, [filtrosKey])

  useEffect(() => {
    carregar()
  }, [carregar])

  return { votacoes, carregando, erro, temProxima, recarregar: carregar }
}
