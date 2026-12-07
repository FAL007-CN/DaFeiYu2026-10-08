import { reactive } from 'vue'
import { checkDiary } from './diary'
import { checkGreetings } from './greet'
import { setRadarOnline, tickRadar } from './radar'
import { ensureNotifyPermission } from './notify'

export type PresenceMode = 'online' | 'away' | 'offline'

export const presence = reactive<{
  mode: PresenceMode
  since: number
  lastTickAt: number
  tickCount: number
}>({
  mode: 'online',
  since: Date.now(),
  lastTickAt: 0,
  tickCount: 0,
})

let timer: number | undefined
let started = false
let diaryBusy = false

function applyMode(mode: PresenceMode) {
  if (presence.mode === mode) return
  presence.mode = mode
  presence.since = Date.now()
  setRadarOnline(mode !== 'offline')
}

function onVisibility() {
  applyMode(document.visibilityState === 'visible' ? 'online' : 'away')
}

function hookNativeAppState() {
  const cap = (window as any).Capacitor
  const App = cap && cap.Plugins && cap.Plugins.App
  if (App && typeof App.addListener === 'function') {
    try {
      App.addListener('appStateChange', (state: any) => {
        applyMode(state && state.isActive ? 'online' : 'away')
      })
    } catch {
      // 没有 App 插件就靠 visibility
    }
  }
}

async function tick() {
  presence.lastTickAt = Date.now()
  presence.tickCount += 1
  try {
    if (!diaryBusy) {
      diaryBusy = true
      await checkDiary()
      diaryBusy = false
    }
  } catch (e) {
    diaryBusy = false
    console.warn('日记检查失败', e)
  }
  try {
    await checkGreetings()
  } catch (e) {
    console.warn('问候检查失败', e)
  }
  try {
    await tickRadar()
  } catch (e) {
    console.warn('雷达检查失败', e)
  }
}

export function startScheduler() {
  if (started) return
  started = true
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('focus', () => applyMode('online'))
  window.addEventListener('blur', () => applyMode('away'))
  hookNativeAppState()
  onVisibility()
  setRadarOnline(presence.mode !== 'offline')
  timer = window.setInterval(() => {
    tick().catch(() => {})
  }, 20000)
  // 启动时补一次
  setTimeout(() => {
    tick().catch(() => {})
  }, 2500)
}

export function stopScheduler() {
  if (timer) window.clearInterval(timer)
  timer = undefined
  started = false
}

export async function askNotifyPermission(): Promise<boolean> {
  return ensureNotifyPermission()
}
