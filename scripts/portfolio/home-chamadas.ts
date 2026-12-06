/**
 * Repete as chamadas da Home (os mesmos loaders de src/lib/home.ts, em paralelo; fora do Next não há cache de dados)
 * e conta falhas por chamada e por classe de erro (rede, timeout, http + status).
 *
 * Uso: npx tsx scripts/portfolio/home-chamadas.ts [--n 30] [--pausa 3000]
 */
import { parseArgs } from 'node:util'
import { ApiCamaraError } from '../../src/lib/erros'
import { carregarDeputadosDestaque, carregarPartidos, carregarProposicoesRecentes, carregarResultadosPlenario, carregarVotacoesRecentes } from '../../src/lib/home'

const { values } = parseArgs({ options: { n: { type: 'string', default: '30' }, pausa: { type: 'string', default: '3000' } } })
const CHAMADAS: Record<string, () => Promise<unknown>> = {
  deputados: carregarDeputadosDestaque,
  votacoesRecentesETotal: carregarVotacoesRecentes,
  proposicoes: carregarProposicoesRecentes,
  partidos: carregarPartidos,
  votacoesPlenario: carregarResultadosPlenario,
}

async function main() {
  const falhas: Record<string, Record<string, number>> = {}
  let rodadasComFalha = 0
  for (let i = 1; i <= Number(values.n); i++) {
    const nomes = Object.keys(CHAMADAS)
    const t0 = Date.now()
    const res = await Promise.allSettled(nomes.map((n) => CHAMADAS[n]()))
    let falhou = false
    res.forEach((r, k) => {
      if (r.status === 'rejected') {
        falhou = true
        const e = r.reason as unknown
        // a causa original (ApiCamaraError) está no `cause` quando há contexto extra
        const base = e instanceof ApiCamaraError ? e : ((e as { cause?: unknown })?.cause as ApiCamaraError | undefined)
        const classe = base instanceof ApiCamaraError ? `${base.tipo}${base.status ? ' ' + base.status : ''}` : 'outra'
        ;(falhas[nomes[k]] ??= {})[classe] = (falhas[nomes[k]][classe] ?? 0) + 1
      }
    })
    if (falhou) rodadasComFalha++
    console.log(`rodada ${i}: ${falhou ? 'COM FALHA' : 'ok'} (${Date.now() - t0} ms)`)
    await new Promise((r) => setTimeout(r, Number(values.pausa)))
  }
  console.log(`== ${rodadasComFalha} de ${values.n} rodadas com alguma falha`)
  console.log(JSON.stringify(falhas, null, 1))
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
