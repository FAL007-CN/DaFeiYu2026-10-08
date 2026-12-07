/** 本地通知：浏览器用 Notification，Android 用 Capacitor LocalNotifications */

let webPermissionAsked = false

function nativePlugin(): any | null {
  const cap = (window as any).Capacitor
  const p = cap && cap.Plugins && cap.Plugins.LocalNotifications
  return p || null
}

export async function ensureNotifyPermission(): Promise<boolean> {
  const native = nativePlugin()
  if (native) {
    try {
      let perm = await native.checkPermissions()
      if (perm.display !== 'granted') perm = await native.requestPermissions()
      return perm.display === 'granted'
    } catch {
      return false
    }
  }
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  if (webPermissionAsked) return false
  webPermissionAsked = true
  try {
    const r = await Notification.requestPermission()
    return r === 'granted'
  } catch {
    return false
  }
}

export async function notify(title: string, body: string, tag = 'jingjing'): Promise<void> {
  const native = nativePlugin()
  if (native) {
    try {
      await native.schedule({
        notifications: [
          {
            id: Math.floor(Math.random() * 100000),
            title,
            body,
            smallIcon: 'ic_stat_whale',
            schedule: { at: new Date(Date.now() + 400) },
          },
        ],
      })
      return
    } catch (e) {
      console.warn('原生通知失败，退回网页通知', e)
    }
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, tag })
  } catch {
    // 部分浏览器（Android Chrome）要求用 ServiceWorker，静默失败即可
  }
}

/** 预约若干天后的固定时间通知（Android 杀进程后的兜底问候） */
export async function scheduleDailyFallback(time: string, title: string, body: string): Promise<void> {
  const native = nativePlugin()
  if (!native) return
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return
  try {
    const at = new Date()
    at.setHours(h, m, 0, 0)
    if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1)
    await native.schedule({
      notifications: [
        {
          id: 70000 + h * 100 + m,
          title,
          body,
          smallIcon: 'ic_stat_whale',
          schedule: { at, repeats: true, every: 'day' },
        },
      ],
    })
  } catch (e) {
    console.warn('预约每日通知失败', e)
  }
}
