/**
 * Repete as 6 chamadas da Home (as mesmas funções de src/lib/api.ts, em paralelo, sem cache)
 * e conta falhas por chamada e por classe de erro (rede, timeout, http + status).
 *
 * Uso: npx tsx scripts/portfolio/home-chamadas.ts [--n 30] [--pausa 3000]
 */
import { parseArgs } from 'node:util'
import { ApiCamaraError } from '../../src/lib/erros'
import { fetchDeputados, fetchPartidos, fetchProposicoes, fetchTodasVotacoes, fetchTotalVotacoes, fetchVotacoes } from '../../src/lib/api'
import { ID_PLENARIO } from '../../src/lib/votacoes'
import { anoAtual, data30DiasAtrasISO, dataHojeISO } from '../../src/lib/utils'

const { values } = parseArgs({ options: { n: { type: 'string', default: '30' }, pausa: { type: 'string', default: '3000' } } })
const periodo = { dataInicio: data30DiasAtrasISO(), dataFim: dataHojeISO() }
const CHAMADAS: Record<string, () => Promise<unknown>> = {
  deputados: () => fetchDeputados({ itens: 8 }),
  votacoes: () => fetchVotacoes({ ...periodo, itens: 6, ordem: 'DESC', ordenarPor: 'dataHoraRegistro' }),
  proposicoes: () => fetchProposicoes({ ano: anoAtual(), itens: 6, ordem: 'DESC', ordenarPor: 'ano' }),
  partidos: () => fetchPartidos({ itens: 100 }),
  totalVotacoes: () => fetchTotalVotacoes(periodo),
  votacoesPlenario: () => fetchTodasVotacoes({ ...periodo, idOrgao: ID_PLENARIO }),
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
