<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChatTurn } from '../core/types'
import { db } from '../core/store'
import { stickerFile, assetUrl } from '../core/assets'
import { formatTime } from '../core/image'
import WhaleAvatar from './WhaleAvatar.vue'

const props = defineProps<{ turn: ChatTurn }>()
const emit = defineEmits<{ (e: 'openDiary'): void }>()

const showThink = ref(false)
const isDiary = computed(() => props.turn.kind === 'diary')
const isRadar = computed(() => props.turn.kind === 'radar')
const isGreeting = computed(() => props.turn.kind === 'greeting')
const hasReasoning = computed(() => !!(props.turn.reasoning && db.api.showThinking))
const stickerSrc = computed(() => (props.turn.sticker ? stickerFile(props.turn.sticker) : ''))
const imageSrc = computed(() => (props.turn.image ? props.turn.image : ''))
</script>

<template>
  <div v-if="turn.kind === 'system'" class="msg-system">
    <span>{{ turn.content }}</span>
  </div>

  <div v-else class="msg" :class="turn.role">
    <WhaleAvatar v-if="turn.role === 'assistant'" :size="34" :src="'whale-default'" />

    <div class="wrap">
      <div class="bubble" :class="[db.theme.bubble, { diary: isDiary, sticker: !!turn.sticker }]">
        <p v-if="turn.content" class="text">{{ turn.content }}</p>

        <img v-if="imageSrc" class="pic" :src="imageSrc" alt="图片" />

        <img v-if="stickerSrc" class="sticker-img" :src="stickerSrc" alt="贴纸" />

        <button v-if="isDiary" class="diary-link" @click="emit('openDiary')">去日记里看全文 →</button>
      </div>

      <div class="meta">
        <span v-if="isGreeting" class="tag">问候</span>
        <span v-else-if="isRadar" class="tag pink">主动</span>
        <span v-else-if="isDiary" class="tag mint">日记</span>
        <span>{{ formatTime(turn.ts) }}</span>
      </div>

      <button v-if="hasReasoning" class="think-toggle" @click="showThink = !showThink">
        {{ showThink ? '收起思考' : '看看她想了什么' }}
      </button>
      <div v-if="hasReasoning && showThink" class="think-body">{{ turn.reasoning }}</div>
    </div>

    <WhaleAvatar v-if="turn.role === 'user'" :size="34" :src="db.user.avatar" />
  </div>
</template>

<style scoped>
.msg {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin: 14px 0;
  animation: pop 0.22s ease;
}

.msg.user {
  flex-direction: row;
  justify-content: flex-end;
}

@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.wrap {
  max-width: 76%;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.msg.user .wrap {
  align-items: flex-end;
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
  -webkit-backdrop-filter: blur(16px);
}

.msg.user .bubble {
  color: #fff;
  background: var(--bubble-me);
  border-top-left-radius: 16px;
  border-top-right-radius: 6px;
  box-shadow: 0 8px 22px rgba(43, 110, 242, 0.28);
}

.bubble.sticker {
  padding: 6px;
  background: transparent;
  box-shadow: none;
  border: none;
}

.bubble.diary {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.97), rgba(232, 244, 255, 0.94));
}

.text {
  margin: 0;
  white-space: pre-wrap;
}

.pic {
  display: block;
  max-width: 210px;
  max-height: 260px;
  border-radius: 12px;
  margin-top: 6px;
}

.sticker-img {
  display: block;
  width: 128px;
  height: 128px;
  object-fit: contain;
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.22));
}

.diary-link {
  display: inline-block;
  margin-top: 8px;
  padding: 0;
  font-size: 12px;
  font-weight: 700;
  color: #2f6fe0;
}

.meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: rgba(233, 244, 255, 0.66);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.55);
  padding: 0 2px;
}

.tag {
  padding: 1px 6px;
  border-radius: 99px;
  background: rgba(90, 169, 255, 0.22);
  color: #b7e0ff;
  font-size: 10px;
}

.tag.pink {
  background: rgba(255, 158, 199, 0.2);
  color: #ffc4dd;
}

.tag.mint {
  background: rgba(111, 227, 182, 0.18);
  color: #a6f0d3;
}

.think-toggle {
  align-self: flex-start;
  padding: 0;
  font-size: 11px;
  color: rgba(200, 226, 255, 0.6);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.think-body {
  align-self: stretch;
  font-size: 12px;
  line-height: 1.6;
  color: rgba(214, 232, 255, 0.72);
  background: rgba(255, 255, 255, 0.06);
  border-left: 2px solid rgba(90, 169, 255, 0.45);
  border-radius: 8px;
  padding: 8px 10px;
  white-space: pre-wrap;
}

.msg-system {
  display: flex;
  justify-content: center;
  margin: 12px 0;
}

.msg-system span {
  font-size: 11.5px;
  color: rgba(214, 232, 255, 0.72);
  background: rgba(9, 26, 46, 0.6);
  border: 1px solid rgba(160, 198, 255, 0.12);
  padding: 5px 12px;
  border-radius: 99px;
  max-width: 84%;
  text-align: center;
}
</style>
