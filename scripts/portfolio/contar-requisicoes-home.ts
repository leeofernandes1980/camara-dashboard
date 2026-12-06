/**
 * Conta as requisições HTTP reais (chamadas ao fetch global) de UMA carga da Home,
 * por endpoint, executando as mesmas funções que a Home usa.
 *
 * Uso: npx tsx scripts/portfolio/contar-requisicoes-home.ts
 */
import { carregarDeputadosDestaque, carregarPartidos, carregarProposicoesRecentes, carregarResultadosPlenario, carregarVotacoesRecentes } from '../../src/lib/home'

const original = globalThis.fetch
const chamadas: string[] = []
globalThis.fetch = ((url: string | URL | Request, init?: RequestInit) => {
  chamadas.push(String(url))
  return original(url, init)
}) as typeof fetch

async function main() {
  // Antes (6 chamadas: deputados, votações, proposições, partidos, total, Plenário): 10 requisições.
  await Promise.allSettled([
    carregarDeputadosDestaque(),
    carregarVotacoesRecentes(), // lista recente + total, numa só requisição
    carregarProposicoesRecentes(),
    carregarPartidos(),
    carregarResultadosPlenario(),
  ])
  const porEndpoint: Record<string, number> = {}
  for (const u of chamadas) {
    const { pathname, searchParams } = new URL(u)
    const chave = `${pathname.replace('/api/v2', '')}${searchParams.get('idOrgao') ? ' (Plenário, pág. ' + searchParams.get('pagina') + ')' : ''}${searchParams.get('itens') === '1' ? ' (lista + total)' : ''}`
    porEndpoint[chave] = (porEndpoint[chave] ?? 0) + 1
  }
  console.log(`Requisições HTTP reais: ${chamadas.length}`)
  console.log(JSON.stringify(porEndpoint, null, 1))
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
