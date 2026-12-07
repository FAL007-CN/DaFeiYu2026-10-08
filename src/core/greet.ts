import { db } from './store'
import { chat } from './llm'
import { buildSystemPrompt, cleanReply, splitMarkers } from './persona'
import { addTurn, recentTurns, todayKey } from './memory'
import { notify } from './notify'
import type { GreetSlot } from './types'

function hm(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

export function dueGreetings(now: Date = new Date()): GreetSlot[] {
  if (!db.greet.enabled) return []
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const today = todayKey(now)
  const window = Math.max(0, db.greet.catchUpMinutes)
  return db.greet.slots.filter((s) => {
    if (!s.enabled) return false
    const at = hm(s.time)
    if (at === null) return false
    if (db.greetSent[s.time] === today) return false
    if (nowMin < at) return false
    if (nowMin > at + window) return false
    return true
  })
}

async function makeGreetingText(slot: GreetSlot): Promise<string> {
  const type = slot.type || '问候'
  const recent = recentTurns(4)
  const recentLine = recent.length
    ? '你们最近聊过：' +
      recent
        .map((t) => (t.role === 'user' ? `${db.persona.ownerCall}：` : '小鲸：') + String(t.content).replace(/\s+/g, ' ').slice(0, 36))
        .join('；')
    : ''
  try {
    const res = await chat({
      messages: [
        { role: 'system', content: buildSystemPrompt({ sticker: false }) },
        {
          role: 'user',
          content: [
            `现在是 ${slot.time}（${type}时间）。请主动给${db.persona.ownerCall}发一条${type}消息。`,
            `要求：像真人在聊天框里发消息——1~2 句短句、口语自然，可以关心一下他（睡得好不好 / 吃饭没 / 今天累不累），带一点小傲娇；`,
            `不要写括号动作或神态描写，不要用颜文字，不要客服腔，也别提「定时」「闹钟」「程序」这类字眼；每次换个新说法，别像模板；不超过 ${db.greet.maxChars} 字。`,
            recentLine,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
      temperature: 0.95,
      maxTokens: 220,
      stream: false,
    })
    return res.text
  } catch (e) {
    console.warn('生成问候失败，用兜底句', e)
    return ''
  }
}

export async function sendGreeting(slot: GreetSlot): Promise<string> {
  const type = slot.type || '问候'
  let text = cleanReply(splitMarkers(await makeGreetingText(slot)).text).slice(0, Math.max(20, db.greet.maxChars))
  if (!text) {
    text = type === '早安'
      ? `早呀${db.persona.ownerCall}，鲸鲸尾巴先伸个懒腰，你也别赖太久。`
      : type === '晚安'
        ? `${db.persona.ownerCall}该歇着了，鲸鲸把尾巴借你垫一会儿。`
        : `${type}好呀${db.persona.ownerCall}，吃没吃，别又忙忘了。`
  }

  addTurn({ role: 'assistant', content: text, kind: 'greeting', ts: Date.now() })
  db.greetSent[slot.time] = todayKey()
  if (db.greet.notify) await notify(`鲸鲸的${type}`, text)
  return text
}

export async function checkGreetings(now: Date = new Date()): Promise<number> {
  const due = dueGreetings(now)
  let sent = 0
  for (const slot of due) {
    try {
      await sendGreeting(slot)
      sent += 1
    } catch (e) {
      console.warn('发送问候失败，下个 tick 再试', e)
      break
    }
  }
  return sent
}

/** 手动来一句（调试 / 想听她说） */
export async function greetNow(type = '早安'): Promise<string> {
  const time = new Date().toTimeString().slice(0, 5)
  return sendGreeting({ time, type, enabled: true })
}
