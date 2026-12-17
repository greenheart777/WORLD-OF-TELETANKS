import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('shots', { recursive: true })
const url = process.env.GAME_URL || 'http://127.0.0.1:8080/'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function open(mobile = false) {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  p.setDefaultTimeout(18000)
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err)
  })
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.warn(msg.text())
  })
  if (mobile) {
    await p.addInitScript(() => {
      window.pulses = []
      window.Telegram = {
        WebApp: {
          isVersionAtLeast: () => true,
          ready() {},
          expand() {},
          disableVerticalSwipes() {},
          requestFullscreen() {},
          onEvent() {},
          lockOrientation() {
            window.locked = true
          },
          HapticFeedback: {
            impactOccurred(s) {
              window.pulses.push(s)
            },
          },
        },
      }
    })
  }
  await p.goto(url)
  await p.waitForSelector('#selector .active')
  return p
}
async function shot(page, name) {
  await page.screenshot({ path: 'shots/' + name + '.png' })
}
try {
  const a = await open(true)
  assert.ok(await a.evaluate(() => window.locked))
  await a.setViewportSize({ width: 390, height: 844 })
  await a.waitForSelector('#rotate')
  await a.setViewportSize({ width: 844, height: 390 })
  await a.tap('#next')
  assert.equal(await a.textContent('#tankName'), 'КОРШУН')
  await shot(a, 'scout')
  await a.tap('#prev')
  await a.tap('#play')
  await a.waitForSelector('#hud')
  const cdp = await a.context().newCDPSession(a)
  const point = async (id, index, dy = 0) => {
    const b = await a.locator(id).boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height * (0.5 + dy), id: index }
  }
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const stick = await point('#stick', 1, -0.28),
    fire = await point('#fire', 2)
  await touch('touchStart', stick)
  await a.waitForTimeout(1100)
  await shot(a, 'driving')
  await touch('touchStart', stick, fire)
  await a.waitForTimeout(600)
  await touch('touchEnd')
  await shot(a, 'firing')
  const pulses = await a.evaluate(() => window.pulses)
  console.log('Telegram test double', pulses)
  assert.ok(pulses.includes('heavy') && pulses.filter((s) => s === 'soft' || s === 'light').length >= 5)
  const swipe = async (dx, dy) => {
    await touch('touchStart', { x: 350, y: 180, id: 3 })
    await touch('touchMove', { x: 350 + dx, y: 180 + dy, id: 3 })
    await touch('touchEnd')
  }
  await swipe(0, 148)
  await a.waitForFunction(() => parseInt(document.querySelector('#range').textContent) < 25)
  await shot(a, 'touch-low')
  for (let i = 0; i < 6; i++) await swipe(230, 0)
  await swipe(0, -150)
  await a.waitForFunction(() => document.querySelector('#range').textContent.startsWith('>'))
  await shot(a, 'touch-high')
  await a.tap('#zoom')
  await a.waitForSelector('#hud.scoped')
  await a.tap('#pause')
  await a.waitForSelector('#leave', { timeout: 2000 })
  await a.tap('#leave')
  await a.tap('#haptic')
  const count = await a.evaluate(() => window.pulses.length)
  await a.tap('#online')
  await a.fill('#name', 'Alpha')
  await a.tap('#host')
  await a.waitForSelector('#roomCode')
  const code = await a.textContent('#roomCode')
  assert.equal(await a.evaluate(() => window.pulses.length), count)
  const b = await open()
  await b.click('#prev')
  await b.click('#online')
  await b.fill('#name', 'Bravo')
  await b.fill('#code', code)
  await b.click('#join')
  await a.waitForFunction(() => document.querySelector('#roster')?.textContent.includes('Bravo'))
  await a.waitForSelector('#launch')
  await shot(a, 'room')
  await b.mouse.move(400, 165)
  await a.tap('#launch')
  await Promise.all([a, b].map((p) => p.waitForSelector('#hud')))
  await b.waitForFunction(() => document.querySelector('#health b').textContent.includes('1450'))
  await a.tap('#zoom')
  await a.waitForSelector('#reticle[data-armor=blocked]')
  await a.tap('#fire')
  await a.getByText(/^Не пробил/).waitFor()
  await shot(a, 'stopped')
  assert.equal(await b.textContent('#health b'), '1450 / 1450')
  // Turn only the guest turret and aim along its side with a short scoped swipe.
  await b.mouse.move(477, 165)
  await swipe(7, 0)
  await a.waitForSelector('#reticle[data-armor=ricochet]')
  await a.waitForFunction(() => !document.querySelector('#reticle small').textContent)
  await a.tap('#fire')
  await a.getByText(/^Рикошет/).waitFor()
  await shot(a, 'ricochet')
  await b.getByText(/^Рикошет/).waitFor()
  assert.equal(await b.textContent('#health b'), '1450 / 1450')
  console.log('P2P armor', await a.textContent('#notice'))
  await b.mouse.move(400, 165)
  await swipe(-7, 0)
  await a.tap('#zoom')
  await b.keyboard.down('w')
  await b.waitForTimeout(2800)
  await b.keyboard.press('Space')
  await b.waitForFunction(() => !!document.querySelector('#reticle small').textContent)
  await b.keyboard.up('w')
  assert.equal(await a.textContent('#health b'), '1050 / 1050')
  await shot(b, 'projectile')
  await a.waitForFunction(() => !document.querySelector('#health b').textContent.startsWith('1050'))
  console.log('P2P hit', await a.textContent('#health b'))
  assert.equal(await a.textContent('#health b'), '721 / 1050')
  await b.getByText('Пробитие', { exact: false }).waitFor({ state: 'visible' })
  await shot(b, 'guest')
  await a.tap('#pause')
  await a.tap('#leave')
  const before = await b.textContent('#time')
  await b.waitForTimeout(2700)
  assert.notEqual(before, await b.textContent('#time'))
  assert.ok(await b.isVisible('#hud'))
  console.log('Host migration', before, await b.textContent('#time'))
  await b.click('#pause')
  await b.click('#leave')
  await Promise.all(
    [a, b].map(async (p) => {
      await p.click('#online')
      await p.click('#quick')
      await p.waitForSelector('#hud')
    })
  )
  console.log('Quick match OK')
  await Promise.all(
    [a, b].map((p) => p.waitForFunction(() => document.querySelector('#time')?.textContent !== '3:00'))
  )
  assert.ok((await a.isVisible('#hud')) && (await b.isVisible('#hud')))
  assert.deepEqual(errors, [])
} finally {
  for (const [i, context] of browser.contexts().entries()) {
    const p = context.pages()[0]
    if (p) {
      console.log((await p.locator('body').innerText()).slice(0, 200))
      await shot(p, 'end' + i)
    }
  }
  await browser.close()
}
