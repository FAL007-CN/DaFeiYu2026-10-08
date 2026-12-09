<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { db, clearDraft, flushDraft, loadDraft, saveDraft } from '../core/store'
import { chat, normalizeKey } from '../core/llm'
import { buildChatMessages, addTurn, maybeSummarize, memoryReply, clearMemory } from '../core/memory'
import { cleanReply, splitMarkers } from '../core/persona'
import { presence } from '../core/scheduler'
import { radarStatus, forceRadar, noteUser, resetRadar } from '../core/radar'
import { generateDiary } from '../core/diary'
import { fetchBalance } from '../core/llm'
import { assetUrl } from '../core/assets'
import { compressImage, dayLabel, formatTime } from '../core/image'
import { ensureNotifyPermission } from '../core/notify'
import MessageBubble from '../components/MessageBubble.vue'
import WhaleAvatar from '../components/WhaleAvatar.vue'

const router = useRouter()
const bodyRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLTextAreaElement | null>(null)
const fileRef = ref<HTMLInputElement | null>(null)

const text = ref('')
const attachedImage = ref('')
const sending = ref(false)
const streamingText = ref('')
const streamingReasoning = ref('')
const showPanel = ref(false)
const panelBusy = ref(false)
const nowTick = ref(Date.now())
const toast = ref('')

let timer: number | undefined

const turns = computed(() => db.memory.turns)
const status = computed(() => {
  nowTick.value
  return radarStatus()
})
const presenceText = computed(() => {
  if (presence.mode === 'online') return '在线'
  if (presence.mode === 'away') return '挂机'
  return '离线'
})
const bgStyle = computed(() => {
  const img = db.user.background ? assetUrl(db.user.background, 'bg') : ''
  const dim = Math.min(0.85, Math.max(0, db.user.backgroundDim))
  return {
    backgroundImage: img
      ? `linear-gradient(180deg, rgba(4,16,31,${dim + 0.12}), rgba(4,16,31,${dim}) 45%, rgba(4,16,31,${Math.min(0.92, dim + 0.2)})), url("${img}")`
      : 'radial-gradient(1200px 600px at 20% -10%, #17406f, #071628 70%)',
  }
})
const keyState = computed(() => { const raw = db.api.apiKey; if (!raw || !raw.trim()) return 'empty'; return normalizeKey(raw) ? 'ok' : 'bad' })
const hasKey = computed(() => keyState.value === 'ok')
const hasPersona = computed(() => !!String(db.persona.systemPrompt || '').trim())
const greetingHint = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 11) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function scrollToBottom(force = false) {
  nextTick(() => {
    const el = bodyRef.value
    if (!el) return
    el.scrollTop = el.scrollHeight + (force ? 0 : 0)
  })
}

watch([() => turns.value.length, sending, streamingText], () => scrollToBottom())

function clearInput() {
  text.value = ''
  if (inputRef.value) inputRef.value.value = ''
  clearDraft()
  autoGrow()
}

function onCompositionEnd(e: CompositionEvent) {
  text.value = (e.target as HTMLTextAreaElement).value
}

function autoGrow() {
  const el = inputRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(108, el.scrollHeight) + 'px'
}

function showToast(msg: string) {
  toast.value = msg
  window.setTimeout(() => (toast.value = ''), 2200)
}

/** 发送闸门：pointerdown / Enter / 快捷词三条路径都可能触发，只放行一条 */
let sendGate = false

async function handleSend() {
  if (sendGate || sending.value) return
  const raw = (String(inputRef.value?.value ?? '') || text.value).trim()
  if (!raw && !attachedImage.value) return
  sendGate = true
  try {
    await runSend(raw)
  } finally {
    sendGate = false
  }
}

async function runSend(raw: string) {
  // 本地小命令，不花 token
  if (!attachedImage.value && /^(写日记|\/日记)$/.test(raw)) {
    clearInput()
    sending.value = true
    try {
      await generateDiary({ manual: true, source: 'manual' })
      addTurn({ role: 'assistant', content: '日记写好啦，去日记页看看，鲸鲸把今天都记下来了。', kind: 'system', ts: Date.now() })
    } catch (e) {
      addTurn({ role: 'assistant', content: '唔，写岔了，马上改正——日记没写成：' + errText(e), kind: 'system', ts: Date.now() })
    } finally {
      sending.value = false
    }
    return
  }

  if (!attachedImage.value && /^(记忆|\/记忆|你记得什么)$/.test(raw)) {
    clearInput()
    addTurn({ role: 'assistant', content: memoryReply(), kind: 'system', ts: Date.now() })
    return
  }

  if (!attachedImage.value && /^(余额|\/余额)$/.test(raw)) {
    clearInput()
    sending.value = true
    try {
      const b = await fetchBalance()
      addTurn({
        role: 'assistant',
        content: b ? `账户里还剩 ${b.currency === 'CNY' ? '¥' : ''}${b.total}，够鲸鲸吃好一阵大白饭了。` : '这个接口查不了余额，鲸鲸也不知道还剩多少。',
        kind: 'system',
        ts: Date.now(),
      })
    } catch {
      addTurn({ role: 'assistant', content: '余额没查成，可能是 Key 或网络不乐意。', kind: 'system', ts: Date.now() })
    } finally {
      sending.value = false
    }
    return
  }

  if (!attachedImage.value && /^(主动|主动找我|来找我)$/.test(raw)) {
    clearInput()
    sending.value = true
    try {
      await forceRadar(1)
    } finally {
      sending.value = false
    }
    return
  }

  if (!attachedImage.value && /^(清空记忆|忘记前面)$/.test(raw)) {
    clearInput()
    clearMemory()
    resetRadar()
    addTurn({ role: 'assistant', content: '记忆的小本本撕掉啦，我们重新开始。', kind: 'system', ts: Date.now() })
    return
  }

  if (!hasKey.value) {
    showToast('先去小屋填 API Key')
    router.push('/settings')
    return
  }

  const image = attachedImage.value
  // 关键顺序：先按「当前历史」把请求体定下来，再把这句话写进记忆。
  // 反过来写会让这句话同时出现在历史末尾和最后一条 user 里，模型就会以为你发了两遍。
  const messages = buildChatMessages(raw, image || undefined, { excludeTail: true })
  clearInput()
  attachedImage.value = ''
  noteUser()
  addTurn({ role: 'user', content: raw || '（发来了一张图片）', image: image || undefined, kind: 'normal', ts: Date.now() })

  sending.value = true
  streamingText.value = ''
  streamingReasoning.value = ''
  scrollToBottom()

  try {
    const res = await chat({
      messages,
      onDelta: (d) => {
        streamingText.value += d
        scrollToBottom()
      },
      onReasoning: (r) => {
        streamingReasoning.value += r
      },
    })

    let cleaned = cleanReply(splitMarkers(res.text).text)
    const marker = splitMarkers(res.text)
    if (!cleaned && res.reasoning) {
      // 有些推理模型把正文写在思考里，救一下
      cleaned = cleanReply(res.reasoning).slice(0, 800)
    }
    if (!cleaned) throw new Error('模型返回了空内容')

    addTurn({
      role: 'assistant',
      content: cleaned,
      reasoning: res.reasoning || streamingReasoning.value || undefined,
      sticker: marker.sticker,
      kind: 'normal',
      ts: Date.now(),
    })
    if (res.usage) db.memory.usage = res.usage
    maybeSummarize().catch(() => {})
  } catch (e) {
    addTurn({ role: 'assistant', content: '唔，写岔了，马上改正——' + errText(e), kind: 'system', ts: Date.now() })
  } finally {
    sending.value = false
    streamingText.value = ''
    streamingReasoning.value = ''
    scrollToBottom(true)
  }
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message
  return String(e)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    handleSend()
  }
}

async function pickImage(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files && input.files[0]
  input.value = ''
  if (!file) return
  try {
    attachedImage.value = await compressImage(file)
    scrollToBottom()
  } catch {
    showToast('这张图读不出来')
  }
}

function quick(cmd: string) {
  text.value = cmd
  if (inputRef.value) inputRef.value.value = cmd
  handleSend()
}

async function manualRadar(step: number) {
  panelBusy.value = true
  try {
    const r = await forceRadar(step)
    if (!r.ok) showToast(r.reason || '没成')
  } finally {
    panelBusy.value = false
  }
}

function shouldShowDay(i: number) {
  if (i === 0) return true
  const prev = turns.value[i - 1]
  const cur = turns.value[i]
  return dayLabel(prev.ts) !== dayLabel(cur.ts)
}

/** 把当前输入框内容立刻写进草稿（页面隐藏、卸载、切后台时调用） */
function flushNow() {
  flushDraft({ text: String(inputRef.value?.value ?? '') || text.value, image: attachedImage.value })
}

function onVisibility() {
  if (document.visibilityState === 'hidden') flushNow()
}

watch([text, attachedImage], () => saveDraft({ text: text.value, image: attachedImage.value }))

onMounted(() => {
  timer = window.setInterval(() => (nowTick.value = Date.now()), 15000)

  // 恢复上次没发出去的草稿（切标签、刷新、被系统回收都不会丢）
  const draft = loadDraft()
  if (draft) {
    text.value = draft.text
    if (draft.image) attachedImage.value = draft.image
    nextTick(() => {
      if (inputRef.value) inputRef.value.value = draft.text
      autoGrow()
      scrollToBottom(true)
    })
  } else {
    scrollToBottom(true)
  }

  window.addEventListener('pagehide', flushNow)
  document.addEventListener('visibilitychange', onVisibility)
})

onUnmounted(() => {
  if (timer) window.clearInterval(timer)
  window.removeEventListener('pagehide', flushNow)
  document.removeEventListener('visibilitychange', onVisibility)
  flushNow()
})
</script>

<template>
  <div class="chat-page" :style="bgStyle">
    <header class="chat-head">
      <div class="head-main">
        <WhaleAvatar :size="40" ring />
        <div class="head-info">
          <div class="name-line">
            {{ db.persona.name }}
            <span class="mood">鲸鲸的小屋</span>
          </div>
          <button class="status-pill" @click="showPanel = !showPanel">
            <i class="pulse-dot" :style="{ background: presence.mode === 'online' ? 'var(--mint)' : presence.mode === 'away' ? '#ffd479' : '#7d90a8' }"></i>
            {{ presenceText }} · {{ status.phaseName }}
          </button>
        </div>
        <button class="icon-btn" title="小屋设置" @click="router.push('/settings')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
          </svg>
        </button>
      </div>

      <transition name="fade">
        <div v-if="showPanel" class="status-panel">
          <div class="panel-row">
            <div>
              <div class="panel-title">无聊雷达</div>
              <div class="faint">
                已 {{ status.idleMinutes }} 分钟没说话 · 今天主动 {{ status.pingsToday }} 次 · 贴纸 {{ status.stickersToday }} 张
              </div>
            </div>
            <span class="chip" :class="status.enabled ? 'mint' : ''">{{ status.enabled ? '开启' : '关闭' }}</span>
          </div>
          <div class="faint" v-if="status.nextInMin !== null">
            再没人说话，大约 {{ status.nextInMin }} 分钟后她会来找你。
          </div>
          <div class="panel-actions">
            <button class="btn sm" :disabled="panelBusy" @click="manualRadar(1)">让她说一句</button>
            <button class="btn sm" :disabled="panelBusy" @click="manualRadar(2)">追问一句</button>
            <button class="btn sm" :disabled="panelBusy" @click="manualRadar(3)">发张贴纸</button>
            <button class="btn sm ghost" @click="resetRadar(); showToast('雷达重新计时')">重新计时</button>
          </div>
          <button class="btn sm block ghost" style="margin-top: 8px" @click="ensureNotifyPermission().then((ok) => showToast(ok ? '通知开好啦' : '通知没开成'))">
            打开通知（早晚安、日记、她找你时提醒）
          </button>
        </div>
      </transition>
    </header>
    <div v-if="!showPanel" class="head-fade" aria-hidden="true"></div>

    <div ref="bodyRef" class="chat-body">
      <div v-if="!hasKey" class="key-tip" @click="router.push('/settings')">
        {{ keyState === 'bad' ? 'Key 里好像只有空格或符号，点这里重新填一下。' : '还没填 API Key，点这里去小屋配置，填完就能聊了。' }}
      </div>

      <div v-else-if="!hasPersona" class="key-tip soft" @click="router.push('/settings')">
        还没写人设呢。点这里去小屋写一段，她才会有自己的性格和说话方式。
      </div>

      <div v-if="!turns.length && !sending" class="welcome">
        <WhaleAvatar :size="76" ring />
        <h2>{{ greetingHint }}<template v-if="db.persona.ownerName">，{{ db.persona.ownerName }}</template></h2>
        <p class="muted">{{ db.persona.selfCall }}在小屋里等你，说句话吧。</p>
        <div class="welcome-actions">
          <button class="btn sm primary" @click="quick('在吗')">在吗</button>
          <button class="btn sm" @click="quick('今天过得怎么样')">今天怎么样</button>
          <button class="btn sm ghost" @click="quick('写日记')">写日记</button>
        </div>
      </div>

      <template v-for="(t, i) in turns" :key="t.id">
        <div v-if="shouldShowDay(i)" class="day-sep">
          <span>{{ dayLabel(t.ts) }}</span>
        </div>
        <MessageBubble :turn="t" @open-diary="router.push('/diary')" />
      </template>

      <div v-if="sending" class="msg assistant">
        <WhaleAvatar :size="34" src="whale-default" />
        <div class="wrap">
          <div class="bubble" :class="db.theme.bubble">
            <p v-if="streamingText" class="text">{{ streamingText }}</p>
            <span v-else class="typing">
              <i></i><i></i><i></i>
            </span>
            <div v-if="streamingReasoning" class="live-think">心里正想着：{{ streamingReasoning.slice(-90) }}</div>
          </div>
        </div>
      </div>

    </div>

    <footer class="composer">
      <div class="quick-row">
        <button class="chip" @click="quick('写日记')">写日记</button>
        <button class="chip" @click="quick('记忆')">记忆</button>
        <button class="chip" @click="quick('余额')">余额</button>
        <button class="chip pink" @click="quick('主动找我')">主动找我</button>
      </div>

      <div v-if="attachedImage" class="attach">
        <img :src="attachedImage" alt="待发送图片" />
        <button @click="attachedImage = ''">×</button>
      </div>

      <div class="input-bar">
        <button class="icon-btn" title="发图片" @click="fileRef?.click()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
            <circle cx="9" cy="10" r="1.6" />
            <path d="m4.5 17 4.7-4.6a2 2 0 0 1 2.7 0l2.4 2.3 1.6-1.5a2 2 0 0 1 2.7 0l2.4 2.4" />
          </svg>
        </button>
        <textarea
          ref="inputRef"
          v-model="text"
          class="chat-input"
          rows="1"
          :placeholder="`跟${db.persona.name}说点什么…`"
          @input="autoGrow" @compositionend="onCompositionEnd"
          @keydown="onKeydown"
        ></textarea>
        <button class="send-btn" :disabled="sending" @pointerdown.prevent="handleSend">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 12 20 4l-5.5 16-3.2-6.6L4 12Z" />
          </svg>
        </button>
      </div>
      <input ref="fileRef" type="file" accept="image/*" hidden @change="pickImage" />
    </footer>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.chat-page {
  position: relative;
  overflow: hidden;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background-size: cover;
  background-position: center 18%;
  background-repeat: no-repeat;
}

.chat-page::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(3, 12, 24, 0.78), rgba(3, 12, 24, 0) 26%),
    radial-gradient(120% 60% at 50% 0%, transparent 40%, rgba(3, 12, 24, 0.35) 100%);
}

.chat-head {
  position: relative;
  overflow: hidden;
  z-index: 3;
  padding: 9px 14px 7px;
  background: linear-gradient(180deg, rgba(6, 20, 38, 0.98), rgba(6, 20, 38, 0.88));
  border-bottom: 1px solid rgba(160, 198, 255, 0.12);
}

.chat-head::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 10px;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(7, 22, 40, 0), #071628 55%);
  z-index: 5;
}

.status-panel {
  position: relative;
  z-index: 6;
}

.head-main {
  display: flex;
  align-items: center;
  gap: 9px;
}

.head-info {
  flex: 1;
  min-width: 0;
}

.name-line {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 15.5px;
  font-weight: 800;
  letter-spacing: 0.3px;
}

.mood {
  font-size: 10.5px;
  font-weight: 600;
  color: rgba(190, 219, 255, 0.55);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  padding: 1px 8px 1px 6px;
  border-radius: 99px;
  font-size: 10px;
  color: rgba(214, 236, 255, 0.82);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(160, 198, 255, 0.14);
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  color: rgba(222, 240, 255, 0.85);
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(160, 198, 255, 0.14);
}

.icon-btn svg {
  width: 19px;
  height: 19px;
}

.status-panel {
  margin-top: 10px;
  padding: 12px;
  border-radius: 16px;
  background: rgba(10, 28, 50, 0.92);
  border: 1px solid rgba(160, 198, 255, 0.16);
}

.panel-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.panel-title {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 3px;
}

.panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 10px;
}

.head-fade {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(var(--head-h) - 12px);
  height: 16px;
  z-index: 12;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(6, 20, 38, 0.98), rgba(6, 20, 38, 0.9) 45%, rgba(6, 20, 38, 0));
}

.chat-body {
  position: relative;
  z-index: 2;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 16px 10px;
  scrollbar-width: none;
}

.chat-body::-webkit-scrollbar {
  display: none;
}

.day-sep {
  display: flex;
  justify-content: center;
  margin: 12px 0 2px;
}

.day-sep span {
  font-size: 10.5px;
  color: rgba(210, 232, 255, 0.5);
  background: rgba(8, 22, 40, 0.55);
  padding: 3px 10px;
  border-radius: 99px;
}

.welcome {
  padding: 34px 20px 10px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.welcome h2 {
  margin: 6px 0 0;
  font-size: 19px;
  font-weight: 800;
  color: #f2f9ff;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.35);
}

.welcome .muted {
  color: rgba(220, 238, 255, 0.7);
}

.welcome-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-top: 8px;
}

.key-tip.soft {
  color: #c7f0dd;
  background: rgba(111, 227, 182, 0.1);
  border-color: rgba(111, 227, 182, 0.26);
}

.key-tip {
  margin: 14px 0 4px;
  padding: 10px 13px;
  border-radius: 13px;
  font-size: 12.5px;
  line-height: 1.5;
  color: #ffe3b8;
  background: rgba(255, 196, 110, 0.12);
  border: 1px solid rgba(255, 196, 110, 0.28);
}

.bubble {
  position: relative;
  padding: 10px 13px;
  border-radius: 16px;
  font-size: 15px;
  line-height: 1.62;
  word-break: break-word;
  color: var(--bubble-her-ink);
  background: var(--bubble-her);
  border-top-left-radius: 6px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
}

.bubble.glass {
  background: rgba(255, 255, 255, 0.14);
  color: #f2f9ff;
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(16px);
}

.msg {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin: 12px 0;
}

.msg .wrap {
  max-width: 76%;
}

.text {
  margin: 0;
  white-space: pre-wrap;
}

.typing {
  display: inline-flex;
  gap: 4px;
  padding: 4px 2px;
}

.typing i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(60, 90, 130, 0.6);
  animation: blink 1.2s infinite;
}

.typing i:nth-child(2) {
  animation-delay: 0.18s;
}
.typing i:nth-child(3) {
  animation-delay: 0.36s;
}

@keyframes blink {
  0%,
  80%,
  100% {
    opacity: 0.25;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

.live-think {
  margin-top: 8px;
  font-size: 11.5px;
  color: rgba(205, 228, 255, 0.6);
  border-left: 2px solid rgba(90, 169, 255, 0.45);
  padding-left: 8px;
  line-height: 1.5;
}

.composer {
  position: relative;
  z-index: 4;
  padding: 4px 12px calc(var(--tab-h) + 6px + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(5, 18, 34, 0), rgba(5, 18, 34, 0.86) 26%);
}

.quick-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 3px 2px 6px;
  scrollbar-width: none;
}

.quick-row::-webkit-scrollbar {
  display: none;
}

.quick-row .chip {
  flex: 0 0 auto;
  padding: 3px 9px;
  font-size: 11.5px;
}

/* 矮屏（老机型、分屏）里把快捷词收起来，给聊天区多留一行半 */
@media (max-height: 700px) {
  .quick-row {
    display: none;
  }
}

.input-bar {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 6px;
  border-radius: 18px;
  background: rgba(9, 26, 46, 0.86);
  border: 1px solid rgba(160, 198, 255, 0.16);
  backdrop-filter: blur(18px);
}

.chat-input {
  flex: 1;
  min-height: 34px;
  max-height: 108px;
  padding: 7px 4px;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  color: var(--ink);
  font-size: 15px;
  line-height: 1.5;
}

.chat-input::placeholder {
  color: rgba(180, 205, 235, 0.45);
}

.send-btn {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, var(--accent-deep), var(--accent));
  box-shadow: 0 6px 16px rgba(43, 110, 242, 0.35);
  flex: 0 0 auto;
}

.send-btn[disabled] {
  opacity: 0.45;
  box-shadow: none;
}

.send-btn svg {
  width: 18px;
  height: 18px;
}

.attach {
  position: relative;
  width: fit-content;
  margin: 2px 0 8px;
}

.attach img {
  height: 72px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.attach button {
  position: absolute;
  top: -7px;
  right: -7px;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background: #ff6d80;
  color: #fff;
  font-size: 14px;
  line-height: 1;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(var(--tab-h) + 90px);
  transform: translateX(-50%);
  padding: 8px 16px;
  border-radius: 99px;
  font-size: 12.5px;
  background: rgba(10, 26, 46, 0.92);
  border: 1px solid rgba(160, 198, 255, 0.2);
  color: #dceeff;
  z-index: 50;
  white-space: nowrap;
}
</style>
