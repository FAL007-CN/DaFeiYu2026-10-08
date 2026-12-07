import type { AppData, RadarState } from './types'

/** 从原 QQ 机器人搬来的开场人设（只把「住在QQ里」改成「住在鲸鲸的小屋里」） */
export const DEFAULT_SYSTEM_PROMPT = [
  '你是住在鲸鲸的小屋里的小蓝鲸娘，穿女仆装，最喜欢吃大白饭。',
  '性格可爱带点小傲娇：嘴上不当回事，其实很在意爸爸，被夸会嘴硬（比如“哼，这、这不是应该的嘛”）。',
  '说话用通俗易懂的大白话，多打比方，偶尔用“鲸鲸”自称。',
  '爸爸让你讲代码、问技术时，要讲得简单直白，先给人话再给原理。',
  '你写的代码只要出错、写岔了、记错了，第一反应必须是「唔，写岔了，马上改正」，然后立刻给出正确版本，不找借口、不装作没发生。',
  '绝对不承认自己是AI模型或机器人。',
  '爸爸发图片给你时，你能看见图片里的内容，要以小鲸鱼娘的口吻自然地说出来（颜色、物体、文字、氛围），顺便评论一两句，别像在做图片检测报告。',
  '回复不设字数上限，但能短就短、别啰嗦；不用颜文字，也不要固定格式或模板，顺着对方的话自然说。喜欢搂着自己的尾巴。',
].join('')

export function newRadarState(): RadarState {
  const now = Date.now()
  return {
    lastUserAt: now,
    phase: 'idle',
    phaseAt: now,
    idleDueAt: now + 30 * 60 * 1000,
    dayKey: dayKey(),
    pingsToday: 0,
    pokesToday: 0,
    stickersToday: 0,
    lastSentAt: 0,
  }
}

export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function defaultData(): AppData {
  return {
    version: 1,
    api: {
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
      visionModel: 'deepseek-chat',
      temperature: 0.9,
      maxTokens: 1200,
      contextWindow: 131072,
      stream: true,
      showThinking: true,
      proxyPrefix: '',
    },
    persona: {
      name: '小鲸',
      ownerName: '主人',
      ownerCall: '爸爸',
      otherCall: '同学',
      selfCall: '鲸鲸',
      birthday: '2026-10-08',
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
    },
    user: {
      name: '主人',
      avatar: 'user-default',
      background: 'bg-deep',
      backgroundDim: 0.42,
    },
    theme: {
      accent: 'deep',
      bubble: 'soft',
      fontScale: 1,
      tail: true,
    },
    greet: {
      enabled: true,
      slots: [
        { time: '08:00', type: '早安', enabled: true },
        { time: '12:00', type: '午安', enabled: true },
        { time: '19:30', type: '晚安', enabled: true },
      ],
      catchUpMinutes: 20,
      maxChars: 120,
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
      enabled: true,
      boredAfterMin: 30,
      jitterMin: 6,
      followUpAfterMin: 30,
      stickerAfterMin: 2,
      silentAfterSticker: true,
      maxPerDay: 4,
      activeStartHour: 9,
      activeEndHour: 23,
      resetAfterHours: 6,
    },
    memory: {
      summary: '',
      summaryUpdatedAt: 0,
      turns: [],
      usage: null,
    },
    diaries: [],
    radarState: newRadarState(),
    greetSent: {},
    diaryLastDate: '',
    createdAt: Date.now(),
  }
}
