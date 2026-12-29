// Draws the PNG icons from public/icon.svg. Needs Playwright: node scripts/icons.mjs
import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'

const svg = readFileSync('public/icon.svg', 'utf8')
const flower = svg.replace(/<rect.*?\/>/, '').replace(/<path d="M0 372.*?\/>/, '').replace(/<path d="M0 420.*?\/>/, '')
const browser = await chromium.launch()
const page = await browser.newPage()
async function draw(path, size, art, { scale = 1, round = false } = {}) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>body{margin:0;display:grid;place-items:center;height:${size}px;overflow:hidden}svg{width:${size * scale}px;height:${size * scale}px;${round ? 'border-radius:50%' : ''}}</style>${art}`)
  await page.screenshot({ path, omitBackground: true })
}
await draw('public/icon-192.png', 192, svg)
await draw('public/icon-512.png', 512, svg)
const res = 'android/app/src/main/res'
if (existsSync(res))
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    mkdirSync(`${res}/mipmap-${d}`, { recursive: true })
    await draw(`${res}/mipmap-${d}/ic_launcher.png`, 48 * k, svg)
    await draw(`${res}/mipmap-${d}/ic_launcher_round.png`, 48 * k, svg, { round: true })
    await draw(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, flower, { scale: 0.62 })
  }
await browser.close()
