/** Rodapé fixo (todas as páginas, inclusive no celular): fonte dos dados e aviso de não vínculo. */
export default function Rodape() {
  return (
    <footer className="border-t border-gray-200 bg-white px-4 py-2 lg:px-6 text-[11px] leading-snug text-gray-500">
      Fonte:{' '}
      <a
        href="https://dadosabertos.camara.leg.br"
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:text-blue-600"
      >
        API de Dados Abertos da Câmara dos Deputados
      </a>
      . Painel independente, sem vínculo com a Câmara dos Deputados; não expressa opinião sobre parlamentares ou
      partidos.
    </footer>
  )
}
