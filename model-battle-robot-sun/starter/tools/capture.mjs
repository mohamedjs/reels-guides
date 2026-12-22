// Fixed capture harness, identical for every contestant. Do not edit.
//   node tools/capture.mjs --frames 0,120,300      -> shots/f0000.png ...
//   node tools/capture.mjs --all --out <dir>       -> all 450 frames as PNG
//   node tools/capture.mjs --all --range 0:150 --out <dir>
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const a = process.argv.slice(2), get = k => { const i = a.indexOf(k); return i < 0 ? null : a[i + 1] }
const out = get('--out') ?? 'shots', TOTAL = 450
let frames
if (a.includes('--all')) { const [s, e] = (get('--range') ?? `0:${TOTAL}`).split(':').map(Number); frames = Array.from({ length: e - s }, (_, i) => s + i) }
else frames = (get('--frames') ?? '0,75,150,225,300,375,449').split(',').map(Number)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error' })
await server.listen()
const url = `http://127.0.0.1:${server.httpServer.address().port}/`
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }), headless: false,
  args: ['--enable-unsafe-webgpu','--ignore-gpu-blocklist', ...(process.platform === 'linux' ? ['--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan'] : []),'--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--window-position=4000,4000','--hide-scrollbars','--mute-audio'] })
let code = 0
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 600)) })
  page.on('pageerror', e => { code = 1; console.log('[pageerror]', e.message) })
  await page.goto(url + '?capture')
  console.log('GPU:', await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const x = g?.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none' }))
  await page.waitForFunction(() => window.sceneReady === true, null, { timeout: 240000 })
  const t0 = Date.now()
  for (const f of frames) {
    await page.evaluate(i => window.renderFrame(i), f)
    writeFileSync(`${out}/f${String(f).padStart(4, '0')}.png`, await page.screenshot({ type: 'png', timeout: 120000 }))
  }
  console.log(`${frames.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${out}`)
} catch (e) { code = 1; console.log('CAPTURE FAILED:', e.message) }
await browser.close(); await server.close(); process.exit(code)
