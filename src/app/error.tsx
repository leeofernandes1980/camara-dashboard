'use client'

import { useEffect } from 'react'
import ErrorMessage from '@/components/ui/ErrorMessage'

// Texto fixo: a mensagem original pode trazer detalhes técnicos (URL da API) e, em
// produção, o Next.js a substitui por um texto genérico em inglês.
const MENSAGEM =
  'Não foi possível carregar esta página. A API da Câmara pode estar indisponível ou lenta no momento — tente novamente em alguns minutos.'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error(error)
    }
  }, [error])

  return <ErrorMessage mensagem={MENSAGEM} onRetry={reset} />
}
