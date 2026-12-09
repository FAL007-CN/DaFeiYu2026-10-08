import { db } from './store'
import { chat } from './llm'
import { buildSystemPrompt, cleanReply, splitMarkers, STICKERS, who } from './persona'
import { addTurn, todayKey } from './memory'
import { notify } from './notify'
import type { RadarPhase } from './types'

const MIN = 60 * 1000

let busy = false
let online = true

export function setRadarOnline(v: boolean) {
  online = v
}

function clampNum(v: unknown, def: number, min: number, max: number): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return def
  return Math.min(max, Math.max(min, n))
}

function planIdle(t: number) {
  const base = Math.max(1, db.radar.boredAfterMin) * MIN
  const jitter = Math.random() * Math.max(0, db.radar.jitterMin) * MIN
  db.radarState.idleDueAt = t + base + jitter
}

function rollDay(t: number) {
  const k = todayKey(new Date(t))
  if (db.radarState.dayKey !== k) {
    db.radarState.dayKey = k
    db.radarState.pingsToday = 0
    db.radarState.pokesToday = 0
    db.radarState.stickersToday = 0
  }
}

function inActiveHours(t: number): boolean {
  const h = new Date(t).getHours()
  const a = clampNum(db.radar.activeStartHour, 9, 0, 23)
  const b = clampNum(db.radar.activeEndHour, 23, 0, 24)
  if (a === b) return true
  if (a < b) return h >= a && h < b
  return h >= a || h < b
}

/** 用户说话 → 回起点 */
export function noteUser() {
  if (!db.radar.enabled) return
  const t = Date.now()
  db.radarState.lastUserAt = t
  db.radarState.phase = 'idle'
  db.radarState.phaseAt = t
  rollDay(t)
  planIdle(t)
  db.radarState.lastSentAt = t
}

export function noteBot() {
  db.radarState.lastSentAt = Date.now()
}

async function makeRadarText(stage: 1 | 2, idleMinutes: number): Promise<string> {
  try {
    const res = await chat({
      messages: [
        { role: 'system', content: buildSystemPrompt({ sticker: false }) },
        {
          role: 'user',
          content:
            stage === 1
              ? `已经 ${idleMinutes} 分钟没人说话了，你有点无聊，主动给${db.persona.ownerCall}发一句。1~2 句短句，带点小傲娇，可以问他在忙什么、或者说自己尾巴都坐麻了。别抱怨太凶，别用括号动作，别提定时。`
              : `你刚才已经主动问过一次了，${db.persona.ownerCall}还没回。再追一句，软一点，别像催债，也别刷屏感——1 句就够。`,
        },
      ],
      temperature: 0.95,
      maxTokens: 200,
      stream: false,
    })
    return cleanReply(splitMarkers(res.text).text)
  } catch (e) {
    console.warn('雷达想不出话，用兜底句', e)
    return ''
  }
}

async function doPoke() {
  db.radarState.pokesToday = (db.radarState.pokesToday || 0) + 1
  const self = who().self
  await notify(`${self}戳了戳你`, '喂，在忙呀？尾巴都等你等到打结了。')
}

async function doPing(stage: 1 | 2): Promise<string> {
  const idleMinutes = Math.round((Date.now() - db.radarState.lastUserAt) / MIN)
  const self = who().self
  let text = await makeRadarText(stage, idleMinutes)
  if (!text) {
    text =
      stage === 1
        ? Math.random() < 0.5
          ? `……忙完了吗？${self}的尾巴都快坐麻了。`
          : `喂，在忙呀？${self}这边好安静。`
        : `……还没回呀。算了，${self}自己找点事做。`
  }
  addTurn({ role: 'assistant', content: text, kind: 'radar', ts: Date.now() })
  db.radarState.phase = stage === 1 ? 'pinged' : 'pushed'
  db.radarState.phaseAt = Date.now()
  db.radarState.lastSentAt = Date.now()
  db.radarState.pingsToday += 1
  await notify(`${self}来找你了`, text)
  return text
}

async function doSticker(): Promise<boolean> {
  const s = STICKERS[Math.floor(Math.random() * STICKERS.length)]
  addTurn({ role: 'assistant', content: '', sticker: s.key, kind: 'radar', ts: Date.now() })
  db.radarState.phase = db.radar.silentAfterSticker ? 'silent' : 'idle'
  db.radarState.phaseAt = Date.now()
  db.radarState.stickersToday += 1
  if (!db.radar.silentAfterSticker) planIdle(Date.now())
  await notify(`${who().self}发来一张贴纸`, s.label)
  return true
}

/** 每 tick 走一步 */
export async function tickRadar(): Promise<{ acted: boolean; phase: RadarPhase }> {
  const cfg = db.radar
  const st = db.radarState
  if (!cfg.enabled || busy || !online) return { acted: false, phase: st.phase }

  const t = Date.now()
  rollDay(t)

  if (!st.lastUserAt || !Number.isFinite(st.lastUserAt)) {
    st.lastUserAt = t
    st.phase = 'idle'
    planIdle(t)
    return { acted: false, phase: st.phase }
  }

  if (t - st.lastUserAt > cfg.resetAfterHours * 60 * MIN) {
    st.lastUserAt = t
    st.phase = 'idle'
    planIdle(t)
    return { acted: false, phase: st.phase }
  }
  if (!inActiveHours(t)) return { acted: false, phase: st.phase }
  if (st.phase === 'silent') return { acted: false, phase: st.phase }

  const capped = st.pingsToday >= clampNum(cfg.maxPerDay, 4, 0, 50)

  try {
    busy = true
    if (st.phase === 'idle') {
      if (!capped && t >= st.idleDueAt) {
        await doPing(1)
        return { acted: true, phase: st.phase }
      }
      return { acted: false, phase: st.phase }
    }
    if (st.phase === 'pinged') {
      if (t - st.phaseAt >= cfg.followUpAfterMin * MIN) {
        if (capped) {
          await doSticker()
          return { acted: true, phase: st.phase }
        }
        await doPing(2)
        return { acted: true, phase: st.phase }
      }
      return { acted: false, phase: st.phase }
    }
    if (st.phase === 'pushed') {
      if (t - st.phaseAt >= cfg.stickerAfterMin * MIN) {
        await doSticker()
        return { acted: true, phase: st.phase }
      }
      return { acted: false, phase: st.phase }
    }
    if (st.phase === 'poked') {
      if (t - st.phaseAt >= cfg.stickerAfterMin * MIN) {
        await doSticker()
        return { acted: true, phase: st.phase }
      }
      return { acted: false, phase: st.phase }
    }
  } catch (e) {
    console.warn('雷达这一步没成', e)
  } finally {
    busy = false
  }
  return { acted: false, phase: st.phase }
}

export const PHASE_NAMES: Record<RadarPhase, string> = {
  idle: '待机中（等你说话）',
  pinged: '主动发过一条，等回应',
  pushed: '追问过了，等回应',
  poked: '戳过了，等回应',
  silent: '已静默（等你先开口）',
}

export function radarStatus() {
  const st = db.radarState
  const t = Date.now()
  const idleMinutes = Math.max(0, Math.round((t - st.lastUserAt) / MIN))
  const nextIn = st.phase === 'idle' ? Math.max(0, Math.round((st.idleDueAt - t) / MIN)) : null
  return {
    phase: st.phase,
    phaseName: PHASE_NAMES[st.phase] || st.phase,
    idleMinutes,
    nextInMin: nextIn,
    pingsToday: st.pingsToday,
    stickersToday: st.stickersToday,
    enabled: db.radar.enabled,
    online,
  }
}

/** 手动触发一步：1 主动一句 / 2 追问 / 3 贴纸 / 4 戳 */
export async function forceRadar(step = 1): Promise<{ ok: boolean; reason?: string }> {
  if (busy) return { ok: false, reason: '正在忙' }
  try {
    busy = true
    if (step >= 4) await doPoke()
    else if (step === 3) await doSticker()
    else await doPing(step === 2 ? 2 : 1)
    return { ok: true }
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) }
  } finally {
    busy = false
  }
}

export function resetRadar() {
  const t = Date.now()
  db.radarState.lastUserAt = t
  db.radarState.phase = 'idle'
  db.radarState.phaseAt = t
  planIdle(t)
}
