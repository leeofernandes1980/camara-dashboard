/** Linha de fonte e período exibida sob rankings e estatísticas. */
export default function FonteDados({ periodo, observacao }: { periodo: string; observacao?: string }) {
  return (
    <p className="text-xs text-gray-500 mt-1">
      Fonte:{' '}
      <a
        href="https://dadosabertos.camara.leg.br"
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:text-blue-600"
      >
        API de Dados Abertos da Câmara dos Deputados
      </a>
      {' · '}Período: {periodo}
      {observacao && <> · {observacao}</>}
    </p>
  )
}
