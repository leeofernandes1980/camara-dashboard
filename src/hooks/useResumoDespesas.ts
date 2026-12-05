'use client'

import { useEffect, useState } from 'react'
import { getCeapResumo } from '@/app/actions'
import type { ResumoDespesas } from '@/lib/despesas'

type Estado = { chave: string; resumo: ResumoDespesas | null; erro: boolean }

/**
 * Resumo anual das despesas (todas as páginas) de um deputado.
 * O resultado fica guardado junto da chave (deputado, ano, tentativa): ao trocar
 * a chave, o valor anterior deixa de valer sem precisar zerar o estado no efeito.
 */
export function useResumoDespesas(deputadoId: number | null, ano: number, tentativa = 0) {
  const chave = `${deputadoId}-${ano}-${tentativa}`
  const [estado, setEstado] = useState<Estado>({ chave: '', resumo: null, erro: false })

  useEffect(() => {
    if (deputadoId === null) return
    let ativo = true
    getCeapResumo(deputadoId, ano)
      .then((resumo) => { if (ativo) setEstado({ chave, resumo, erro: false }) })
      .catch(() => { if (ativo) setEstado({ chave, resumo: null, erro: true }) })
    return () => { ativo = false }
  }, [deputadoId, ano, chave])

  const atual = estado.chave === chave
  return { resumo: atual ? estado.resumo : null, erro: atual && estado.erro }
}
