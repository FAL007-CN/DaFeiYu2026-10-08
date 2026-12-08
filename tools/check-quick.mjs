/** 快捷指令回归：每条只触发一次、不重复请求、草稿不残留 */
import { chromium } from 'playwright-core'
const CHROME = 'C:/Users/hp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
const MOCK = 'http://127.0.0.1:8799'
const browser = await chromium.launch({ executablePath: CHROME })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:5273/#/', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
// 配置 mock
await page.evaluate(() => document.querySelectorAll('.tab-item')[3]?.click())
await page.waitForTimeout(700)
await page.locator('input[placeholder="https://api.deepseek.com/v1"]').fill(MOCK + '/v1')
await page.locator('input[placeholder="sk-..."]').fill('sk-mock-123')
await page.locator('input[placeholder="deepseek-chat"]').nth(0).fill('mock-chat')
await page.waitForTimeout(400)
await page.evaluate(() => document.querySelectorAll('.tab-item')[0]?.click())
await page.waitForTimeout(900)

const out = []
for (const label of ['记忆', '余额', '主动找我']) {
  await fetch(MOCK + '/__reset')
  const before = await page.locator('.msg, .msg-system').count()
  await page.locator('.quick-row .chip', { hasText: label }).first().click()
  await page.waitForTimeout(2500)
  const after = await page.locator('.msg, .msg-system').count()
  const st = await (await fetch(MOCK + '/__state')).json()
  const inputVal = await page.locator('.chat-input').inputValue()
  out.push({ label, added: after - before, requests: st.requests.length, dup: st.requests.some((r) => r.dup), input: inputVal })
}
console.log(JSON.stringify(out, null, 2))
// 余额在非 deepseek 域名下本来就查不到，回退文案也算正常，所以只校验不重复、有回应、草稿清空
const bad = out.filter((o) => o.added < 1 || o.dup || o.input !== '')
console.log('BAD ' + JSON.stringify(bad.map((b) => b.label)))
await browser.close()
process.exit(bad.length ? 1 : 0)
