/**
 * 从旧的 QQ 机器人目录导入人设 / 记忆 / 日记，生成 public/seed/seed.json
 *
 * 用法：
 *   node tools/make-seed.mjs <机器人目录> [主人QQ号]
 *   例：node tools/make-seed.mjs D:/QQ-bot/qq-bot 123456789
 *
 * 会读取：
 *   <机器人目录>/config.json                 人设、称呼、问候、雷达
 *   <机器人目录>/memory/private_<QQ>.json    长期摘要 + 最近对话
 *   <机器人目录>/../daybook/*.txt            旧日记（可选）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const BOT_DIR = process.argv[2] || process.env.BOT_DIR
const OWNER = process.argv[3] || process.env.OWNER_QQ || ''

if (!BOT_DIR || !fs.existsSync(BOT_DIR)) {
  console.error('用法：node tools/make-seed.mjs <旧机器人目录> [主人QQ号]')
  console.error('例如：node tools/make-seed.mjs D:/QQ-bot/qq-bot 123456789')
  process.exit(1)
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const config = readJson(path.join(BOT_DIR, 'config.json'))
const bot = config.bot || {}

let systemPrompt = String(bot.systemPrompt || '')
systemPrompt = systemPrompt.replace('住在QQ里', '住在鲸鲸的小屋里')

let memory = { summary: '', turns: [] }
if (OWNER) {
  const p = path.join(BOT_DIR, 'memory', `private_${OWNER}.json`)
  if (fs.existsSync(p)) memory = readJson(p)
  else console.warn('没找到记忆文件：' + p)
}

const turns = (memory.turns || [])
  .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string')
  .map((t) => ({ role: t.role, content: t.content, ts: Number(t.ts) || Date.now() }))

function cleanOldDiary(raw) {
  const num = (re) => {
    const m = re.exec(raw)
    return m ? Number(m[1]) : 0
  }
  const received = num(/收到消息：(\d+)\s*条/)
  const ownerSaid = num(/爸爸发言：(\d+)\s*条/)
  const keywords = num(/关键词「鲸鲸」命中：(\d+)/)
  const pokes = num(/被戳一戳：(\d+)/)

  const lines = raw.split(/\r?\n/)
  const start = lines.findIndex((l) => l.includes('四、今日消息摘录'))
  const excerpt = []
  if (start >= 0) {
    for (let i = start + 1; i < lines.length; i++) {
      const l = lines[i].trim()
      if (!l || l.startsWith('-----') || l.startsWith('说明：') || l.startsWith('……')) continue
      excerpt.push(
        l
          .replace(/【爸爸】/g, '爸爸：')
          .replace(/【[^】]*】/g, '')
          .replace(/\[群?\d+\]\s*/, ''),
      )
      if (excerpt.length >= 12) break
    }
  }

  const head = [`今天收到 ${received} 条消息，爸爸说了 ${ownerSaid} 句。`]
  if (keywords) head.push(`有人喊了 ${keywords} 次鲸鲸。`)
  if (pokes) head.push(`被戳了 ${pokes} 下。`)
  const body = excerpt.length ? '\n\n' + excerpt.join('\n') : '\n\n今天没怎么聊。'
  return head.join('') + body
}

const daybookDir = path.resolve(BOT_DIR, '..', 'daybook')
const diaries = []
if (fs.existsSync(daybookDir)) {
  for (const f of fs.readdirSync(daybookDir)) {
    const m = /^(\d{4}-\d{2}-\d{2})\.txt$/.exec(f)
    if (!m) continue
    const date = m[1]
    const raw = fs.readFileSync(path.join(daybookDir, f), 'utf8')
    const received = /收到消息：(\d+)\s*条/.exec(raw)
    if (!received || Number(received[1]) === 0) continue
    const ownerSaid = /爸爸发言：(\d+)\s*条/.exec(raw)
    diaries.push({
      date,
      content: cleanOldDiary(raw),
      stats: {
        userMessages: ownerSaid ? Number(ownerSaid[1]) : 0,
        botMessages: 0,
        radarPings: 0,
        greetings: 0,
      },
      createdAt: new Date(date + 'T19:00:00').getTime(),
      source: 'auto',
    })
  }
  diaries.sort((a, b) => (a.date < b.date ? 1 : -1))
}

const greet = bot.greetings || {}
const radar = bot.proactive || {}

const seed = {
  generatedAt: new Date().toISOString(),
  persona: {
    name: bot.name || '小鲸',
    ownerName: '主人',
    ownerCall: bot.ownerCallName || '爸爸',
    otherCall: bot.otherCallName || '同学',
    selfCall: '鲸鲸',
    birthday: bot.birthday || '2026-01-01',
    systemPrompt,
  },
  user: {
    name: '主人',
    avatar: 'user-default',
    background: 'bg-deep',
    backgroundDim: 0.42,
  },
  memory: { summary: String(memory.summary || ''), turns },
  diaries,
  greet: {
    enabled: greet.enabled !== false,
    slots: (greet.times || [
      { time: '08:00', type: '早安' },
      { time: '12:00', type: '午安' },
      { time: '19:30', type: '晚安' },
    ]).map((s) => ({ time: s.time, type: s.type, enabled: true })),
    catchUpMinutes: Number(greet.catchUpMinutes) || 20,
    maxChars: Number(greet.maxChars) || 120,
    notify: true,
  },
  diary: {
    enabled: true,
    time: '19:00',
    catchUpMinutes: 120,
    autoChat: true,
    notify: true,
  },
  radar: {
    enabled: radar.enabled !== false,
    boredAfterMin: Number(radar.boredAfterMin) || 30,
    jitterMin: Number(radar.jitterMin) || 6,
    followUpAfterMin: Number(radar.followUpAfterMin) || 30,
    stickerAfterMin: Number(radar.stickerAfterMin) || 2,
    silentAfterSticker: radar.silentAfterSticker !== false,
    maxPerDay: Number(radar.maxPerDay) || 4,
    activeStartHour: Number(radar.activeStartHour) || 9,
    activeEndHour: Number(radar.activeEndHour) || 23,
    resetAfterHours: Number(radar.resetAfterHours) || 6,
  },
}

const outDir = path.join(ROOT, 'public', 'seed')
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'seed.json'), JSON.stringify(seed, null, 2), 'utf8')

console.log('seed 写好了：public/seed/seed.json')
console.log('  人设：', seed.persona.systemPrompt.length, '字')
console.log('  长期记忆：', seed.memory.summary.length, '字')
console.log('  对话：', seed.memory.turns.length, '条')
console.log('  旧日记：', seed.diaries.length, '篇')
