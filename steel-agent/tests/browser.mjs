// Run with a local server and Edge installed. Isolated browser profile.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
const out = 'data/checks'
mkdirSync(out, { recursive: true })
page.setDefaultTimeout(15000)

try {
  await page.goto(process.env.DEMO_URL || 'http://127.0.0.1:4317/')
  await page.waitForSelector('.hero')
  assert.equal(await page.locator('input[type=password], .profile').count(), 0)
  assert.equal(await page.locator('textarea').isEditable(), true)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out + '/home.png' })
  await page.locator('.prompt').nth(2).click()
  await page.waitForSelector('section .answer')
  assert.match(await page.locator('.answer').innerText(), /81\.000\.000/)
  await page.locator('textarea').fill('Còn ở Đồng Nai?')
  await page.locator('textarea').press('Enter')
  await page.waitForSelector('article:nth-child(2) .answer')
  assert.match(await page.locator('.answer').last().innerText(), /chuyển 800 kg/)
  await page.locator('summary').last().click()
  assert.equal(await page.locator('pre:visible').count(), 3)
  const file = page.waitForEvent('download')
  await page.locator('.excel').last().click()
  await (await file).saveAs(out + '/quote.xlsx')
  await page.locator('[data-view=reports]').click()
  assert.equal(await page.locator('.report').count(), 1)
  await page.locator('[data-view=overview]').click()
  assert.equal(await page.locator('.bars').count(), 2)
  await page.locator('[data-new]').click()
  await page.locator('#examples').click()
  const count = await page.locator('dialog .prompt').count()
  for (let i = 0; i < count; i++) {
    if (i !== 0) {
      await page.locator('[data-new]').click()
      await page.locator('#examples').click()
    }
    const download = i === 3 ? page.waitForEvent('download') : null
    await page.locator('dialog .prompt').nth(i).click()
    await page.waitForSelector('section .answer')
    if (download) await (await download).saveAs(out + '/late.xlsx')
    console.log(await page.locator('section h2').innerText())
  }
  await page.locator('[data-new]').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: out + '/mobile.png' })
  await page.locator('.prompt').nth(1).click()
  await page.waitForSelector('section .answer')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.locator('#menu').click()
  await page.locator('[data-view=overview]').click()
  await page.waitForSelector('.bars')
  assert.deepEqual(errors, [])
  console.log('Edge OK')
} finally {
  await browser.close()
}
