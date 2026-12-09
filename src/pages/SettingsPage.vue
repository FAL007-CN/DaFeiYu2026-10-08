<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { db, clearAllData, exportBackup, importSeed, restoreBackup, saveNow, getSaveError, applySeed } from '../core/store'
import { chat, listModels, fetchBalance, isNative, normalizeKey } from '../core/llm'
import { DEFAULT_SYSTEM_PROMPT } from '../core/defaults'
import { greetNow } from '../core/greet'
import { radarStatus, forceRadar, resetRadar } from '../core/radar'
import { askNotifyPermission, presence } from '../core/scheduler'
import { ensureNotifyPermission } from '../core/notify'
import { assetUrl } from '../core/assets'
import WhaleAvatar from '../components/WhaleAvatar.vue'

const router = useRouter()
const tab = ref<'api' | 'persona' | 'look' | 'time' | 'radar' | 'data'>('api')
const toast = ref('')
const busy = ref('')
const keyVisible = ref(false)
const savedAt = ref(0)
const saveError = ref('')
const modelList = ref<string[]>([])
const balance = ref('')
const backupRef = ref<HTMLInputElement | null>(null)
const seedRef = ref<HTMLInputElement | null>(null)
const testResult = ref<{ ok: boolean; text: string } | null>(null)

const keyMask = computed(() => {
  const k = normalizeKey(db.api.apiKey)
  if (!k) return ''
  return k.length <= 10 ? k.slice(0, 3) + '••••' : k.slice(0, 6) + '••••' + k.slice(-4)
})

const tabs = [
  { key: 'api', label: '接口' },
  { key: 'persona', label: '人设' },
  { key: 'look', label: '外观' },
  { key: 'time', label: '定时' },
  { key: 'radar', label: '雷达' },
  { key: 'data', label: '数据' },
] as const

const status = computed(() => radarStatus())
const native = computed(() => isNative())

function showToast(msg: string) {
  toast.value = msg
  window.setTimeout(() => (toast.value = ''), 2200)
}

async function testConnection() {
  if (busy.value) return
  if (!db.api.apiKey.trim()) {
    testResult.value = { ok: false, text: '还没填 API Key。' }
    showToast('先填 API Key')
    return
  }
  busy.value = 'test'
  testResult.value = null
  try {
    const res = await chat({
      messages: [
        { role: 'system', content: '你是一只蓝鲸娘，用一句很短的话回应。' },
        { role: 'user', content: '在吗' },
      ],
      maxTokens: 60,
      stream: false,
      temperature: 0.6,
    })
    testResult.value = {
      ok: !!res.text,
      text: res.text ? '连接成功，她回了：' + res.text.slice(0, 60) : '连接成功，但模型没说话，可能模型名不对。',
    }
    showToast('通了')
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    testResult.value = { ok: false, text: msg }
    showToast('没通，看下面的原因')
  } finally {
    busy.value = ''
  }
}

async function loadModels() {
  if (busy.value) return
  busy.value = 'models'
  try {
    modelList.value = await listModels()
    showToast(modelList.value.length ? `拉到 ${modelList.value.length} 个模型` : '没拉到模型列表')
  } catch (e) {
    showToast(e instanceof Error ? e.message : '拉取失败')
  } finally {
    busy.value = ''
  }
}

function pickModel(m: string) {
  if (!m) return
  db.api.model = m
}

async function checkBalance() {
  if (busy.value) return
  busy.value = 'balance'
  try {
    const b = await fetchBalance()
    balance.value = b ? `${b.currency === 'CNY' ? '¥' : ''}${b.total}` : '这个接口查不到余额'
  } catch {
    balance.value = '查询失败'
  } finally {
    busy.value = ''
  }
}

function resetPrompt() {
  if (!confirm('把人设恢复成内置版本？你现在的修改会被覆盖。')) return
  db.persona.systemPrompt = DEFAULT_SYSTEM_PROMPT
  showToast('人设已恢复')
}

async function testGreet(type: string) {
  if (busy.value) return
  busy.value = 'greet'
  try {
    const t = await greetNow(type)
    showToast(t.slice(0, 30))
    router.push('/')
  } catch {
    showToast('没发出来')
  } finally {
    busy.value = ''
  }
}

async function triggerRadar(step: number) {
  if (busy.value) return
  busy.value = 'radar'
  try {
    const r = await forceRadar(step)
    showToast(r.ok ? '她动了' : r.reason || '没成')
  } finally {
    busy.value = ''
  }
}

function doExport() {
  const blob = new Blob([exportBackup()], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `鲸鲸的小屋-备份-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  showToast('备份导出好了')
}

async function doRestore(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files && input.files[0]
  input.value = ''
  if (!f) return
  try {
    const ok = restoreBackup(await f.text())
    showToast(ok ? '恢复好了' : '这个文件不对')
  } catch {
    showToast('读不了这个文件')
  }
}

async function importSeedFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files && input.files[0]
  input.value = ''
  if (!f) return
  try {
    const seed = JSON.parse(await f.text())
    const ok = applySeed(seed)
    showToast(ok ? '人设和记忆导入好了' : '这个文件不对')
  } catch {
    showToast('读不了这个文件')
  }
}

async function reimportSeed() {
  if (!confirm('重新导入 QQ 机器人的人设和记忆？会覆盖现在的人设和记忆。')) return
  const ok = await importSeed()
  showToast(ok ? '导入好了' : '没找到 seed')
}

function wipeAll() {
  if (!confirm('清空全部数据？聊天、记忆、日记都会没，且不能恢复（除非有备份）。')) return
  if (!confirm('真的确定？')) return
  clearAllData()
  showToast('清空了')
}

function saveTip() {
  saveNow()
  showToast('存好了')
}

/** 输入即存：不等防抖，避免填完马上杀进程丢数据 */
function onKeyInput() {
  saveNow()
  savedAt.value = Date.now()
  saveError.value = getSaveError()
}

/** 安卓 WebView 有时禁掉密码框的粘贴，这里优先走原生剪贴板，再退回浏览器 API */
async function pasteKey() {
  try {
    let t = ''
    const cap = (window as any).Capacitor
    const plugin = cap && cap.Plugins && cap.Plugins.Clipboard
    if (plugin && typeof plugin.read === 'function') {
      const res = await plugin.read()
      t = String(res && res.value ? res.value : '')
    } else if (navigator.clipboard && navigator.clipboard.readText) {
      t = await navigator.clipboard.readText()
    } else {
      throw new Error('no clipboard')
    }
    if (!t || !t.trim()) {
      showToast('剪贴板是空的，先复制 Key')
      return
    }
    db.api.apiKey = normalizeKey(t)
    saveNow()
    savedAt.value = Date.now()
    saveError.value = getSaveError()
    keyVisible.value = true
    showToast('粘贴好了，已存到本地')
  } catch {
    showToast('读不到剪贴板，点输入框后长按选「粘贴」')
  }
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="page-title">小屋</div>
        <div class="page-sub">接口、人设、外观、作息，都在这儿调</div>
      </div>
    </div>

    <div class="me-card card" @click="router.push('/profile')">
      <WhaleAvatar :size="54" :src="db.user.avatar" ring />
      <div class="me-info">
        <div class="me-name">{{ db.user.name }}</div>
        <div class="faint">{{ db.api.model || '还没选模型' }} · {{ native ? 'Android 直连' : '浏览器版' }}</div>
      </div>
      <span class="arrow">›</span>
    </div>

    <div class="seg">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="seg-item"
        :class="{ active: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 接口 -->
    <template v-if="tab === 'api'">
      <div class="card">
        <div class="field">
          <label>Base URL（OpenAI 兼容地址）</label>
          <input v-model="db.api.baseUrl" class="input" placeholder="https://api.deepseek.com/v1" />
          <span class="faint">填 https://api.deepseek.com 也行，会自动补 /v1；其他厂商按它文档给的地址填。</span>
        </div>

        <div class="field" style="margin-top: 14px">
          <label>API Key</label>
          <div class="key-row">
            <input
              v-model="db.api.apiKey"
              class="input"
              :class="{ masked: !keyVisible }"
              type="text"
              placeholder="sk-..."
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck="false"
              @input="onKeyInput"
            />
            <button class="btn sm ghost" @click="keyVisible = !keyVisible">{{ keyVisible ? '藏' : '看' }}</button>
          </div>
          <div class="row" style="gap: 8px; margin-top: 8px; flex-wrap: wrap">
            <button class="btn sm" @click="pasteKey">从剪贴板粘贴</button>
            <span v-if="savedAt" class="chip mint">已存到本地</span>
          </div>
          <span class="faint" v-if="keyMask">已保存：{{ keyMask }}（点「看」核对一下前后有没有多打空格）</span>
          <span class="faint" v-else>还没填。Key 只存在这台设备本地，不会发到别处。</span>
          <span class="faint" v-if="saveError" style="color: #ffb0b8">本地存储写入失败：{{ saveError }}</span>
        </div>

        <div class="field" style="margin-top: 14px">
          <label>文本模型</label>
          <div class="key-row">
            <input v-model="db.api.model" class="input" placeholder="deepseek-chat" />
            <button class="btn sm" :disabled="busy === 'models'" @click="loadModels">拉取</button>
          </div>
          <select v-if="modelList.length" class="select" style="margin-top: 8px" @change="pickModel(($event.target as HTMLSelectElement).value)">
            <option value="">从列表里选一个…</option>
            <option v-for="m in modelList" :key="m" :value="m">{{ m }}</option>
          </select>
        </div>

        <div class="field" style="margin-top: 14px">
          <label>视觉模型（发图片时用，留空沿用文本模型）</label>
          <input v-model="db.api.visionModel" class="input" placeholder="deepseek-chat" />
        </div>

        <div class="row" style="margin-top: 16px; gap: 8px; flex-wrap: wrap">
          <button class="btn primary" :disabled="busy === 'test'" @click="testConnection">
            {{ busy === 'test' ? '正在试…' : '测试连接' }}
          </button>
          <button class="btn" :disabled="busy === 'balance'" @click="checkBalance">查余额</button>
          <span v-if="balance" class="chip mint">{{ balance }}</span>
        </div>

        <div v-if="testResult" class="test-result" :class="testResult.ok ? 'ok' : 'bad'">
          {{ testResult.text }}
        </div>
        <div v-if="testResult && !testResult.ok" class="faint" style="margin-top: 8px; line-height: 1.7">
          常见原因：Key 多打了空格 / 复制时带了引号；Base URL 和 Key 不是同一家；模型名写错；账户没余额。
        </div>
      </div>

      <div class="card">
        <div class="field">
          <label>温度 {{ db.api.temperature.toFixed(2) }}（越高越活泼）</label>
          <input v-model.number="db.api.temperature" type="range" min="0" max="1.5" step="0.05" class="range" />
        </div>
        <div class="field" style="margin-top: 14px">
          <label>单次回复上限（tokens）</label>
          <input v-model.number="db.api.maxTokens" type="number" class="input" min="100" max="8000" step="100" />
        </div>
        <div class="field" style="margin-top: 14px">
          <label>上下文窗口（tokens）</label>
          <input v-model.number="db.api.contextWindow" type="number" class="input" min="2000" step="1000" />
        </div>

        <div class="setting-row" style="margin-top: 8px">
          <div>
            <div class="label">流式输出</div>
            <div class="hint">浏览器里逐字出；Android 走原生请求，用打字机效果</div>
          </div>
          <button class="switch" :class="{ on: db.api.stream }" @click="db.api.stream = !db.api.stream"></button>
        </div>

        <div class="setting-row">
          <div>
            <div class="label">显示思考过程</div>
            <div class="hint">推理模型会把中文思考单独放出来，可折叠查看</div>
          </div>
          <button class="switch" :class="{ on: db.api.showThinking }" @click="db.api.showThinking = !db.api.showThinking"></button>
        </div>

        <div class="field" style="margin-top: 14px" v-if="!native">
          <label>跨域代理（可选）</label>
          <input v-model="db.api.proxyPrefix" class="input" placeholder="http://127.0.0.1:8787/" />
          <span class="faint">浏览器直连被 CORS 拦时，填本地代理地址；Android 版不用管这项。</span>
        </div>
      </div>
    </template>

    <!-- 人设 -->
    <template v-if="tab === 'persona'">
      <div class="card">
        <div class="field">
          <label>她叫什么</label>
          <input v-model="db.persona.name" class="input" maxlength="12" />
        </div>
        <div class="field" style="margin-top: 14px">
          <label>自称</label>
          <input v-model="db.persona.selfCall" class="input" maxlength="8" />
        </div>
        <div class="row" style="gap: 10px; margin-top: 14px">
          <div class="field" style="flex: 1">
            <label>你的名字</label>
            <input v-model="db.persona.ownerName" class="input" maxlength="20" />
          </div>
          <div class="field" style="flex: 1">
            <label>她怎么叫你</label>
            <input v-model="db.persona.ownerCall" class="input" maxlength="8" />
          </div>
        </div>
        <div class="field" style="margin-top: 14px">
          <label>生日（她会记得自己多大）</label>
          <input v-model="db.persona.birthday" type="date" class="input" />
        </div>
      </div>

      <div class="card">
        <div class="row-between">
          <label class="faint">人设（system prompt）</label>
          <button class="btn sm ghost" @click="resetPrompt">恢复默认</button>
        </div>
        <textarea v-model="db.persona.systemPrompt" class="textarea" rows="12" style="margin-top: 8px"></textarea>
        <div class="faint" style="margin-top: 8px">
          {{ db.persona.systemPrompt.length }} 字。说话风格、记忆、称呼规则、生日由程序自动接在后面，不用自己写。
        </div>
        <button class="btn block primary" style="margin-top: 12px" @click="saveTip">保存</button>
      </div>
    </template>

    <!-- 外观 -->
    <template v-if="tab === 'look'">
      <div class="card">
        <div class="faint">配色</div>
        <div class="theme-grid">
          <button class="theme-item deep" :class="{ active: db.theme.accent === 'deep' }" @click="db.theme.accent = 'deep'">
            <span class="swatch"></span>
            <span>深海蓝</span>
          </button>
          <button class="theme-item sakura" :class="{ active: db.theme.accent === 'sakura' }" @click="db.theme.accent = 'sakura'">
            <span class="swatch"></span>
            <span>樱花海</span>
          </button>
        </div>

        <div class="faint" style="margin-top: 16px">她的气泡</div>
        <div class="theme-grid">
          <button class="bubble-item soft" :class="{ active: db.theme.bubble === 'soft' }" @click="db.theme.bubble = 'soft'">
            <span>奶白</span>
          </button>
          <button class="bubble-item glass" :class="{ active: db.theme.bubble === 'glass' }" @click="db.theme.bubble = 'glass'">
            <span>玻璃</span>
          </button>
        </div>

        <button class="btn block" style="margin-top: 16px" @click="router.push('/profile')">去换头像和聊天背景</button>
      </div>
    </template>

    <!-- 定时 -->
    <template v-if="tab === 'time'">
      <div class="card">
        <div class="setting-row">
          <div>
            <div class="label">早晚安</div>
            <div class="hint">到点她主动发消息，错过了会在补发窗口内补</div>
          </div>
          <button class="switch" :class="{ on: db.greet.enabled }" @click="db.greet.enabled = !db.greet.enabled"></button>
        </div>

        <div v-for="s in db.greet.slots" :key="s.time" class="slot-row">
          <button class="switch sm" :class="{ on: s.enabled }" @click="s.enabled = !s.enabled"></button>
          <input v-model="s.time" type="time" class="input time-input" />
          <input v-model="s.type" class="input type-input" maxlength="6" />
        </div>

        <div class="field" style="margin-top: 14px">
          <label>补发窗口（分钟，0 = 只在整点那分钟发）</label>
          <input v-model.number="db.greet.catchUpMinutes" type="number" class="input" min="0" max="240" />
        </div>

        <div class="setting-row">
          <div class="label">弹通知</div>
          <button class="switch" :class="{ on: db.greet.notify }" @click="db.greet.notify = !db.greet.notify"></button>
        </div>

        <div class="row" style="gap: 8px; margin-top: 12px; flex-wrap: wrap">
          <button class="btn sm" :disabled="busy === 'greet'" @click="testGreet('早安')">现在说句早安</button>
          <button class="btn sm" :disabled="busy === 'greet'" @click="testGreet('晚安')">现在说句晚安</button>
          <button class="btn sm ghost" @click="ensureNotifyPermission().then((ok) => showToast(ok ? '通知开好了' : '通知没开成'))">
            开通知
          </button>
        </div>
      </div>

      <div class="card">
        <div class="setting-row">
          <div>
            <div class="label">每天写日记</div>
            <div class="hint">到点用模型写一篇第一人称日记，进日记页</div>
          </div>
          <button class="switch" :class="{ on: db.diary.enabled }" @click="db.diary.enabled = !db.diary.enabled"></button>
        </div>
        <div class="field" style="margin-top: 12px">
          <label>写日记时间</label>
          <input v-model="db.diary.time" type="time" class="input" />
        </div>
        <div class="field" style="margin-top: 12px">
          <label>补写窗口（分钟）</label>
          <input v-model.number="db.diary.catchUpMinutes" type="number" class="input" min="0" max="720" />
        </div>
        <div class="setting-row">
          <div>
            <div class="label">写完发进聊天</div>
            <div class="hint">她会在聊天里也放一份，方便直接看</div>
          </div>
          <button class="switch" :class="{ on: db.diary.autoChat }" @click="db.diary.autoChat = !db.diary.autoChat"></button>
        </div>
        <div class="setting-row">
          <div class="label">弹通知</div>
          <button class="switch" :class="{ on: db.diary.notify }" @click="db.diary.notify = !db.diary.notify"></button>
        </div>
      </div>
    </template>

    <!-- 雷达 -->
    <template v-if="tab === 'radar'">
      <div class="card">
        <div class="setting-row">
          <div>
            <div class="label">无聊雷达</div>
            <div class="hint">没人理她 → 主动说一句 → 追问 → 贴纸 → 静默</div>
          </div>
          <button class="switch" :class="{ on: db.radar.enabled }" @click="db.radar.enabled = !db.radar.enabled"></button>
        </div>

        <div class="state-line">
          <span class="chip" :class="status.enabled ? 'mint' : ''">{{ status.phaseName }}</span>
          <span class="faint">已 {{ status.idleMinutes }} 分钟没说话<span v-if="status.nextInMin !== null"> · {{ status.nextInMin }} 分钟后可能来找你</span></span>
        </div>

        <div class="grid2">
          <div class="field">
            <label>多久没聊算无聊（分钟）</label>
            <input v-model.number="db.radar.boredAfterMin" type="number" class="input" min="1" max="1440" />
          </div>
          <div class="field">
            <label>随机抖动（分钟）</label>
            <input v-model.number="db.radar.jitterMin" type="number" class="input" min="0" max="120" />
          </div>
          <div class="field">
            <label>追问间隔（分钟）</label>
            <input v-model.number="db.radar.followUpAfterMin" type="number" class="input" min="1" max="720" />
          </div>
          <div class="field">
            <label>多久后发贴纸（分钟）</label>
            <input v-model.number="db.radar.stickerAfterMin" type="number" class="input" min="1" max="120" />
          </div>
          <div class="field">
            <label>每天最多主动几次</label>
            <input v-model.number="db.radar.maxPerDay" type="number" class="input" min="0" max="50" />
          </div>
          <div class="field">
            <label>睡太久重置（小时）</label>
            <input v-model.number="db.radar.resetAfterHours" type="number" class="input" min="1" max="72" />
          </div>
          <div class="field">
            <label>活跃开始（点）</label>
            <input v-model.number="db.radar.activeStartHour" type="number" class="input" min="0" max="23" />
          </div>
          <div class="field">
            <label>活跃结束（点）</label>
            <input v-model.number="db.radar.activeEndHour" type="number" class="input" min="0" max="24" />
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div class="label">发完贴纸就闭嘴</div>
            <div class="hint">关掉的话她会回到待机，可能再来一轮</div>
          </div>
          <button class="switch" :class="{ on: db.radar.silentAfterSticker }" @click="db.radar.silentAfterSticker = !db.radar.silentAfterSticker"></button>
        </div>

        <div class="row" style="gap: 8px; margin-top: 12px; flex-wrap: wrap">
          <button class="btn sm" :disabled="busy === 'radar'" @click="triggerRadar(1)">让她说一句</button>
          <button class="btn sm" :disabled="busy === 'radar'" @click="triggerRadar(3)">发张贴纸</button>
          <button class="btn sm ghost" @click="resetRadar(); showToast('重新计时')">重新计时</button>
        </div>
      </div>

      <div class="card">
        <div class="faint">
          在线状态：{{ presence.mode === 'online' ? '在线（雷达会跑）' : presence.mode === 'away' ? '挂机（页面在后台，雷达继续）' : '离线' }}
        </div>
        <div class="faint" style="margin-top: 6px">
          今天：主动 {{ status.pingsToday }} 次 · 贴纸 {{ status.stickersToday }} 张。手机上完全杀掉 App 后只能收到固定提醒，雷达需要 App 活着才跑。
        </div>
      </div>
    </template>

    <!-- 数据 -->
    <template v-if="tab === 'data'">
      <div class="card">
        <div class="setting-row">
          <div>
            <div class="label">导出备份</div>
            <div class="hint">全部设置、人设、记忆、日记打包成一个 json</div>
          </div>
          <button class="btn sm" @click="doExport">导出</button>
        </div>
        <div class="setting-row">
          <div>
            <div class="label">恢复备份</div>
            <div class="hint">用之前导出的 json 覆盖回来</div>
          </div>
          <button class="btn sm" @click="backupRef?.click()">选择文件</button>
          <input ref="backupRef" type="file" accept=".json,application/json" hidden @change="doRestore" />
        </div>
        <div class="setting-row">
          <div>
            <div class="label">重新导入 QQ 机器人数据</div>
            <div class="hint">人设、长期记忆、最近 30 轮对话、旧日记</div>
          </div>
          <button class="btn sm" @click="reimportSeed">导入</button>
        </div>
        <div class="setting-row">
          <div>
            <div class="label">从文件导入人设 / 记忆</div>
            <div class="hint">选一个 seed.json（邮件附件那种），覆盖当前人设和记忆</div>
          </div>
          <button class="btn sm" @click="seedRef?.click()">选文件</button>
          <input ref="seedRef" type="file" accept=".json,application/json" hidden @change="importSeedFile" />
        </div>
      </div>

      <div class="card">
        <div class="setting-row">
          <div>
            <div class="label">清空全部数据</div>
            <div class="hint">聊天、记忆、日记、设置一起清，建议先导出</div>
          </div>
          <button class="btn sm danger" @click="wipeAll">清空</button>
        </div>
      </div>

      <div class="card about">
        <div class="about-logo">
          <WhaleAvatar :size="52" src="whale-default" ring />
        </div>
        <div>
          <div class="label">鲸鲸的小屋 v1.0.0</div>
          <div class="faint" style="margin-top: 4px">
            从 QQ 机器人搬来的鲸鱼娘，现在住在这里。数据全在本地，换设备用备份搬。
          </div>
        </div>
      </div>
    </template>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.me-card {
  display: flex;
  align-items: center;
  gap: 14px;
  cursor: pointer;
  background: linear-gradient(140deg, rgba(90, 169, 255, 0.2), rgba(17, 42, 74, 0.7));
}

.me-info {
  flex: 1;
  min-width: 0;
}

.me-name {
  font-size: 17px;
  font-weight: 800;
}

.arrow {
  font-size: 22px;
  color: var(--ink-faint);
}

.seg {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  margin: 14px 0 4px;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.seg::-webkit-scrollbar {
  display: none;
}

.seg-item {
  flex: 0 0 auto;
  padding: 7px 14px;
  border-radius: 99px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-dim);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--line);
}

.seg-item.active {
  color: #fff;
  background: linear-gradient(135deg, var(--accent-deep), var(--accent));
  border-color: transparent;
  box-shadow: 0 6px 16px rgba(43, 110, 242, 0.3);
}

.key-row {
  display: flex;
  gap: 8px;
}

.key-row .input {
  flex: 1;
}

.masked {
  -webkit-text-security: disc;
}

.range {
  width: 100%;
  accent-color: var(--accent);
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-top: 8px;
}

.theme-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  color: var(--ink-dim);
  font-size: 13px;
  font-weight: 600;
}

.theme-item .swatch {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: linear-gradient(135deg, #2f6fe0, #7fd4ff);
}

.theme-item.sakura .swatch {
  background: linear-gradient(135deg, #d9629b, #ffc4dd);
}

.theme-item.active {
  border-color: var(--accent-2);
  color: var(--ink);
  box-shadow: 0 0 0 3px rgba(139, 224, 255, 0.12);
}

.bubble-item {
  padding: 16px 12px;
  border-radius: 14px;
  border: 1.5px solid var(--line);
  font-size: 12.5px;
  color: #16324f;
  background: #f4fbff;
}

.bubble-item.glass {
  color: #eaf6ff;
  background: rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(8px);
}

.bubble-item.active {
  border-color: var(--accent-2);
  box-shadow: 0 0 0 3px rgba(139, 224, 255, 0.14);
}

.slot-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.switch.sm {
  width: 40px;
  height: 23px;
}

.switch.sm::after {
  width: 17px;
  height: 17px;
}

.switch.sm.on::after {
  transform: translateX(17px);
}

.time-input {
  width: 110px;
  flex: 0 0 auto;
}

.type-input {
  width: 80px;
  flex: 0 0 auto;
}

.grid2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-top: 14px;
}

.state-line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}

.about {
  display: flex;
  align-items: center;
  gap: 14px;
}

.about-logo {
  flex: 0 0 auto;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 110px;
  transform: translateX(-50%);
  padding: 8px 16px;
  border-radius: 99px;
  font-size: 12.5px;
  background: rgba(10, 26, 46, 0.92);
  border: 1px solid rgba(160, 198, 255, 0.2);
  z-index: 50;
  max-width: 80%;
  text-align: center;
}

.test-result {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 12.5px;
  line-height: 1.6;
  word-break: break-word;
}

.test-result.ok {
  color: #a9f0d4;
  background: rgba(111, 227, 182, 0.1);
  border: 1px solid rgba(111, 227, 182, 0.28);
}

.test-result.bad {
  color: #ffc0c8;
  background: rgba(255, 123, 138, 0.1);
  border: 1px solid rgba(255, 123, 138, 0.28);
}
</style>
