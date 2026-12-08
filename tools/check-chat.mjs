/**
 * 聊天模块自动检查：重复消息 / 草稿存活 / 布局尺寸
 * 用法：node tools/check-chat.mjs [--base http://127.0.0.1:5273] [--mock http://127.0.0.1:8799] [--view 390x844]
 * 前提：mock-llm.mjs 已启动；vite 预览已启动。
 */
import { chromium } from 'playwright-core'

const CHROME = 'C:/Users/hp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name)
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}
const BASE = arg('base', 'http://127.0.0.1:5273')
const MOCK = arg('mock', 'http://127.0.0.1:8799')
const VIEW = arg('view', '390x844')
const [VW, VH] = VIEW.split('x').map(Number)

const results = []
function check(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  ' + JSON.stringify(detail) : ''))
}

const mockState = async () => (await fetch(MOCK + '/__state')).json()
const mockReset = async () => (await fetch(MOCK + '/__reset')).json()

/** 走真实 UI 配置接口（直接改 localStorage 会被 pagehide 的 saveNow 覆盖） */
async function configure(page, key = 'sk-mock-123') {
  await page.evaluate(() => document.querySelectorAll('.tab-item')[3]?.click())
  await page.waitForTimeout(700)
  await page.locator('input[placeholder="https://api.deepseek.com/v1"]').fill(MOCK + '/v1')
  await page.locator('input[placeholder="sk-..."]').fill(key)
  const models = page.locator('input[placeholder="deepseek-chat"]')
  await models.nth(0).fill('mock-chat')
  await page.waitForTimeout(500)
  await page.evaluate(() => document.querySelectorAll('.tab-item')[0]?.click())
  await page.waitForTimeout(800)
}

const browser = await chromium.launch({ executablePath: CHROME })
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, isMobile: VW < 600, hasTouch: VW < 600 })
const page = await ctx.newPage()
const errs = []
page.on('pageerror', (e) => errs.push(e.message))

await page.goto(BASE + '/#/', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await configure(page)

/* ---------- 1. 重复消息 ---------- */
await mockReset()
const beforeUser = await page.locator('.msg.user').count()
const uniq = '检查重复消息-' + Date.now().toString(36)
await page.locator('.chat-input').fill(uniq)
await page.locator('.chat-input').press('Enter')
await page.waitForTimeout(3200)

const st = await mockState()
const req = st.requests[0]
check('只发出 1 次请求', st.requests.length === 1, { requests: st.requests.length })
check('消息体里没有连续重复的用户消息', req ? req.dup === false : false, req && { dup: req.dup, tail: req.tail })
const afterUser = await page.locator('.msg.user').count()
check('界面只新增 1 条用户消息', afterUser - beforeUser === 1, { before: beforeUser, after: afterUser })
const lastBubble = await page.locator('.msg.assistant .bubble').last().innerText().catch(() => '')
check('回复正常（未被误判为重复）', lastBubble.includes('MOCK-OK'), { lastBubble: lastBubble.slice(0, 40) })

/* ---------- 2. 草稿存活 ---------- */
const draftA = '草稿基准-' + Date.now().toString(36)
await page.locator('.chat-input').fill(draftA)
await page.waitForTimeout(20000)
const afterIdle = await page.locator('.chat-input').inputValue()
check('静置 20 秒草稿不清空', afterIdle === draftA, { got: afterIdle.slice(0, 24) })

await page.evaluate(() => document.querySelectorAll('.tab-item')[1]?.click())
await page.waitForTimeout(900)
await page.evaluate(() => document.querySelectorAll('.tab-item')[0]?.click())
await page.waitForTimeout(900)
const afterTab = await page.locator('.chat-input').inputValue()
check('切标签往返后草稿还在', afterTab === draftA, { got: afterTab.slice(0, 24) })

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1600)
const afterReload = await page.locator('.chat-input').inputValue()
check('整页刷新后草稿还在', afterReload === draftA, { got: afterReload.slice(0, 24) })

// 无 Key 跳设置页往返
await configure(page, '')
await page.locator('.chat-input').fill('没key时的草稿')
await page.locator('.chat-input').press('Enter')
await page.waitForTimeout(1200)
const onSettings = await page.evaluate(() => location.hash)
await page.evaluate(() => document.querySelectorAll('.tab-item')[0]?.click())
await page.waitForTimeout(900)
const afterSettings = await page.locator('.chat-input').inputValue()
check('无 Key 跳设置页后草稿还在', onSettings.includes('settings') && afterSettings === '没key时的草稿', { hash: onSettings, got: afterSettings })

// 发送后应清空
await configure(page)
await page.locator('.chat-input').fill('发出去就清空')
await page.locator('.chat-input').press('Enter')
await page.waitForTimeout(2600)
const afterSend = await page.locator('.chat-input').inputValue()
check('发送成功后输入框清空', afterSend === '', { got: afterSend })

/* ---------- 3. 布局 ---------- */
const geo = await page.evaluate(() => {
  const r = (s) => {
    const el = document.querySelector(s)
    if (!el) return null
    const b = el.getBoundingClientRect()
    return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom) }
  }
  return {
    vh: window.innerHeight,
    head: r('.chat-head'),
    body: r('.chat-body'),
    composer: r('.composer'),
    quick: r('.quick-row'),
    input: r('.input-bar'),
    tab: r('.tab-bar'),
  }
})
const gapInputTab = geo.input && geo.tab ? geo.tab.y - geo.input.bottom : null
const bodyH = geo.body ? geo.body.h : 0
check('输入栏与底部导航之间无多余空隙（0~12px）', gapInputTab !== null && gapInputTab >= 0 && gapInputTab <= 12, { gap: gapInputTab })
check('聊天区占屏高 70% 以上', bodyH >= geo.vh * 0.7, { bodyH, vh: geo.vh, ratio: +(bodyH / geo.vh).toFixed(3) })
check('底部输入区不超过 170px', geo.composer ? geo.composer.h <= 170 : false, { h: geo.composer && geo.composer.h })
check('顶栏不超过 62px', geo.head ? geo.head.h <= 62 : false, { h: geo.head && geo.head.h })
check('消息区没有被输入区遮挡', geo.body && geo.composer ? geo.body.bottom <= geo.composer.y + 1 : false, { bodyBottom: geo.body && geo.body.bottom, composerY: geo.composer && geo.composer.y })
check('没有横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))

console.log('\nGEO ' + JSON.stringify(geo))
if (errs.length) console.log('PAGEERRORS ' + JSON.stringify(errs.slice(0, 5)))
const failed = results.filter((r) => !r.ok)
console.log('\nSUMMARY ' + JSON.stringify({ total: results.length, failed: failed.map((f) => f.name) }))

await page.screenshot({ path: 'shots/check-chat-' + VIEW + '.png' })
await browser.close()
process.exit(failed.length ? 1 : 0)
