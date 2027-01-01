/**
 * Gera os snapshots do ranking de despesas CEAP (um JSON por ano).
 *
 * Uso: npx tsx scripts/ranking/gerar-snapshot.ts --saida <dir> (--grupo diario|mensal | --anos 2025,2026)
 *      [--concorrencia 6]
 *
 * Para cada ano: se o resultado vier incompleto e já existir <dir>/<ano>.json, o arquivo
 * anterior é mantido e o processo termina com código 1 no final. Sem arquivo anterior, o
 * snapshot incompleto é gravado com `completo: false` (primeiríssima geração).
 *
 * Em janeiro e fevereiro, o ano corrente ainda sem nenhuma despesa não é gravado nem conta
 * como falha (ver `aindaSemDados`).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { comRepeticao, ErroHttp, lerRetryAfter } from '../../src/lib/ranking/repeticao'
import {
  aindaSemDados,
  anosDoGrupo,
  decidirPublicacao,
  gerarRankingAno,
  RankingIncompletoError,
  RankingInvalidoError,
  validarSnapshot,
} from '../../src/lib/ranking/snapshot'

const TIMEOUT_MS = 15_000

const { values } = parseArgs({
  options: {
    saida: { type: 'string' },
    grupo: { type: 'string' },
    anos: { type: 'string' },
    concorrencia: { type: 'string', default: '6' },
  },
})

const noBrasil = (opcoes: Intl.DateTimeFormatOptions) =>
  Number(new Intl.DateTimeFormat('en', { timeZone: 'America/Sao_Paulo', ...opcoes }).format(new Date()))
const anoAtual = noBrasil({ year: 'numeric' })
const mesAtual = noBrasil({ month: 'numeric' })
if (!values.saida) throw new Error('--saida é obrigatório')
const anos = values.anos
  ? values.anos.split(',').map(Number)
  : values.grupo === 'diario' || values.grupo === 'mensal'
    ? anosDoGrupo(values.grupo, anoAtual)
    : []
if (anos.length === 0 || anos.some((a) => !Number.isInteger(a))) throw new Error('informe --grupo diario|mensal ou --anos')

const estat = { requisicoes: 0, repeticoes: 0, http429: 0, divergenciasDocGlosa: 0, deputadosComDivergencia: 0 }

async function buscarJson<T>(url: string): Promise<T> {
  return comRepeticao(
    async () => {
      estat.requisicoes++
      const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (!res.ok) {
        if (res.status === 429) estat.http429++
        throw new ErroHttp(res.status, lerRetryAfter(res.headers.get('retry-after')))
      }
      return (await res.json()) as T
    },
    { aoRepetir: () => estat.repeticoes++ }
  )
}

async function main() {
  const saida = values.saida!
  mkdirSync(saida, { recursive: true })
  const falhas: string[] = []
  for (const ano of anos) {
    const inicio = Date.now()
    const arquivo = join(saida, `${ano}.json`)
    const existeAnterior = existsSync(arquivo)
    let ultimo = 0
    const snapshot = await gerarRankingAno(ano, {
      buscarJson,
      concorrencia: Number(values.concorrencia),
      aoConferir: (_id, n) => {
        if (n > 0) {
          estat.divergenciasDocGlosa += n
          estat.deputadosComDivergencia++
        }
      },
      aoProgredir: (feitos, total) => {
        if (feitos - ultimo >= 100 || feitos === total) {
          ultimo = feitos
          console.log(`  ${ano}: ${feitos}/${total}`)
        }
      },
    })
    const segundos = ((Date.now() - inicio) / 1000).toFixed(1)
    const resumo =
      `${ano} (legislaturas ${snapshot.legislaturas?.join(' e ')}): ${snapshot.deputadosAnalisados}/${snapshot.deputadosTotal} ` +
      `deputados analisados, ${snapshot.deputadosComDespesa} com despesa, em ${segundos}s`
    if (aindaSemDados(snapshot, { anoAtual, mesAtual, existeAnterior })) {
      // `::warning::` vira anotação no run do GitHub Actions, sem marcá-lo como falho
      console.log(`::warning::SEM DADOS AINDA ${resumo}; ano não publicado`)
      continue
    }
    try {
      validarSnapshot(snapshot, anoAtual)
      const publicar = decidirPublicacao(snapshot, existeAnterior)
      const json = JSON.stringify(publicar) + '\n'
      writeFileSync(arquivo, json)
      console.log(
        `${publicar.completo ? 'OK' : 'INCOMPLETO (primeira geração)'} ${resumo}, ${Buffer.byteLength(json)} bytes → ${arquivo}`
      )
    } catch (err) {
      if (err instanceof RankingIncompletoError) {
        console.error(`FALHOU ${resumo}; faltaram ${err.faltantes.join(', ')}; snapshot anterior mantido`)
      } else if (err instanceof RankingInvalidoError) {
        console.error(`FALHOU ${resumo}; ${err.message}; snapshot anterior mantido`)
      } else {
        throw err
      }
      falhas.push(String(ano))
    }
  }
  console.log(`Requisições: ${estat.requisicoes}, repetições: ${estat.repeticoes}, respostas 429: ${estat.http429}`)
  console.log(
    `Conferência documento − glosa (> R$ 1,00): ${estat.divergenciasDocGlosa} lançamento(s) em ${estat.deputadosComDivergencia} deputado(s)`
  )
  if (falhas.length > 0) {
    console.error(`Anos com ranking incompleto: ${falhas.join(', ')}`)
    process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
