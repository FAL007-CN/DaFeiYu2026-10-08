import { db } from './store'
import { chat } from './llm'
import { buildSystemPrompt, cleanReply, splitMarkers, who } from './persona'
import { addTurn, recentTurns, todayStats, todayKey } from './memory'
import { notify } from './notify'
import type { DiaryEntry } from './types'

function messagesBrief(limit = 24): string {
  const k = todayKey()
  const todays = db.memory.turns.filter((t) => todayKey(new Date(t.ts)) === k).slice(-limit)
  if (!todays.length) return '（今天还没聊过）'
  return todays
    .map((t) => (t.role === 'user' ? who().call + '：' : who().self + '：') + String(t.content || (t.image ? '（图片）' : '')).replace(/\s+/g, ' ').slice(0, 50))
    .join('\n')
}

/** 模型没配好时的兜底日记，保证每天都有东西落下来 */
function fallbackDiary(date: string, stats: ReturnType<typeof todayStats>): string {
  return [
    `${date} 的${who().self}日记`,
    '',
    `今天和${who().call}聊了 ${stats.userMessages} 句，我回了 ${stats.botMessages} 句。`,
    stats.greetings ? `早晚安也照常说了 ${stats.greetings} 次。` : '',
    stats.radarPings ? `还因为想他，主动冒出 ${stats.radarPings} 次头。` : '',
    '剩下的，我都先记下来了，等明天再慢慢讲。',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function generateDiary(options: { manual?: boolean; source?: 'auto' | 'manual' } = {}): Promise<DiaryEntry> {
  const date = todayKey()
  const stats = todayStats()
  const recent = recentTurns(12)
  const memoryLine = db.memory.summary ? `\n\n【你和${who().call}以前的记忆】\n` + db.memory.summary : ''
  const recentLine = recent.length
    ? '\n\n【最近的对话】\n' +
      recent.map((t) => (t.role === 'user' ? who().call + '：' : who().self + '：') + String(t.content || '').slice(0, 60)).join('\n')
    : ''

  let content = ''
  if (db.api.apiKey.trim()) {
    try {
      const res = await chat({
        messages: [
          {
            role: 'system',
            content:
              buildSystemPrompt({ sticker: false }) +
              '\n\n【现在写日记】\n你要写今天的日记，用第一人称，像真人写完一天后随手记两笔。不要写成汇报，也不要写成小说。',
          },
          {
            role: 'user',
            content: [
              `今天是 ${date}，现在写今天的日记。`,
              `今天的数字：${who().call}说了 ${stats.userMessages} 句，你回了 ${stats.botMessages} 句，你主动找对方 ${stats.radarPings} 次，说了 ${stats.greetings} 次早晚安。`,
              '要求：',
              '1) 150~260 字，第一人称，口语，短句，带一点小傲娇；',
              '2) 写今天真实发生的小事、心情、吃过的东西、对方说过的话，别编大事件；',
              '3) 不要括号动作、不要颜文字、不要标题、不要分点，不要提 AI、程序、定时、日记模板；',
              '4) 如果今天没什么可写的，就写"今天安安静静的"和等对方的心情，别硬凑。',
              memoryLine,
              recentLine,
              '\n【今天聊天摘录】\n' + messagesBrief(),
            ].join('\n'),
          },
        ],
        temperature: 0.95,
        maxTokens: 500,
        stream: false,
      })
      content = cleanReply(splitMarkers(res.text).text)
    } catch (e) {
      console.warn('写日记失败，用兜底版本', e)
    }
  }
  if (!content) content = fallbackDiary(date, stats)

  const entry: DiaryEntry = {
    date,
    content,
    stats,
    createdAt: Date.now(),
    source: options.source || (options.manual ? 'manual' : 'auto'),
  }

  const idx = db.diaries.findIndex((d) => d.date === date)
  if (idx >= 0) db.diaries.splice(idx, 1, entry)
  else db.diaries.unshift(entry)
  db.diaries.sort((a, b) => (a.date < b.date ? 1 : -1))

  if (db.diary.autoChat && !options.manual) {
    addTurn({
      role: 'assistant',
      content: content,
      kind: 'diary',
      ts: Date.now(),
    })
  }
  return entry
}

/** 定时检查：到点、没写过、在补写窗口内 */
export async function checkDiary(now: Date = new Date()): Promise<boolean> {
  if (!db.diary.enabled) return false
  const date = todayKey(now)
  if (db.diaryLastDate === date) return false
  const [h, m] = db.diary.time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return false
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const at = h * 60 + m
  if (nowMin < at) return false
  if (nowMin > at + Math.max(0, db.diary.catchUpMinutes)) return false

  db.diaryLastDate = date
  const entry = await generateDiary({ source: 'auto' })
  if (db.diary.notify) {
    await notify(who().self + '写完今天的日记了', entry.content.slice(0, 60) + '…')
  }
  return true
}

export function deleteDiary(date: string) {
  const idx = db.diaries.findIndex((d) => d.date === date)
  if (idx >= 0) db.diaries.splice(idx, 1)
}

export function diaryToText(d: DiaryEntry): string {
  return [
    `【${who().self}的日记】${d.date}`,
    '',
    d.content,
    '',
    '— — —',
    `今天：${who().call} ${d.stats.userMessages} 句 / ${who().self} ${d.stats.botMessages} 句 / 主动 ${d.stats.radarPings} 次 / 问候 ${d.stats.greetings} 次`,
  ].join('\n')
}
