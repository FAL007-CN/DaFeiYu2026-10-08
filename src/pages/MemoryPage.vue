<script setup lang="ts">
import { computed, ref } from 'vue'
import { db } from '../core/store'
import { clearMemory, estimateTokens, todayStats } from '../core/memory'
import { formatTime } from '../core/image'

const editing = ref(false)
const draft = ref('')
const toast = ref('')
const fileRef = ref<HTMLInputElement | null>(null)

const turns = computed(() => db.memory.turns.slice(-40))
const summaryLen = computed(() => db.memory.summary.length)
const usage = computed(() => db.memory.usage)
const usedTokens = computed(() => Number(usage.value?.total_tokens || 0))
const winTokens = computed(() => Math.max(2000, db.api.contextWindow || 131072))
const usedPct = computed(() => Math.min(100, (usedTokens.value / winTokens.value) * 100))
const stats = computed(() => todayStats())

function showToast(msg: string) {
  toast.value = msg
  window.setTimeout(() => (toast.value = ''), 2000)
}

function startEdit() {
  draft.value = db.memory.summary
  editing.value = true
}

function saveEdit() {
  db.memory.summary = draft.value.trim()
  db.memory.summaryUpdatedAt = Date.now()
  editing.value = false
  showToast('记住了')
}

function wipe() {
  if (!confirm('清空长期记忆和最近对话？清完她就真的不记得以前的事了。')) return
  clearMemory()
  showToast('已经清空')
}

async function importMemory(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files && input.files[0]
  input.value = ''
  if (!f) return
  try {
    const text = await f.text()
    const json = JSON.parse(text)
    const mem = json.memory || (json.data && json.data.memory) || json
    const summary = typeof mem.summary === 'string' ? mem.summary : ''
    const list = Array.isArray(mem.turns) ? mem.turns : []
    if (!summary && !list.length) {
      showToast('这个文件里没找到记忆')
      return
    }
    if (summary) db.memory.summary = summary
    if (list.length) {
      db.memory.turns = list
        .filter((t: any) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string')
        .map((t: any, i: number) => ({
          id: 'imp-' + Date.now() + '-' + i,
          role: t.role,
          content: t.content,
          ts: Number(t.ts) || Date.now() - (list.length - i) * 60000,
          kind: 'normal',
        }))
    }
    db.memory.summaryUpdatedAt = Date.now()
    showToast('导入好了')
  } catch {
    showToast('读不了这个文件')
  }
}

function exportMemory() {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          version: 1,
          summary: db.memory.summary,
          summaryUpdatedAt: db.memory.summaryUpdatedAt,
          turns: db.memory.turns,
        },
        null,
        2,
      ),
    ],
    { type: 'application/json' },
  )
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'jingjing-memory.json'
  a.click()
  URL.revokeObjectURL(a.href)
}

function hourText(ts: number) {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} ${formatTime(ts)}`
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="page-title">记忆小本本</div>
        <div class="page-sub">聊天太长会自己压成摘要，不会忘事也不会撑爆上下文</div>
      </div>
      <button class="btn sm" @click="fileRef?.click()">导入</button>
      <input ref="fileRef" type="file" accept=".json,application/json" hidden @change="importMemory" />
    </div>

    <div class="card stat-card">
      <div class="stat-row">
        <div>
          <div class="stat-num">{{ db.memory.turns.length }}</div>
          <div class="stat-label">最近对话条数</div>
        </div>
        <div>
          <div class="stat-num">{{ summaryLen }}</div>
          <div class="stat-label">长期记忆字数</div>
        </div>
        <div>
          <div class="stat-num">{{ stats.userMessages + stats.botMessages }}</div>
          <div class="stat-label">今天说的话</div>
        </div>
      </div>
      <div class="usage">
        <div class="usage-top">
          <span class="faint">上次请求上下文</span>
          <span class="faint">{{ usedTokens }} / {{ winTokens }}</span>
        </div>
        <div class="bar"><i :style="{ width: usedPct + '%' }"></i></div>
      </div>
    </div>

    <div class="section-title">长期记忆</div>
    <div class="card">
      <template v-if="!editing">
        <p v-if="db.memory.summary" class="summary">{{ db.memory.summary }}</p>
        <p v-else class="muted">还没有长期记忆。聊得多了，或者导入以前机器人的记忆，这里就有东西了。</p>
        <div class="actions">
          <button class="btn sm" @click="startEdit">{{ db.memory.summary ? '改一改' : '手写一段' }}</button>
          <button class="btn sm ghost" @click="exportMemory">导出</button>
        </div>
      </template>
      <template v-else>
        <textarea v-model="draft" class="textarea" rows="10" placeholder="把想让她记住的事写在这里…"></textarea>
        <div class="actions">
          <button class="btn sm primary" @click="saveEdit">保存</button>
          <button class="btn sm ghost" @click="editing = false">取消</button>
        </div>
      </template>
    </div>

    <div class="section-title">最近对话</div>
    <div class="card list-card">
      <div v-for="t in turns" :key="t.id" class="turn" :class="t.role">
        <div class="turn-meta">
          <span>{{ t.role === 'user' ? db.persona.ownerName : db.persona.name }}</span>
          <span>{{ hourText(t.ts) }}</span>
        </div>
        <p class="turn-text">{{ t.content || (t.sticker ? '（贴纸）' : '（图片）') }}</p>
      </div>
      <div v-if="!turns.length" class="empty">还没有聊天记录。</div>
    </div>

    <div class="section-title">危险操作</div>
    <div class="card">
      <div class="setting-row">
        <div>
          <div class="label">清空记忆</div>
          <div class="hint">长期摘要和最近对话一起删，删了就回不来了</div>
        </div>
        <button class="btn sm danger" @click="wipe">清空</button>
      </div>
      <div class="setting-row">
        <div>
          <div class="label">当前估算</div>
          <div class="hint">最近一轮输入约 {{ estimateTokens(db.memory.summary) }} tokens 的长期记忆</div>
        </div>
      </div>
    </div>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.stat-card {
  background: linear-gradient(150deg, rgba(90, 169, 255, 0.16), rgba(17, 42, 74, 0.7));
}

.stat-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.stat-num {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.5px;
}

.stat-label {
  margin-top: 2px;
  font-size: 11px;
  color: var(--ink-faint);
}

.usage {
  margin-top: 14px;
}

.usage-top {
  display: flex;
  justify-content: space-between;
  margin-bottom: 5px;
}

.bar {
  height: 6px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.bar i {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--accent), var(--pink));
  transition: width 0.4s ease;
}

.summary {
  margin: 0;
  font-size: 14px;
  line-height: 1.8;
  white-space: pre-wrap;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.list-card {
  max-height: 460px;
  overflow-y: auto;
  padding: 6px 14px;
}

.turn {
  padding: 10px 0;
  border-bottom: 1px dashed rgba(160, 198, 255, 0.1);
}

.turn:last-child {
  border-bottom: none;
}

.turn-meta {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  color: var(--ink-faint);
  margin-bottom: 3px;
}

.turn-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-dim);
}

.turn.user .turn-text {
  color: var(--ink);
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
}
</style>
