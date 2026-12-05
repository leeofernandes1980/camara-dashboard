/**
 * Aplica `fn` a cada item com no máximo `limite` execuções simultâneas.
 * Mantém a ordem dos resultados igual à dos itens. Uma rejeição interrompe tudo
 * (quem chama decide se `fn` captura os próprios erros).
 */
export async function mapearComConcorrencia<T, R>(
  itens: readonly T[],
  limite: number,
  fn: (item: T, indice: number) => Promise<R>
): Promise<R[]> {
  if (!Number.isInteger(limite) || limite < 1) throw new RangeError('limite deve ser um inteiro >= 1')
  const resultados = new Array<R>(itens.length)
  let proximo = 0
  async function trabalhador() {
    while (proximo < itens.length) {
      const i = proximo++
      resultados[i] = await fn(itens[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador))
  return resultados
}
