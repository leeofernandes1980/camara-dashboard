/**
 * Mede quantas das N primeiras cargas de uma página mostram "indisponível".
 * Cada carga usa um navegador novo (sem cache do cliente) e espera `--pausa` ms entre cargas,
 * para não medir só uma função já aquecida.
 *
 * Uso: npx tsx scripts/portfolio/cargas.ts [--base https://camara-dashboard.vercel.app] [--n 30] [--pausa 4000] [--paginas home,despesas]
 */
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'

const { values } = parseArgs({
  options: { base: { type: 'string', default: 'https://camara-dashboard.vercel.app' }, n: { type: 'string', default: '30' }, pausa: { type: 'string', default: '4000' }, paginas: { type: 'string', default: 'home,despesas' } },
})
const base = values.base!.replace(/\/$/, '')
const CAMINHOS: Record<string, { caminho: string; espera: RegExp }> = {
  home: { caminho: '/', espera: /Votações Recentes|indispon[ií]vel/i },
  despesas: { caminho: '/rankings?ano=2025', espera: /Maiores despesas CEAP|indispon[ií]vel/i },
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  for (const nome of values.paginas!.split(',')) {
    const { caminho, espera } = CAMINHOS[nome]
    let indisponivel = 0
    let outras = 0
    const t0 = Date.now()
    for (let i = 1; i <= Number(values.n); i++) {
      const ctx = await browser.newContext()
      const page = await ctx.newPage()
      try {
        const sep = caminho.includes('?') ? '&' : '?'
        const resp = await page.goto(`${base}${caminho}${sep}carga=${Date.now()}-${i}`, { waitUntil: 'networkidle', timeout: 90_000 })
        await page.getByText(espera).first().waitFor({ timeout: 60_000 })
        const texto = await page.locator('body').innerText()
        if (/indispon[ií]vel/i.test(texto)) indisponivel++
        console.log(`${nome} #${i}: HTTP ${resp?.status()} ${/indispon[ií]vel/i.test(texto) ? 'INDISPONÍVEL' : 'ok'}`)
      } catch (e) {
        outras++
        console.log(`${nome} #${i}: falha da medição (${(e as Error).message.split('\n')[0]})`)
      }
      await ctx.close()
      await new Promise((r) => setTimeout(r, Number(values.pausa)))
    }
    console.log(`== ${nome}: ${indisponivel} "indisponível" e ${outras} falhas de medição em ${values.n} cargas (${((Date.now() - t0) / 60000).toFixed(1)} min)`)
  }
  await browser.close()
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
