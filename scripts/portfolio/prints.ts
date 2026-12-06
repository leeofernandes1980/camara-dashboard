/**
 * Tira os prints da produção (desktop 1440×900 e celular 390×844) esperando os dados
 * carregarem, e confere cada página antes de gravar.
 *
 * Uso: npx tsx scripts/portfolio/prints.ts --saida <dir> [--base https://camara-dashboard.vercel.app]
 * Requer o Google Chrome instalado (usa `channel: 'chrome'`).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, type Page } from 'playwright-core'

const { values } = parseArgs({
  options: { saida: { type: 'string' }, paginas: { type: 'string' }, base: { type: 'string', default: 'https://camara-dashboard.vercel.app' } },
})
if (!values.saida) throw new Error('--saida é obrigatório')
const base = values.base!.replace(/\/$/, '')

interface Pagina {
  nome: string
  caminho: string
  /** Texto que precisa aparecer quando os dados já carregaram. */
  espera: RegExp
  /** Confere o conteúdo; devolve o motivo da falha ou null. */
  conferir?: (texto: string) => string | null
  /** Rola até o cartão com este título antes do print (por tela). */
  /** Título do cartão (RegExp) ou seletor CSS (string) até onde rolar antes do print, por tela. */
  rolar?: { desktop?: RegExp | string; celular?: RegExp | string }
  /** Seletor dos elementos que o imagens.ts deve desfocar; os retângulos vão para <nome>-<tela>.blur.json. */
  borrar?: string
  /** Seletor de elementos que precisam estar inteiros dentro da largura da tela (ex.: coluna Total no celular). */
  visivel?: string
}

// Só os totais: um lançamento isolado pode ser crédito legítimo (ex.: estorno de passagem).
const semNegativo = (t: string) =>
  /(Total|Gasto)[^\n]{0,40}\n?[^\n]{0,20}[-−]\s?R\$\s?\d/i.test(t) ? 'há total negativo' : null

export const PAGINAS: Pagina[] = [
  { nome: 'home', caminho: '/', espera: /Deputados/i },
  {
    nome: 'votacao',
    caminho: '/votacoes/2562481-46',
    espera: /Alinhamento à orientação/i,
    rolar: { celular: /Alinhamento à orientação/i },
    conferir: (t) => {
      const m = t.match(/(\d+)\s*Sim\s*(\d+)\s*Não\s*(\d+)\s*Outros/)
      if (!m) return 'placar não encontrado'
      return m.slice(1).every((n) => Number(n) === 0) ? 'placar 0/0/0' : null
    },
  },
  {
    nome: 'proposicao',
    caminho: '/proposicoes/2487262',
    espera: /Histórico de Tramitação/i,
    rolar: { desktop: /Situação Atual/i, celular: /Histórico de Tramitação/i },
  },
  {
    nome: 'despesas',
    caminho: '/rankings?ano=2025',
    espera: /R\$\s?\d/,
    rolar: { celular: '[role="region"] table' },
    // Só foto e nome; Partido · UF (linha sob o nome no celular) e valores ficam à mostra.
    borrar: 'tbody td:nth-child(2) a > div:first-child, tbody td:nth-child(2) a span.font-medium',
    visivel: 'tbody td:last-child',
    conferir: semNegativo,
  },
  { nome: 'perfil', caminho: '/deputados/204379', espera: /R\$\s?\d/, conferir: semNegativo },
]

const TELAS = [
  { nome: 'desktop', viewport: { width: 1440, height: 900 }, mobile: false },
  { nome: 'celular', viewport: { width: 390, height: 844 }, mobile: true },
]

async function verificar(page: Page, p: Pagina): Promise<string[]> {
  const texto = await page.locator('body').innerText()
  const erros: string[] = []
  if (/Carregando/i.test(texto)) erros.push('há "Carregando..."')
  if (/indispon[ií]vel/i.test(texto)) erros.push('há aviso de indisponível')
  if (!/Fonte/i.test(texto)) erros.push('rodapé de fonte ausente')
  const extra = p.conferir?.(texto)
  if (extra) erros.push(extra)
  return erros
}

async function main() {
  mkdirSync(values.saida!, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome' })
  let falhou = false
  for (const tela of TELAS) {
    const ctx = await browser.newContext({ viewport: tela.viewport, deviceScaleFactor: 2, isMobile: tela.mobile, locale: 'pt-BR' })
    for (const p of PAGINAS.filter((x) => !values.paginas || values.paginas.split(',').includes(x.nome))) {
      // Falhas transitórias da API da Câmara: tenta até 3 vezes antes de dar a página por ruim.
      const page = await ctx.newPage()
      let erros: string[] = []
      for (let tentativa = 1; tentativa <= 3; tentativa++) {
        await page.goto(base + p.caminho, { waitUntil: 'networkidle', timeout: 90_000 })
        await page.getByText(p.espera).first().waitFor({ timeout: 90_000 })
        await page.waitForFunction(() => !/Carregando/i.test(document.body.innerText), null, { timeout: 90_000 }).catch(() => {})
        await page.waitForTimeout(1500)
        erros = await verificar(page, p)
        if (erros.length === 0) break
        console.log(`  tentativa ${tentativa} de ${p.nome}-${tela.nome}: ${erros.join('; ')}`)
      }
      const alvo = p.rolar?.[tela.nome as 'desktop' | 'celular']
      if (alvo) {
        const el = typeof alvo === 'string' ? page.locator(alvo).first() : page.getByRole('heading', { name: alvo }).first()
        await el.evaluate((e, bloco) => (bloco ? (e.closest('div.bg-white') ?? e) : e).scrollIntoView({ block: 'start' }), typeof alvo !== 'string')
        await page.waitForTimeout(500)
      }
      if (p.visivel) {
        const vw = tela.viewport.width
        const caixas = await page.locator(p.visivel).evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ l: b.left, r: b.right, t: b.top, b: b.bottom })))
        const naTela = caixas.filter((c) => c.b > 0 && c.t < tela.viewport.height)
        const cortadas = naTela.filter((c) => c.l < 0 || c.r > vw + 0.5)
        if (naTela.length < 3) erros.push(`só ${naTela.length} linha(s) de ${p.visivel} na tela`)
        if (cortadas.length > 0) erros.push(`${cortadas.length} célula(s) de ${p.visivel} cortada(s) na largura`)
      }
      if (p.borrar) {
        // Recorta o que fica atrás do rodapé fixo, já presente no print.
        const retangulos = await page.locator(p.borrar).evaluateAll((els) => {
          const limite = document.querySelector('footer')?.getBoundingClientRect().top ?? window.innerHeight
          return els
            .map((el) => el.getBoundingClientRect())
            .map((b) => ({ x: b.x, y: b.y, w: b.width, h: Math.min(b.bottom, limite) - b.y }))
            .filter((b) => b.h > 0)
        })
        writeFileSync(join(values.saida!, `${p.nome}-${tela.nome}.blur.json`), JSON.stringify(retangulos))
      }
      const arquivo = join(values.saida!, `${p.nome}-${tela.nome}.png`)
      await page.screenshot({ path: arquivo })
      console.log(`${erros.length ? 'FALHA' : 'ok   '} ${p.nome}-${tela.nome}${erros.length ? ': ' + erros.join('; ') : ''}`)
      if (erros.length) falhou = true
      await page.close()
    }
    await ctx.close()
  }
  await browser.close()
  if (falhou) process.exitCode = 1
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
