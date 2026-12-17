import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import express from 'express'
import { chromium } from 'playwright-core'

// Serve only the files needed by Pages, under the same prefix as the public site.
const prefix = '/WORLD-OF-TELETANKS/'
const app = express()
app.get(prefix, (_, res) => res.sendFile(resolve('index.html')))
app.use(prefix + 'assets', express.static('assets'))
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
let server
try {
  let url = process.env.GAME_URL
  if (!url) {
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = 'http://127.0.0.1:' + server.address().port + prefix
  }
  await mkdir('shots', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  const requests = []
  page.on('request', (req) => requests.push(req.url()))
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (res) => {
    if (!res.ok()) errors.push(res.status() + ' ' + res.url())
  })
  page.on('requestfailed', (req) => errors.push(req.url()))
  await page.goto(url)
  await page.waitForSelector('#selector .active')
  assert.ok(await page.isVisible('#online'))
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'shots/pages-garage.png' })
  await page.tap('#play')
  await page.waitForSelector('#hud')
  await page.waitForFunction(() => document.querySelector('#time').textContent.startsWith('2:'))
  await page.tap('#fire')
  await page.waitForFunction(() => document.querySelector('#reticle small').textContent.length > 0)
  await page.screenshot({ path: 'shots/pages-fight.png' })
  await page.tap('#pause')
  await page.tap('#leave')
  await page.waitForSelector('#garage')
  assert.deepEqual(errors, [])
  assert.ok(requests.every((path) => path.startsWith(url)))
  console.log('Garage, bot battle, fire and return OK', url)

  await page.tap('#online')
  await page.tap('#host')
  await page.waitForSelector('#roomCode')
  assert.ok(requests.includes('https://soukai.ru/soukai.js'))
  const guest = await browser.newPage({ viewport: { width: 1024, height: 600 } })
  guest.on('pageerror', (err) => errors.push(err.message))
  await guest.goto(url)
  await guest.click('#online')
  await guest.fill('#name', 'Bravo')
  await guest.fill('#code', await page.textContent('#roomCode'))
  await guest.click('#join')
  await page.locator('#roster').getByText(/Bravo/).waitFor()
  await page.tap('#launch')
  await Promise.all([page, guest].map((p) => p.waitForSelector('#hud')))
  await guest.waitForFunction(() => document.querySelector('#time').textContent.startsWith('2:'))
  await guest.screenshot({ path: 'shots/pages-guest.png' })
  assert.deepEqual(errors, [])
  console.log('Room and P2P battle on soukai.ru OK')
} finally {
  server?.close()
  await browser.close()
}
