<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
const current = computed(() => (route.meta.tab as string) || 'chat')

const tabs = [
  { key: 'chat', label: '聊天', to: '/' },
  { key: 'diary', label: '日记', to: '/diary' },
  { key: 'memory', label: '记忆', to: '/memory' },
  { key: 'settings', label: '小屋', to: '/settings' },
]
</script>

<template>
  <nav class="tab-bar">
    <button
      v-for="t in tabs"
      :key="t.key"
      class="tab-item"
      :class="{ active: current === t.key }"
      @click="router.push(t.to)"
    >
      <span class="tab-icon">
        <svg v-if="t.key === 'chat'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3.5 12.5c0-4 3.6-7 8.5-7s8.5 3 8.5 7-3.6 7-8.5 7c-1 0-2-.1-2.9-.4L5 21l.9-2.9c-1.5-1.3-2.4-3.2-2.4-5.6Z" />
          <path d="M8.5 12.4h.01M12 12.4h.01M15.5 12.4h.01" />
        </svg>
        <svg v-else-if="t.key === 'diary'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z" />
          <path d="M8 7.5h7M8 11h7M8 14.5h4" />
        </svg>
        <svg v-else-if="t.key === 'memory'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 20.5c-4.4 0-8-3.2-8-7.2 0-2 .9-3.8 2.4-5.1A3.4 3.4 0 0 1 12 5a3.4 3.4 0 0 1 5.6 3.2c1.5 1.3 2.4 3.1 2.4 5.1 0 4-3.6 7.2-8 7.2Z" />
          <path d="M9.2 11.6c1 .8 1.9 1.2 2.8 1.2s1.8-.4 2.8-1.2M9 15.4c2 1 4 1 6 0" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-5.5H10V21H5a1 1 0 0 1-1-1v-9.5Z" />
        </svg>
      </span>
      <span>{{ t.label }}</span>
    </button>
  </nav>
</template>
