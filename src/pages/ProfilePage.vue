<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '../core/store'
import { BACKGROUNDS, assetUrl } from '../core/assets'
import { compressImage } from '../core/image'
import WhaleAvatar from '../components/WhaleAvatar.vue'

const router = useRouter()
const avatarRef = ref<HTMLInputElement | null>(null)
const bgRef = ref<HTMLInputElement | null>(null)
const toast = ref('')

const bgUrl = computed(() => assetUrl(db.user.background, 'bg'))
const selectedBg = computed(() => db.user.background)

function showToast(msg: string) {
  toast.value = msg
  window.setTimeout(() => (toast.value = ''), 2000)
}

async function pickAvatar(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files && input.files[0]
  input.value = ''
  if (!f) return
  try {
    db.user.avatar = await compressImage(f, 320, 0.85)
    showToast('头像换好了')
  } catch {
    showToast('这张图不行')
  }
}

async function pickBackground(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files && input.files[0]
  input.value = ''
  if (!f) return
  try {
    db.user.background = await compressImage(f, 1440, 0.8)
    showToast('背景换好了')
  } catch {
    showToast('这张图不行')
  }
}

function chooseBg(key: string) {
  db.user.background = key
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <div class="page-title">我的资料</div>
        <div class="page-sub">头像、昵称、聊天背景，换完立刻生效</div>
      </div>
      <button class="btn sm ghost" @click="router.push('/settings')">回小屋</button>
    </div>

    <div class="preview" :style="{ backgroundImage: `url(${bgUrl})` }">
      <div class="preview-mask" :style="{ background: `rgba(4,16,31,${db.user.backgroundDim})` }"></div>
      <div class="preview-inner">
        <div class="demo-row">
          <WhaleAvatar :size="30" src="whale-default" />
          <div class="demo-bubble">{{ db.persona.ownerCall }}，这样看得清吗？</div>
        </div>
        <div class="demo-row right">
          <div class="demo-bubble me">看得清，尾巴也看得清。</div>
          <WhaleAvatar :size="30" :src="db.user.avatar" />
        </div>
      </div>
    </div>

    <div class="card" style="margin-top: 14px">
      <div class="profile-row">
        <button class="avatar-btn" @click="avatarRef?.click()">
          <WhaleAvatar :size="64" :src="db.user.avatar" ring />
          <span class="edit-badge">换</span>
        </button>
        <div class="profile-info">
          <div class="field">
            <label>你的昵称（她心里怎么叫你）</label>
            <input v-model="db.user.name" class="input" maxlength="20" />
          </div>
        </div>
      </div>
      <input ref="avatarRef" type="file" accept="image/*" hidden @change="pickAvatar" />
    </div>

    <div class="section-title">聊天背景</div>
    <div class="bg-grid">
      <button
        v-for="b in BACKGROUNDS"
        :key="b.key"
        class="bg-item"
        :class="{ active: selectedBg === b.key }"
        @click="chooseBg(b.key)"
      >
        <img :src="assetUrl(b.key, 'bg')" alt="" />
        <span>{{ b.name }}</span>
      </button>
      <button class="bg-item upload" @click="bgRef?.click()">
        <span class="plus">+</span>
        <span>自己传一张</span>
      </button>
    </div>
    <input ref="bgRef" type="file" accept="image/*" hidden @change="pickBackground" />

    <div class="card" style="margin-top: 14px">
      <div class="field">
        <label>背景压暗 {{ Math.round(db.user.backgroundDim * 100) }}%（字更清楚，也不挡住她）</label>
        <input v-model.number="db.user.backgroundDim" type="range" min="0" max="0.85" step="0.01" class="range" />
      </div>
    </div>

    <div class="section-title">她怎么称呼你</div>
    <div class="card">
      <div class="field">
        <label>称呼</label>
        <input v-model="db.persona.ownerCall" class="input" maxlength="8" placeholder="爸爸" />
      </div>
      <p class="faint" style="margin-top: 8px">旧记忆里冒出来的「主人」会自动换成这个称呼。</p>
    </div>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.preview {
  position: relative;
  height: 208px;
  border-radius: var(--radius);
  overflow: hidden;
  border: 1px solid var(--line);
  background-size: cover;
  background-position: center 20%;
}

.preview-mask {
  position: absolute;
  inset: 0;
}

.preview-inner {
  position: relative;
  z-index: 1;
  height: 100%;
  padding: 22px 16px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
}

.demo-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.demo-row.right {
  justify-content: flex-end;
}

.demo-bubble {
  max-width: 72%;
  padding: 9px 12px;
  border-radius: 14px;
  border-top-left-radius: 5px;
  background: rgba(255, 255, 255, 0.93);
  color: #16324f;
  font-size: 13px;
  line-height: 1.5;
}

.demo-bubble.me {
  border-radius: 14px;
  border-top-right-radius: 5px;
  background: var(--bubble-me);
  color: #fff;
}

.profile-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.avatar-btn {
  position: relative;
  flex: 0 0 auto;
}

.edit-badge {
  position: absolute;
  right: -3px;
  bottom: -3px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  color: #08203c;
  background: var(--accent-2);
  border: 2px solid var(--bg);
}

.profile-info {
  flex: 1;
}

.bg-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.bg-item {
  position: relative;
  height: 118px;
  border-radius: 16px;
  overflow: hidden;
  border: 2px solid transparent;
  background: rgba(255, 255, 255, 0.05);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 8px;
  text-align: left;
  color: var(--ink-dim);
  font-size: 12px;
}

.bg-item img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 26%;
  opacity: 0.85;
}

.bg-item span {
  position: relative;
  z-index: 1;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.7);
}

.bg-item.active {
  border-color: var(--accent-2);
  box-shadow: 0 0 0 3px rgba(139, 224, 255, 0.18);
}

.bg-item.upload {
  align-items: center;
  justify-content: center;
  border: 1.5px dashed rgba(160, 198, 255, 0.3);
  color: var(--ink-faint);
}

.bg-item.upload .plus {
  font-size: 24px;
  line-height: 1;
  color: var(--accent-2);
}

.range {
  width: 100%;
  accent-color: var(--accent);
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
