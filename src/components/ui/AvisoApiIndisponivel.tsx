import { CloudOff } from 'lucide-react'

/** Aviso para quando parte dos dados da página não pôde ser carregada da API da Câmara. */
export default function AvisoApiIndisponivel({ parcial = true }: { parcial?: boolean }) {
  return (
    <div role="status" className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
      <CloudOff className="w-5 h-5 flex-shrink-0 mt-0.5" />
      <p>
        <strong>API da Câmara indisponível.</strong>{' '}
        {parcial
          ? 'Parte dos dados não pôde ser carregada; os campos afetados aparecem como "—". Tente novamente em alguns minutos.'
          : 'Os dados oficiais não puderam ser carregados. Tente novamente em alguns minutos.'}
      </p>
    </div>
  )
}
