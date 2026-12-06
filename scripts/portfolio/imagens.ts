/**
 * Monta as imagens 1920×1080 (16:9) de docs/portfolio/ a partir dos prints de prints.ts.
 *
 * Uso: npx tsx scripts/portfolio/imagens.ts --prints <dir> --saida docs/portfolio [--so despesas.png,capa.png]
 */
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'

const { values } = parseArgs({ options: { prints: { type: 'string' }, saida: { type: 'string' }, so: { type: 'string' } } })
if (!values.prints || !values.saida) throw new Error('--prints e --saida são obrigatórios')

const uri = (nome: string) => `data:image/png;base64,${readFileSync(join(values.prints!, nome)).toString('base64')}`

interface Imagem {
  arquivo: string
  titulo: string
  subtitulo: string
  print: string
  celular: string
  /** Desfoca nomes e fotos (retângulos gravados por prints.ts em <print>-<tela>.blur.json). */
  borrar?: boolean
}

const IMAGENS: Imagem[] = [
  { arquivo: 'capa.png', titulo: 'Câmara Dashboard', subtitulo: 'Dados abertos da Câmara dos Deputados em tempo real', print: 'home', celular: 'home' },
  { arquivo: 'votacoes.png', titulo: 'Votações', subtitulo: 'Placar, orientações das bancadas e alinhamento por partido', print: 'votacao', celular: 'votacao' },
  { arquivo: 'proposicoes.png', titulo: 'Proposições', subtitulo: 'Situação, autores e histórico de tramitação (PL 2338/2023)', print: 'proposicao', celular: 'proposicao' },
  { arquivo: 'despesas.png', titulo: 'Despesas CEAP', subtitulo: 'Ranking anual por snapshot diário, com a regra de cálculo validada no arquivo oficial', print: 'despesas', celular: 'despesas', borrar: true },
]

interface Retangulo { x: number; y: number; w: number; h: number }
const MARGEM_X = 3
// Sem folga vertical: abaixo do nome há a linha "Partido · UF", que deve continuar legível.
const MARGEM_Y = 0

/** Camadas de desfoque sobre a imagem exibida em `cover` num quadro de largura × altura (px). */
function camadasDesfoque(i: Imagem, tela: 'desktop' | 'celular', vp: { w: number; h: number }, quadro: { w: number; h: number }, alinhaX: 'esquerda' | 'centro'): string {
  if (!i.borrar) return ''
  const retangulos: Retangulo[] = JSON.parse(readFileSync(join(values.prints!, `${i.print}-${tela}.blur.json`), 'utf8'))
  const escala = Math.max(quadro.w / vp.w, quadro.h / vp.h)
  const deslocX = alinhaX === 'centro' ? (quadro.w - vp.w * escala) / 2 : 0
  return retangulos
    .map((r) => ({ x: r.x * escala + deslocX - MARGEM_X, y: r.y * escala - MARGEM_Y, w: r.w * escala + 2 * MARGEM_X, h: r.h * escala + 2 * MARGEM_Y }))
    .filter((r) => r.y + r.h > 0 && r.y < quadro.h && r.x + r.w > 0 && r.x < quadro.w)
    .map((r) => `<div class="borrado" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`)
    .join('')
}

function html(i: Imagem): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1920px;height:1080px;overflow:hidden;font-family:'Segoe UI',Inter,Arial,sans-serif;color:#fff;
 background:radial-gradient(1200px 700px at 15% 0%,#1e3a8a 0%,#0f172a 60%,#020617 100%);position:relative}
.texto{position:absolute;left:96px;top:72px;width:1728px}
h1{font-size:76px;font-weight:700;letter-spacing:-1px}
p{font-size:34px;color:#cbd5e1;margin-top:12px}
.desktop{position:absolute;left:96px;top:250px;width:1300px;height:760px;border-radius:16px;overflow:hidden;
 box-shadow:0 30px 80px rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.15);background:#fff}
.barra{height:36px;background:#e2e8f0;display:flex;align-items:center;gap:8px;padding-left:16px}
.barra i{width:12px;height:12px;border-radius:50%;background:#94a3b8;display:block}
.tela{position:relative;overflow:hidden}
.desktop .tela{width:1300px;height:724px}
.desktop img{display:block;width:1300px;height:724px;object-fit:cover;object-position:top left}
.celular .tela{width:326px;height:762px;border-radius:32px}
.borrado{position:absolute;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:rgba(148,163,184,.25);border-radius:8px}
.celular{position:absolute;left:1470px;top:200px;width:354px;height:790px;border-radius:44px;background:#0b1220;padding:14px;
 box-shadow:0 30px 80px rgba(0,0,0,.6);border:2px solid #334155}
.celular img{display:block;width:326px;height:762px;object-fit:cover;object-position:top}
</style></head><body>
<div class="texto"><h1>${i.titulo}</h1><p>${i.subtitulo}</p></div>
<div class="desktop"><div class="barra"><i></i><i></i><i></i></div><div class="tela"><img src="${uri(`${i.print}-desktop.png`)}">${camadasDesfoque(i, 'desktop', { w: 1440, h: 900 }, { w: 1300, h: 724 }, 'esquerda')}</div></div>
<div class="celular"><div class="tela"><img src="${uri(`${i.celular}-celular.png`)}">${camadasDesfoque(i, 'celular', { w: 390, h: 844 }, { w: 326, h: 762 }, 'centro')}</div></div>
</body></html>`
}

async function main() {
  mkdirSync(values.saida!, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  for (const i of IMAGENS.filter((x) => !values.so || values.so.split(',').includes(x.arquivo))) {
    await page.setContent(html(i), { waitUntil: 'load' })
    const arquivo = join(values.saida!, i.arquivo)
    await page.screenshot({ path: arquivo })
    console.log(`${i.arquivo}: ${(statSync(arquivo).size / 1024 / 1024).toFixed(2)} MB`)
  }
  await browser.close()
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
