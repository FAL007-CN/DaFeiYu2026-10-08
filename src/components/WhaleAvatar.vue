<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { assetUrl } from '../core/assets'

const props = withDefaults(defineProps<{ size?: number; src?: string; ring?: boolean }>(), {
  size: 38,
  src: 'whale-default',
  ring: false,
})

const failed = ref(false)
const url = computed(() => assetUrl(props.src, 'avatar'))
watch(
  () => props.src,
  () => (failed.value = false),
)
</script>

<template>
  <span class="avatar" :class="{ ring }" :style="{ width: size + 'px', height: size + 'px' }">
    <img v-if="url && !failed" :src="url" alt="" @error="failed = true" />
    <svg v-else viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="whaleBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#7fd4ff" />
          <stop offset="1" stop-color="#2f6fe0" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#whaleBody)" />
      <path
        d="M15 34c0-8.3 7-15 16-15 6.6 0 12.2 3.7 14.5 9.1 1.4.2 2.5 1.3 2.5 2.7 0 1.6-1.4 2.9-3.1 2.9H46c-1 6-6.5 10.5-13.1 10.5-9 0-17.9-2.2-17.9-10.2Z"
        fill="#eaf6ff"
        opacity=".92"
      />
      <path d="M44 28c2.4-2.2 5.2-2.2 7.2-.6-.8 2.4-2.6 4.1-5 4.6" fill="#eaf6ff" opacity=".92" />
      <circle cx="28" cy="33" r="2.3" fill="#1c3f74" />
      <path d="M20 41c3 2.2 6.4 3.3 10.2 3.3 3.2 0 6.2-.8 8.8-2.4" stroke="#1c3f74" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".55" />
      <path d="M26 15c-1.4-2.6-1.4-5.2 0-7.6 1.6 2.2 2 4.4 1.2 6.6" fill="#bfe9ff" opacity=".8" />
    </svg>
  </span>
</template>

<style scoped>
.avatar {
  flex: 0 0 auto;
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: linear-gradient(135deg, #2f6fe0, #7fd4ff);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}

.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.avatar.ring {
  box-shadow: 0 0 0 2px rgba(139, 224, 255, 0.55), 0 6px 16px rgba(0, 0, 0, 0.3);
}
</style>
