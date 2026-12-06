/**
 * Resumo (SÓ LEITURA) das divergências entre o valor usado pelo painel (`valorDespesa`)
 * e `valorDocumento − valorGlosa`, acima de R$ 1,00, por tipo de despesa e por ano.
 * Não altera nada no painel: só consulta a API de Dados Abertos.
 *
 * Uso: npx tsx scripts/portfolio/divergencias-doc-glosa.ts --saida <dir> --anos 2023,2024,2025 [--concorrencia 6]
 * Grava <dir>/divergencias-<ano>.json por ano concluído.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { TOLERANCIA_CONFERENCIA, valorDespesa } from '../../src/lib/despesas'
import { juntarSemDuplicar, legislaturasDoAno } from '../../src/lib/legislaturas'
import { mapearComConcorrencia } from '../../src/lib/ranking/concorrencia'
import { comRepeticao, ErroHttp, lerRetryAfter } from '../../src/lib/ranking/repeticao'
import type { Despesa } from '../../src/lib/types'

const API = 'https://dadosabertos.camara.leg.br/api/v2'
const { values } = parseArgs({
  options: { saida: { type: 'string' }, anos: { type: 'string' }, concorrencia: { type: 'string', default: '6' } },
})
if (!values.saida || !values.anos) throw new Error('--saida e --anos são obrigatórios')
const anos = values.anos.split(',').map(Number)

async function buscarJson<T>(url: string): Promise<T> {
  return comRepeticao(async () => {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) })
    if (!res.ok) throw new ErroHttp(res.status, lerRetryAfter(res.headers.get('retry-after')))
    return (await res.json()) as T
  })
}

interface Pagina<T> {
  dados: T[]
  links: Array<{ rel: string; href: string }>
}
async function paginas<T>(url: (p: number) => string): Promise<T[]> {
  const itens: T[] = []
  for (let p = 1; p <= 50; p++) {
    const r = await buscarJson<Pagina<T>>(url(p))
    itens.push(...r.dados)
    if (!r.links.some((l) => l.rel === 'next')) break
  }
  return itens
}

interface Exemplo {
  idDeputado: number
  ano: number
  mes: number
  tipoDespesa: string
  codDocumento: number
  numDocumento: string
  valorDocumento: number
  valorGlosa: number
  valorLiquido: number
  valorPainel: number
  docMenosGlosa: number
}

async function main() {
  mkdirSync(values.saida!, { recursive: true })
  for (const ano of anos) {
    const inicio = Date.now()
    const legs = legislaturasDoAno(ano)
    const ids = new Map<number, true>()
    for (const leg of legs) {
      for (const d of await paginas<{ id: number }>((p) => `${API}/deputados?idLegislatura=${leg}&itens=100&pagina=${p}`)) ids.set(d.id, true)
    }
    const porTipo: Record<string, { lancamentos: number; divergentes: number }> = {}
    const exemplos: Exemplo[] = []
    let lancamentos = 0
    let divergentes = 0
    let falhas = 0
    await mapearComConcorrencia([...ids.keys()], Number(values.concorrencia), async (id) => {
      try {
        const listas: Despesa[][] = []
        for (const leg of legs) {
          listas.push(await paginas<Despesa>((p) => `${API}/deputados/${id}/despesas?ano=${ano}&idLegislatura=${leg}&itens=100&pagina=${p}`))
        }
        for (const d of juntarSemDuplicar(listas)) {
          const docMenosGlosa = (d.valorDocumento || 0) - (d.valorGlosa || 0)
          const painel = valorDespesa(d)
          const t = (porTipo[d.tipoDespesa] ??= { lancamentos: 0, divergentes: 0 })
          t.lancamentos++
          lancamentos++
          if (Math.abs(painel - docMenosGlosa) > TOLERANCIA_CONFERENCIA) {
            t.divergentes++
            divergentes++
            exemplos.push({
              idDeputado: id, ano, mes: d.mes, tipoDespesa: d.tipoDespesa, codDocumento: d.codDocumento,
              numDocumento: d.numDocumento, valorDocumento: d.valorDocumento, valorGlosa: d.valorGlosa,
              valorLiquido: d.valorLiquido, valorPainel: painel, docMenosGlosa,
            })
          }
        }
      } catch {
        falhas++
      }
    })
    const saida = { ano, legislaturas: legs, deputados: ids.size, falhas, coletadoEm: new Date().toISOString(), lancamentos, divergentes, porTipo, exemplos }
    writeFileSync(join(values.saida!, `divergencias-${ano}.json`), JSON.stringify(saida))
    console.log(`${ano}: ${ids.size} deputados (${falhas} falhas), ${lancamentos} lançamentos, ${divergentes} divergentes, ${((Date.now() - inicio) / 1000).toFixed(0)}s`)
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
