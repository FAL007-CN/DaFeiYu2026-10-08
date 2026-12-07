/** 全局数据类型 */

export interface ApiConfig {
  /** OpenAI 兼容根地址，例如 https://api.deepseek.com/v1 */
  baseUrl: string
  apiKey: string
  /** 文本模型 */
  model: string
  /** 视觉模型（带图时使用，留空则沿用文本模型） */
  visionModel: string
  temperature: number
  maxTokens: number
  contextWindow: number
  /** 浏览器端优先尝试流式输出 */
  stream: boolean
  /** 展示模型思考过程 */
  showThinking: boolean
  /** 浏览器端 CORS 代理前缀，例如 http://127.0.0.1:8787/ */
  proxyPrefix: string
}

export interface PersonaConfig {
  name: string
  ownerName: string
  /** 她怎么称呼你 */
  ownerCall: string
  /** 怎么称呼别人（预留） */
  otherCall: string
  /** 自称 */
  selfCall: string
  birthday: string
  systemPrompt: string
}

export interface UserConfig {
  name: string
  /** 头像，内置 key 或 dataURL */
  avatar: string
  /** 聊天背景，内置 key 或 dataURL */
  background: string
  backgroundDim: number
}

export interface ThemeConfig {
  accent: 'deep' | 'sakura'
  bubble: 'soft' | 'glass'
  fontScale: number
  /** 气泡显示小鲸鱼尾巴装饰 */
  tail: boolean
}

export interface GreetSlot {
  time: string
  type: string
  enabled: boolean
}

export interface GreetConfig {
  enabled: boolean
  slots: GreetSlot[]
  catchUpMinutes: number
  maxChars: number
  notify: boolean
}

export interface DiaryConfig {
  enabled: boolean
  time: string
  catchUpMinutes: number
  /** 生成后是否作为一条消息进聊天 */
  autoChat: boolean
  notify: boolean
}

export interface RadarConfig {
  enabled: boolean
  boredAfterMin: number
  jitterMin: number
  followUpAfterMin: number
  stickerAfterMin: number
  silentAfterSticker: boolean
  maxPerDay: number
  activeStartHour: number
  activeEndHour: number
  resetAfterHours: number
}

export type MessageKind = 'normal' | 'greeting' | 'radar' | 'diary' | 'system'

export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  ts: number
  kind: MessageKind
  /** 内置贴纸 key */
  sticker?: string
  /** 用户发的图片 dataURL */
  image?: string
}

export interface UsageInfo {
  prompt_tokens?: number
  completion_tokens?: number
  total_tokens?: number
}

export interface MemoryState {
  summary: string
  summaryUpdatedAt: number
  turns: ChatTurn[]
  usage: UsageInfo | null
}

export interface DiaryStats {
  userMessages: number
  botMessages: number
  radarPings: number
  greetings: number
}

export interface DiaryEntry {
  date: string
  content: string
  stats: DiaryStats
  createdAt: number
  source: 'auto' | 'manual'
}

export type RadarPhase = 'idle' | 'pinged' | 'pushed' | 'poked' | 'silent'

export interface RadarState {
  lastUserAt: number
  phase: RadarPhase
  phaseAt: number
  idleDueAt: number
  dayKey: string
  pingsToday: number
  pokesToday: number
  stickersToday: number
  lastSentAt: number
}

export interface AppData {
  version: number
  api: ApiConfig
  persona: PersonaConfig
  user: UserConfig
  theme: ThemeConfig
  greet: GreetConfig
  diary: DiaryConfig
  radar: RadarConfig
  memory: MemoryState
  diaries: DiaryEntry[]
  radarState: RadarState
  /** 每个问候时段今天是否已发：time -> YYYY-MM-DD */
  greetSent: Record<string, string>
  /** 最近一次自动写日记的日期 */
  diaryLastDate: string
  createdAt: number
}
