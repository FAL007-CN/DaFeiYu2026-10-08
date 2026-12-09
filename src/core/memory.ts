import { db } from './store'
import { chat, type ChatMsg } from './llm'
import { buildSystemPrompt, statusNote, who } from './persona'
import type { ChatTurn, DiaryStats } from './types'

const MAX_TURNS = 120
const SUMMARIZE_AFTER = 40
const KEEP_RECENT = 20
const MAX_SUMMARY_CHARS = 900

let summarizing = false

export function uid(prefix = 'm'): string {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)
}

export function addTurn(turn: Omit<ChatTurn, 'id' | 'ts'> & { id?: string; ts?: number }): ChatTurn {
  const full: ChatTurn = {
    id: turn.id || uid(turn.role),
    role: turn.role,
    content: turn.content,
    reasoning: turn.reasoning,
    ts: turn.ts || Date.now(),
    kind: turn.kind || 'normal',
    sticker: turn.sticker,
    image: turn.image,
  }
  db.memory.turns.push(full)
  while (db.memory.turns.length > MAX_TURNS) db.memory.turns.shift()
  return full
}

export function recentTurns(n = 20): ChatTurn[] {
  return db.memory.turns.slice(-n)
}

/**
 * 组装本次请求的 messages：人设 + 长期记忆 + 最近原文 + 当前这句。
 * excludeTail：如果历史里最后一条就是本次这句话（先 addTurn 后组装的旧顺序），
 * 把它剔掉，避免同一句话连着发两遍、让模型以为用户重复发送了。
 */
export function buildChatMessages(text: string, image?: string, options?: { excludeTail?: boolean }): ChatMsg[] {
  const system = buildSystemPrompt({
    statusText: statusNote(),
    sticker: true,
  })
  const raw = recentTurns(20)
  if (options?.excludeTail && !image) {
    const tail = raw[raw.length - 1]
    if (tail && tail.role === 'user' && String(tail.content || '').trim() === String(text || '').trim()) {
      raw.pop()
    }
  }
  const history: ChatMsg[] = raw
    .filter((t) => t.content || t.image)
    .map((t) => ({ role: t.role, content: t.content || '（图片）' }))

  const userContent: ChatMsg['content'] = image
    ? [
        { type: 'text', text: text || '（发来了一张图片）' },
        { type: 'image_url', image_url: { url: image } },
      ]
    : text

  return [{ role: 'system', content: system }, ...history, { role: 'user', content: userContent }]
}

/** 老聊天压成长期记忆（后台跑，失败下次再试） */
export async function maybeSummarize(): Promise<void> {
  if (summarizing) return
  const turns = db.memory.turns
  if (turns.length <= SUMMARIZE_AFTER) return
  if (!db.api.apiKey.trim()) return

  const older = turns.slice(0, turns.length - KEEP_RECENT)
  if (!older.length) return

  summarizing = true
  try {
    const transcript = older
      .map((t) => (t.role === 'user' ? who().call + '：' : who().self + '：') + String(t.content || (t.image ? '（图片）' : '')))
      .join('\n')

    const userPrompt = [
      '你是小鲸的「记忆整理员」。请把下面的旧聊天记录整理成一段长期记忆，供小鲸以后聊天时参考。',
      '要求：',
      `1) 用中文、第一人称（小鲸的口吻），不超过 ${MAX_SUMMARY_CHARS} 字；只输出记忆正文，不要标题、不要解释；`,
      '2) 保留有用的信息：对方的名字/称呼、身份、喜好和讨厌的东西、重要经历、约定和计划、正在做的事、情绪状态、需要记住的细节；',
      '3) 丢掉寒暄、重复套话和无意义的表情；',
      '4) 如果已有旧记忆，把新内容合并进去：旧的关键信息别丢，冲突时以新的为准。',
      db.memory.summary ? `\n【已有记忆】\n${db.memory.summary}` : '',
      `\n【旧聊天记录】\n${transcript}`,
    ].join('\n')

    const res = await chat({
      messages: [
        { role: 'system', content: '你是聊天机器人的记忆整理员，只输出一段紧凑的长期记忆正文。' },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      maxTokens: 600,
      stream: false,
    })

    const text = res.text.replace(/^【长期记忆】\s*/, '').trim()
    if (!text) return

    db.memory.summary = text.slice(0, MAX_SUMMARY_CHARS)
    db.memory.summaryUpdatedAt = Date.now()
    const drop = Math.min(older.length, Math.max(0, db.memory.turns.length - KEEP_RECENT))
    db.memory.turns.splice(0, drop)
  } catch (e) {
    console.warn('整理长期记忆失败（下次再试）', e)
  } finally {
    summarizing = false
  }
}

export function clearMemory() {
  db.memory.turns = []
  db.memory.summary = ''
  db.memory.summaryUpdatedAt = 0
  db.memory.usage = null
}

export function estimateTokens(text: string): number {
  const s = String(text || '')
  const cjk = (s.match(/[\u4e00-\u9fa5]/g) || []).length
  const rest = s.replace(/[\u4e00-\u9fa5]/g, ' ').trim()
  const words = rest ? rest.split(/\s+/).length : 0
  return Math.round(cjk * 0.75 + words * 1.3)
}

export function todayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function todayStats(): DiaryStats {
  const k = todayKey()
  const todays = db.memory.turns.filter((t) => todayKey(new Date(t.ts)) === k)
  return {
    userMessages: todays.filter((t) => t.role === 'user').length,
    botMessages: todays.filter((t) => t.role === 'assistant').length,
    radarPings: db.radarState.dayKey === k ? db.radarState.pingsToday : 0,
    greetings: todays.filter((t) => t.kind === 'greeting').length,
  }
}

export function memoryReply(): string {
  const s = db.memory.summary
  const turns = recentTurns(6)
  if (!s && !turns.length) return '鲸鲸现在脑子里空空的，还没记住什么呢。多聊几句吧。'
  const lines = ['本鲸鱼的记忆小本本：']
  if (s) lines.push('【以前】' + s)
  if (turns.length) {
    lines.push(
      '【最近】\n' +
        turns
          .map((t) => (t.role === 'user' ? who().call + '：' : who().self + '：') + String(t.content).replace(/\s+/g, ' ').slice(0, 60))
          .join('\n'),
    )
  }
  return lines.join('\n')
}
