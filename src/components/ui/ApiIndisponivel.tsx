'use client'

import { useRouter } from 'next/navigation'
import ErrorMessage from './ErrorMessage'
import { MENSAGEM_API_INDISPONIVEL, TITULO_API_INDISPONIVEL } from '@/lib/erros'

/** Aviso de API indisponível para componentes de servidor; "Tentar novamente" recarrega os dados da rota. */
export default function ApiIndisponivel() {
  const router = useRouter()
  return <ErrorMessage titulo={TITULO_API_INDISPONIVEL} mensagem={MENSAGEM_API_INDISPONIVEL} onRetry={() => router.refresh()} />
}
