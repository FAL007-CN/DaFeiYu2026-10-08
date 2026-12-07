import { db } from './store'
import type { UsageInfo } from './types'

/** 是否运行在 Capacitor 原生壳里 */
export function isNative(): boolean {
  const cap = (window as any).Capacitor
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform())
}

function joinUrl(base: string, path: string): string {
  const b = String(base || '').trim().replace(/\/+$/, '')
  if (!b) return path
  if (b.endsWith(path)) return b
  return b + path
}

/** 清洗 Key：按「去引号 → 去 Bearer → 去空白」的顺序，防止 "Bearer sk-xxx" 这种整段贴进来 */
export function normalizeKey(raw: string): string {
  let s = String(raw || '').trim()
  s = s.replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '').trim()
  s = s.replace(/^Bearer\s+/i, '').trim()
  s = s.replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '').trim()
  return s.replace(/\s+/g, '')
}

/** 清洗 Base URL：补 /v1，去掉重复的 /chat/completions */
export function normalizeBase(raw: string): string {
  let b = String(raw || '').trim().replace(/\/+$/, '')
  if (!b) return ''
  b = b.replace(/\/chat\/completions$/i, '')
  // 只填了域名（或路径里没有版本号）时，按 OpenAI 习惯补 /v1
  if (!/\/v\d/i.test(b)) b += '/v1'
  return b
}

function endpoint(path: string): string {
  const base = normalizeBase(db.api.baseUrl)
  let url = joinUrl(base, path)
  const proxy = String(db.api.proxyPrefix || '').trim()
  if (proxy && !isNative()) {
    // 代理规则：把目标地址原样接在后面，例如 http://127.0.0.1:8787/https://api.deepseek.com/v1/...
    url = proxy.replace(/\/+$/, '') + '/' + url.replace(/^https?:\/\//, '')
  }
  return url
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  const key = normalizeKey(db.api.apiKey)
  if (key) h.Authorization = 'Bearer ' + key
  return h
}

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant'
  content: string | Array<Record<string, any>>
}

export interface ChatOptions {
  messages: ChatMsg[]
  model?: string
  temperature?: number
  maxTokens?: number
  stream?: boolean
  onDelta?: (text: string) => void
  onReasoning?: (text: string) => void
  signal?: AbortSignal
}

export interface ChatResult {
  text: string
  reasoning: string
  usage: UsageInfo | null
}

export class LlmError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

function friendlyError(status: number, body: string): string {
  const brief = body.replace(/\s+/g, ' ').slice(0, 220)
  if (status === 401) return 'API Key 不对或没生效（401），去小屋检查一下 Key。'
  if (status === 402) return '账户余额不足（402），去平台充点钱再来。'
  if (status === 403) return '这个 Key 没权限调用该模型（403）。'
  if (status === 404) return '地址或模型名不对（404），检查 Base URL 和模型名。'
  if (status === 429) return '请求太频繁或额度用完了（429），缓一会儿再试。'
  if (status >= 500) return '模型服务那边出错了（' + status + '），等一下再试。'
  return '请求失败（' + status + '）：' + brief
}

async function nativePost(url: string, body: any, timeoutMs: number): Promise<any> {
  const cap = (window as any).Capacitor
  const res = await cap.Plugins.CapacitorHttp.request({
    url,
    method: 'POST',
    headers: headers(),
    data: body,
    readTimeout: timeoutMs,
    connectTimeout: 20000,
    responseType: 'json',
  })
  if (res.status < 200 || res.status >= 300) {
    const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data || {})
    throw new LlmError(friendlyError(res.status, text), res.status)
  }
  return typeof res.data === 'string' ? JSON.parse(res.data) : res.data
}

async function browserPost(url: string, body: any, timeoutMs: number, signal?: AbortSignal): Promise<any> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true })
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!resp.ok) {
      const text = await resp.text()
      throw new LlmError(friendlyError(resp.status, text), resp.status)
    }
    return await resp.json()
  } catch (e: any) {
    if (e && e.name === 'AbortError') throw new LlmError('请求超时了，网络或模型太慢。')
    if (e instanceof LlmError) throw e
    if (e instanceof TypeError) {
      throw new LlmError('连不上接口。浏览器版常见原因是跨域（CORS）被拦，Android 版不受影响；可在小屋填代理地址。')
    }
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/** 浏览器端流式请求 */
async function browserStream(
  url: string,
  body: any,
  timeoutMs: number,
  onDelta: (text: string) => void,
  onReasoning: (text: string) => void,
  signal?: AbortSignal,
): Promise<ChatResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true })
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!resp.ok) {
      const text = await resp.text()
      throw new LlmError(friendlyError(resp.status, text), resp.status)
    }
    if (!resp.body) throw new LlmError('这个环境不支持流式读取，已自动改用普通请求。')

    const reader = resp.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let text = ''
    let reasoning = ''
    let usage: UsageInfo | null = null

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim()
        buffer = buffer.slice(idx + 1)
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const chunk = JSON.parse(payload)
          if (chunk.usage) usage = chunk.usage
          const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta
          if (!delta) continue
          if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
            reasoning += delta.reasoning_content
            onReasoning(delta.reasoning_content)
          }
          if (typeof delta.reasoning === 'string' && delta.reasoning) {
            reasoning += delta.reasoning
            onReasoning(delta.reasoning)
          }
          if (typeof delta.content === 'string' && delta.content) {
            text += delta.content
            onDelta(delta.content)
          }
        } catch {
          // 半截 JSON 或心跳，跳过
        }
      }
    }
    return { text, reasoning, usage }
  } catch (e: any) {
    if (e && e.name === 'AbortError') throw new LlmError('请求超时了，网络或模型太慢。')
    if (e instanceof LlmError) throw e
    if (e instanceof TypeError) {
      throw new LlmError('连不上接口。浏览器版常见原因是跨域（CORS）被拦，Android 版不受影响；可在小屋填代理地址。')
    }
    throw e
  } finally {
    clearTimeout(timer)
  }
}

function pickContent(content: any): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && part.type === 'text' ? String(part.text || '') : ''))
      .join('')
  }
  return ''
}

/** 主入口：一次对话 */
export async function chat(opts: ChatOptions): Promise<ChatResult> {
  if (!normalizeKey(db.api.apiKey)) throw new LlmError('还没填 API Key，先去小屋 → 接口里填上，再点测试连接。')
  if (!normalizeBase(db.api.baseUrl)) throw new LlmError('还没填 Base URL，先去小屋配置。')

  const useVision = opts.messages.some((m) => Array.isArray(m.content))
  const model = opts.model || (useVision && db.api.visionModel ? db.api.visionModel : db.api.model)
  const body: any = {
    model,
    messages: opts.messages,
    temperature: opts.temperature ?? db.api.temperature,
    max_tokens: opts.maxTokens ?? db.api.maxTokens,
    stream: false,
  }
  const wantStream = (opts.stream ?? db.api.stream) && !isNative()
  if (wantStream) body.stream = true

  const url = endpoint('/chat/completions')
  const timeoutMs = 120000

  if (isNative()) {
    const data = await nativePost(url, body, timeoutMs)
    const choice = data && data.choices && data.choices[0]
    const msg = choice && choice.message ? choice.message : {}
    return {
      text: String(pickContent(msg.content) || '').trim(),
      reasoning: String(msg.reasoning_content || msg.reasoning || '').trim(),
      usage: data && data.usage ? data.usage : null,
    }
  }

  if (wantStream) {
    const result = await browserStream(
      url,
      body,
      timeoutMs,
      opts.onDelta || (() => {}),
      opts.onReasoning || (() => {}),
      opts.signal,
    )
    // 极少数代理会把流式响应吞掉，回退一次普通请求
    if (!result.text && !result.reasoning) {
      const fallback = await browserPost(url, { ...body, stream: false }, timeoutMs, opts.signal)
      const choice = fallback && fallback.choices && fallback.choices[0]
      const msg = choice && choice.message ? choice.message : {}
      const text = String(pickContent(msg.content) || '').trim()
      if (text && opts.onDelta) opts.onDelta(text)
      return { text, reasoning: String(msg.reasoning_content || '').trim(), usage: fallback.usage || null }
    }
    return result
  }

  const data = await browserPost(url, { ...body, stream: false }, timeoutMs, opts.signal)
  const choice = data && data.choices && data.choices[0]
  const msg = choice && choice.message ? choice.message : {}
  const text = String(pickContent(msg.content) || '').trim()
  if (text && opts.onDelta) opts.onDelta(text)
  return {
    text,
    reasoning: String(msg.reasoning_content || msg.reasoning || '').trim(),
    usage: data && data.usage ? data.usage : null,
  }
}

/** 拉模型列表 */
export async function listModels(): Promise<string[]> {
  const url = endpoint('/models')
  if (isNative()) {
    const cap = (window as any).Capacitor
    const res = await cap.Plugins.CapacitorHttp.request({
      url,
      method: 'GET',
      headers: headers(),
      responseType: 'json',
      connectTimeout: 15000,
      readTimeout: 20000,
    })
    if (res.status < 200 || res.status >= 300) throw new LlmError(friendlyError(res.status, JSON.stringify(res.data)))
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    return (data?.data || []).map((m: any) => m.id).filter(Boolean)
  }
  const resp = await fetch(url, { headers: headers() })
  if (!resp.ok) throw new LlmError(friendlyError(resp.status, await resp.text()))
  const data = await resp.json()
  return (data?.data || []).map((m: any) => m.id).filter(Boolean)
}

/** DeepSeek 余额（其他厂商会 404，静默处理） */
export async function fetchBalance(): Promise<{ total: string; currency: string } | null> {
  const base = db.api.baseUrl.trim().replace(/\/+$/, '')
  if (!/deepseek\.com/i.test(base)) return null
  const root = base.replace(/\/v1$/, '')
  const url = root + '/user/balance'
  if (isNative()) {
    const cap = (window as any).Capacitor
    const res = await cap.Plugins.CapacitorHttp.request({
      url,
      method: 'GET',
      headers: headers(),
      responseType: 'json',
      connectTimeout: 15000,
      readTimeout: 20000,
    })
    if (res.status !== 200) return null
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    const b = data?.balance_infos?.[0]
    return b ? { total: String(b.total_balance), currency: String(b.currency) } : null
  }
  const resp = await fetch(url, { headers: headers() })
  if (!resp.ok) return null
  const data = await resp.json()
  const b = data?.balance_infos?.[0]
  return b ? { total: String(b.total_balance), currency: String(b.currency) } : null
}
