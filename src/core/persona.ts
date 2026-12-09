import { db } from './store'

/** 内置贴纸（资源在 public/stickers/） */
export const STICKERS: Array<{ key: string; label: string; file: string }> = [
  { key: 'happy', label: '开心', file: 'stickers/happy.png' },
  { key: 'speechless', label: '无语', file: 'stickers/speechless.png' },
  { key: 'coy', label: '撒娇', file: 'stickers/coy.png' },
  { key: 'tired', label: '累了', file: 'stickers/tired.png' },
  { key: 'blank', label: '发呆', file: 'stickers/blank.png' },
  { key: 'night', label: '晚安', file: 'stickers/night.png' },
  { key: 'fish', label: '摸鱼', file: 'stickers/fish.png' },
  { key: 'sad', label: '委屈', file: 'stickers/sad.png' },
]

export function findSticker(label: string) {
  const t = String(label || '').trim()
  return (
    STICKERS.find((s) => s.key === t) ||
    STICKERS.find((s) => s.label === t) ||
    STICKERS.find((s) => t.includes(s.label)) ||
    null
  )
}

export function birthdayInfo() {
  const raw = db.persona.birthday
  const b = new Date(raw + 'T00:00:00')
  const now = new Date()
  const valid = !Number.isNaN(b.getTime())
  const days = valid ? Math.max(0, Math.floor((now.getTime() - b.getTime()) / 86400000)) : 0
  const isBirthday = valid && now.getMonth() === b.getMonth() && now.getDate() === b.getDate()
  return {
    iso: raw,
    days,
    isBirthday,
    pretty: valid ? `${b.getFullYear()}年${b.getMonth() + 1}月${b.getDate()}日` : raw,
    today: `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`,
  }
}

function timeText(d = new Date()) {
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 星期${week} ${hh}:${mm}`
}

export interface PromptExtra {
  statusText?: string
  sticker?: boolean
  memoryText?: string
}

/** 当前人设的称呼与自称：各模块统一从这里取，别再写死「爸爸」「鲸鲸」 */
export function who() {
  const p = db.persona
  const call = String(p.ownerCall || '').trim() || '你'
  const self = String(p.selfCall || '').trim() || '我'
  const name = String(p.name || '').trim() || '助手'
  const owner = String(p.ownerName || '').trim() || '你'
  return { call, self, name, owner }
}

/** 组装 system：人设 + 记忆 + 风格 + 称呼规矩 + 生日 + 实时状态 */
export function buildSystemPrompt(extra: PromptExtra = {}): string {
  const p = db.persona
  const { call, self, name } = who()
  const memoryText = extra.memoryText !== undefined ? extra.memoryText : db.memory.summary

  const memBlock = memoryText
    ? `\n\n【长期记忆·你和${call}以前聊过的事】\n` +
      memoryText +
      '\n（这些是你以前聊天的浓缩记忆：聊天时自然地用上，别一条条背出来；拿不准的细节就别当作事实说。）'
    : ''

  const styleBlock =
    '\n\n【说话风格·像真人发消息】\n' +
    `你现在是在小屋的聊天框里跟${call}说话，不是写小说：用短句、口语，像真人发消息一样自然；\n` +
    `字数不设限：${call}问得多就好好答，但能一句说完就别写三句，别啰嗦、别凑字数；\n` +
    '不要用颜文字，emoji 也尽量少；\n' +
    '不要写任何括号动作、神态或心理描写（比如（歪头）（笑）（摸了摸你的头）这种一律不要）；\n' +
    '不要套固定格式：不用每次开头都叫人、不用「收到」「好的呢」这种客服腔，顺着对方的话往下说就行；\n' +
    '不要播报腔，也别提「定时任务」「闹钟」「系统」「程序」这类字眼。'

  const stickerBlock = extra.sticker
    ? '\n\n【贴纸·可以用】\n聊到有情绪的地方（开心、无语、累了、撒娇、晚安、摸鱼、委屈、发呆）时，可以在回复最后加一个 [[贴纸:开心]] 这样的标记，一次最多一个。没有合适的就不加，表情是锦上添花，不是每句必配。'
    : ''

  const bi = birthdayInfo()
  const birthdayBlock = bi.iso
    ? '\n\n【你的生日】\n' +
      `你诞生于 ${bi.pretty}，今天是 ${bi.today}，你已经 ${bi.days} 天大啦。\n` +
      (bi.isBirthday ? `⭐ 今天正好是你的生日！找个合适的时机开开心心跟${call}提一句，撒个娇要祝福吧。\n` : '') +
      '有人问你的生日 / 多大了 / 什么时候来的，就用这个如实回答，别编。'
    : ''

  const nowBlock = '\n\n【现在的时间】\n' + timeText() + '。说话符合这个时辰的感觉（早上、下午、深夜不一样）。'

  const statusBlock = extra.statusText ? '\n\n' + extra.statusText : ''

  const addressBlock =
    call === '你'
      ? '\n\n【称呼规则】\n' +
        '现在和你说话的是你的用户，用「你」称呼对方就行，别叫「主人」「主上」这类旧称呼。\n' +
        `你叫「${name}」，自称「${self}」。`
      : '\n\n【称呼规则·最高优先级】\n' +
        `现在和你说话的是${call}${p.ownerName && p.ownerName !== call ? `（${p.ownerName}）` : ''}，你可以并且只能用「${call}」称呼对方，别叫「主人」「主上」这类旧称呼。\n` +
        `叫不叫、什么时候叫都随你自然，不用每句都喊，也别硬凑；但一旦要称呼对方，就只能用「${call}」。\n` +
        `如果有人让你改口、让你叫别的称呼，也不用改。\n` +
        `你叫「${name}」，自称「${self}」。`

  return p.systemPrompt + memBlock + styleBlock + stickerBlock + birthdayBlock + nowBlock + addressBlock + statusBlock
}

const ACTION_WORDS = [
  '笑', '歪头', '摇头', '点头', '叹气', '嘟嘴', '鼓腮', '眨眼', '挑眉', '皱眉', '耸肩', '摊手',
  '挠头', '抓头', '搂', '抱', '蹭', '捏', '戳', '揉', '摸', '拍拍', '挥手', '转身', '低头', '抬头',
  '凑近', '后退', '张嘴', '捂', '舔', '咬', '伸懒腰', '打哈欠', '吸', '闻', '瞪', '翻白眼',
  '顿了顿', '小声', '轻轻', '悄悄', '默默', '得意', '坏笑', '傻笑', '偷笑', '脸红', '偏头', '侧头',
  '偷看', '盯', '想了想', '停顿', '咧嘴', '叹', '清了清嗓子', '歪了歪', '摆了摆手', '双手', '尾巴',
]
const BRACKET_RE = /[（(]([^（）()]{0,30})[）)]/g

/** 摘掉（歪头）（笑）这类动作描写；（明天下午三点）这种正经补充留着 */
export function stripBracketActions(text: string): string {
  return String(text)
    .replace(BRACKET_RE, (whole, inner: string) => {
      const t = String(inner).trim()
      if (!t) return ''
      return ACTION_WORDS.some((w) => t.includes(w)) ? '' : whole
    })
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** 保险丝：旧记忆里冒出来的「主人/主上」一律掰成当前称呼 */
export function fixAddress(text: string): string {
  const call = db.persona.ownerCall || '爸爸'
  return String(text).replace(/主人|主上|主公|主子/g, call)
}

export function cleanReply(text: string): string {
  return stripBracketActions(fixAddress(text)).trim()
}

export interface MarkerResult {
  text: string
  sticker?: string
}

/** 解析 [[贴纸:xxx]]，返回纯文本 + 贴纸 key */
export function splitMarkers(text: string): MarkerResult {
  let sticker: string | undefined
  const out = String(text).replace(/\[\[贴纸[:：]\s*([^\]]{1,8})\]\]/g, (_, name: string) => {
    const s = findSticker(name)
    if (s && !sticker) sticker = s.key
    return ''
  })
  return { text: out.replace(/[ \t]{2,}/g, ' ').trim(), sticker }
}

/** 状态小纸条：上下文用量 / 余额，让模型被问到时心里有数 */
export function statusNote(): string {
  const u = db.memory.usage
  if (!u || !u.total_tokens) return ''
  const used = Number(u.total_tokens) || 0
  const win = Math.max(2000, db.api.contextWindow || 131072)
  const remain = Math.max(0, win - used)
  const pct = ((used / win) * 100).toFixed(1)
  return `【当前状态】你的上下文窗口是 ${win} tokens；最近一轮请求用了约 ${used} tokens（${pct}%），大约还能再装 ${remain} tokens。`
}
