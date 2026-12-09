<script setup lang="ts">
import { computed, ref } from 'vue'
import { db } from '../core/store'
import { generateDiary, deleteDiary, diaryToText } from '../core/diary'
import { todayKey } from '../core/memory'

const busy = ref(false)
const expanded = ref<Record<string, boolean>>({})
const toast = ref('')

const today = computed(() => todayKey())
const todayEntry = computed(() => db.diaries.find((d) => d.date === today.value))
const entries = computed(() => db.diaries.filter((d) => d.date !== today.value))

function preview(text: string): string {
  return text.replace(/\s+/g, ' ').slice(0, 76)
}

function showToast(msg: string) {
  toast.value = msg
  window.setTimeout(() => (toast.value = ''), 2000)
}

async function writeNow() {
  if (busy.value) return
  busy.value = true
  try {
    const e = await generateDiary({ manual: true, source: 'manual' })
    expanded.value[e.date] = true
    showToast('写好啦')
  } catch {
    showToast('没写成，看看 API 配置')
  } finally {
    busy.value = false
  }
}

function copyOne(date: string) {
  const e = db.diaries.find((d) => d.date === date)
  if (!e) return
  navigator.clipboard?.writeText(diaryToText(e)).then(
    () => showToast('复制好了'),
    () => showToast('复制失败'),
  )
}

function exportAll() {
  const text = db.diaries.map(diaryToText).join('\n\n' + '='.repeat(30) + '\n\n')
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${db.persona.selfCall || '日记'}-${today.value}.txt`
  a.click()
  URL.revokeObjectURL(a.href)
}

function removeOne(date: string) {
  if (!confirm(`删掉 ${date} 这篇日记？`)) return
  deleteDiary(date)
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="page-title">{{ db.persona.selfCall }}的日记</div>
        <div class="page-sub">每天 {{ db.diary.time }} 自己写一篇 · 也可以喊她现写</div>
      </div>
      <button class="btn sm primary" :disabled="busy" @click="writeNow">
        {{ busy ? '正在写…' : '写今天' }}
      </button>
    </div>

    <div class="today-card card">
      <div class="today-head">
        <div>
          <span class="chip mint">今天</span>
          <span class="date">{{ today }}</span>
        </div>
        <span v-if="todayEntry" class="faint">{{ todayEntry.content.replace(/\s+/g, ' ').length }} 字</span>
      </div>
      <template v-if="todayEntry">
        <p class="today-text" :class="{ clamp: !expanded[today] }">{{ todayEntry.content }}</p>
        <div class="today-actions">
          <button class="btn sm ghost" @click="expanded[today] = !expanded[today]">
            {{ expanded[today] ? '收起' : '展开全文' }}
          </button>
          <button class="btn sm ghost" @click="copyOne(today)">复制</button>
        </div>
      </template>
      <p v-else class="muted">
        今天还没写。到 {{ db.diary.time }} 她会自己动笔；想提前看，就点右上角「写今天」。
      </p>
    </div>

    <div class="section-title">以前的日记（{{ entries.length }} 篇）</div>

    <div class="list">
      <article v-for="d in entries" :key="d.date" class="diary-item card">
        <div class="item-head" @click="expanded[d.date] = !expanded[d.date]">
          <div>
            <div class="item-date">{{ d.date }}</div>
            <div class="item-sub">
              {{ db.persona.ownerCall }} {{ d.stats.userMessages }} 句 · {{ db.persona.selfCall }} {{ d.stats.botMessages }} 句
              <span v-if="d.stats.radarPings"> · 主动 {{ d.stats.radarPings }} 次</span>
            </div>
          </div>
          <span class="chev">{{ expanded[d.date] ? '−' : '+' }}</span>
        </div>

        <p v-if="!expanded[d.date]" class="item-preview">{{ preview(d.content) }}…</p>
        <pre v-else class="item-full">{{ d.content }}</pre>

        <div class="item-actions">
          <button class="btn sm ghost" @click="copyOne(d.date)">复制</button>
          <button class="btn sm ghost" @click="expanded[d.date] = !expanded[d.date]">
            {{ expanded[d.date] ? '收起' : '全文' }}
          </button>
          <button class="btn sm danger" @click="removeOne(d.date)">删除</button>
        </div>
      </article>

      <div v-if="!entries.length" class="empty">
        <span class="whale">◕</span>
        还没有日记。今晚 19:00，她会自己写第一篇。
      </div>
    </div>

    <button v-if="entries.length" class="btn block ghost" style="margin-top: 16px" @click="exportAll">
      导出全部日记（txt）
    </button>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.today-card {
  background: linear-gradient(160deg, rgba(90, 169, 255, 0.18), rgba(17, 42, 74, 0.72));
}

.today-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.date {
  margin-left: 8px;
  font-size: 12px;
  color: var(--ink-dim);
}

.today-text {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  white-space: pre-wrap;
}

.today-text.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.today-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.diary-item {
  padding: 14px 15px;
}

.item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
}

.item-date {
  font-size: 14.5px;
  font-weight: 700;
}

.item-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--ink-faint);
}

.chev {
  font-size: 18px;
  color: var(--ink-faint);
  line-height: 1;
}

.item-preview {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--ink-dim);
  line-height: 1.6;
}

.item-full {
  margin: 10px 0 0;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--ink-dim);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 420px;
  overflow-y: auto;
  background: rgba(0, 0, 0, 0.14);
  border-radius: 12px;
  padding: 10px 12px;
}

.item-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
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
