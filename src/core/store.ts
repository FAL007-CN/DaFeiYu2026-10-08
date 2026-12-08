import { reactive, watch } from 'vue'
import { defaultData } from './defaults'
import type { AppData } from './types'

const STORAGE_KEY = 'jingjing-house.data.v1'

export const db = reactive<AppData>(defaultData())

let ready = false
let saveTimer: number | undefined
let lastSaveError = ''

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

/** 把补丁深合并进目标（数组整体替换，对象逐层合并） */
function assignDeep(target: any, src: any) {
  if (!isPlainObject(target) || !isPlainObject(src)) return
  for (const key of Object.keys(src)) {
    const val = (src as any)[key]
    if (isPlainObject(val) && isPlainObject(target[key])) {
      assignDeep(target[key], val)
    } else if (val !== undefined) {
      target[key] = val
    }
  }
}

export function loadLocal(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return false
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return false
    assignDeep(db, parsed)
    return true
  } catch (e) {
    console.warn('本地数据读取失败，先用默认值', e)
    return false
  }
}

export function saveNow() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
    lastSaveError = ''
  } catch (e) {
    lastSaveError = e instanceof Error ? e.message : String(e)
    console.warn('保存失败（可能是图片太大）', e)
  }
}

export function getSaveError() {
  return lastSaveError
}

/** 启动时调用一次：读本地，没有就拉 seed */
export async function initStore(): Promise<{ seeded: boolean }> {
  if (ready) return { seeded: false }
  ready = true
  const hasLocal = loadLocal()
  let seeded = false
  if (!hasLocal) {
    seeded = await importSeed()
  }
  if (!hasLocal && !seeded) {
    db.createdAt = Date.now()
  }
  watch(
    db,
    () => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(saveNow, 150)
    },
    { deep: true },
  )
  saveNow()
  window.addEventListener('pagehide', saveNow)
  window.addEventListener('beforeunload', saveNow)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow()
  })
  return { seeded }
}

/** 把一份 seed 文档写进本地数据（人设 / 记忆 / 日记 / 定时） */
export function applySeed(seed: any): boolean {
  if (!seed || typeof seed !== 'object') return false
  if (seed.persona) assignDeep(db.persona, seed.persona)
  if (seed.memory) {
    if (typeof seed.memory.summary === 'string') db.memory.summary = seed.memory.summary
    if (Array.isArray(seed.memory.turns)) {
      db.memory.turns = seed.memory.turns.map((t: any, i: number) => ({
        id: 'seed-' + i,
        role: t.role === 'user' ? 'user' : 'assistant',
        content: String(t.content || ''),
        ts: Number(t.ts) || Date.now() - (seed.memory.turns.length - i) * 60000,
        kind: 'normal',
      }))
      db.memory.summaryUpdatedAt = Date.now()
    }
  }
  if (Array.isArray(seed.diaries)) db.diaries = seed.diaries
  if (seed.greet) assignDeep(db.greet, seed.greet)
  if (seed.diary) assignDeep(db.diary, seed.diary)
  if (seed.radar) assignDeep(db.radar, seed.radar)
  if (seed.user) assignDeep(db.user, seed.user)
  db.diaryLastDate = ''
  saveNow()
  return true
}

/** 首次启动导入原机器人的人设 / 记忆 / 日记 / 定时设置 */
export async function importSeed(): Promise<boolean> {
  try {
    const pick = async () => {
      for (const name of ['seed/seed.json', 'seed/seed.example.json']) {
        try {
          const resp = await fetch(new URL(name, document.baseURI).toString(), { cache: 'no-cache' })
          if (!resp.ok) continue
          const data = await resp.json()
          if (data && typeof data === 'object') return data
        } catch {
          // 这个路径拿到的不是 JSON（开发服务器会回 index.html），换下一个
        }
      }
      return null
    }
    const seed = await pick()
    if (!seed) return false
    return applySeed(seed)
  } catch (e) {
    console.warn('导入 seed 失败（可稍后在设置里手动导入）', e)
    return false
  }
}

/** 清空全部数据（保留 seed 可再导） */
export function clearAllData() {
  localStorage.removeItem(STORAGE_KEY)
  const fresh = defaultData()
  assignDeep(db, fresh)
  db.memory.turns = []
  db.memory.summary = ''
  db.diaries = []
  db.createdAt = Date.now()
  saveNow()
}

/** 导出备份 JSON */
export function exportBackup(): string {
  return JSON.stringify(
    {
      app: 'jingjing-house',
      version: db.version,
      exportedAt: new Date().toISOString(),
      data: db,
    },
    null,
    2,
  )
}

/** 从备份 JSON 恢复 */
export function restoreBackup(json: string): boolean {
  try {
    const parsed = JSON.parse(json)
    const data = parsed && parsed.data ? parsed.data : parsed
    if (!data || typeof data !== 'object' || !data.persona) return false
    assignDeep(db, data)
    saveNow()
    return true
  } catch {
    return false
  }
}

/* ---------------- 草稿 ----------------
 * 聊天输入框的草稿单独存一个 key：主数据每次改动都会全量 JSON.stringify
 *（里面可能有 base64 背景图），逐字写主库会很卡。
 */
const DRAFT_KEY = 'jingjing-house.draft.v1'
let draftTimer: number | undefined

export interface DraftState {
  text: string
  image: string
  ts: number
}

export function loadDraft(): DraftState | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object') return null
    const text = typeof d.text === 'string' ? d.text : ''
    const image = typeof d.image === 'string' ? d.image : ''
    if (!text.trim() && !image) return null
    return { text, image, ts: Number(d.ts) || 0 }
  } catch {
    return null
  }
}

/** 立即落盘（页面隐藏 / 卸载时用） */
export function flushDraft(draft: { text: string; image?: string }) {
  if (draftTimer) window.clearTimeout(draftTimer)
  try {
    if (!draft.text.trim() && !draft.image) {
      localStorage.removeItem(DRAFT_KEY)
      return
    }
    // 图片太大就不存，免得把本地存储写爆
    const image = draft.image && draft.image.length < 900000 ? draft.image : ''
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ text: draft.text, image, ts: Date.now() }))
  } catch (e) {
    console.warn('草稿保存失败', e)
  }
}

/** 输入过程中调用，短防抖避免每敲一下都写 */
export function saveDraft(draft: { text: string; image?: string }) {
  if (draftTimer) window.clearTimeout(draftTimer)
  draftTimer = window.setTimeout(() => flushDraft(draft), 200)
}

export function clearDraft() {
  if (draftTimer) window.clearTimeout(draftTimer)
  localStorage.removeItem(DRAFT_KEY)
}
