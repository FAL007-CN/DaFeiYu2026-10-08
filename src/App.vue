<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import TabBar from './components/TabBar.vue'
import { db } from './core/store'

const route = useRoute()
const hideTab = computed(() => route.meta.hideTab === true)

watchEffect(() => {
  document.documentElement.dataset.accent = db.theme.accent
  document.documentElement.style.setProperty('--font-scale', String(db.theme.fontScale || 1))
})
</script>

<template>
  <div class="app-stage">
    <div class="app-orbs" aria-hidden="true">
      <span class="orb orb-1"></span>
      <span class="orb orb-2"></span>
      <span class="orb orb-3"></span>
    </div>

    <main class="app-shell" :class="{ 'with-tab': !hideTab }">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <keep-alive>
            <component :is="Component" />
          </keep-alive>
        </transition>
      </router-view>
    </main>

    <TabBar v-if="!hideTab" />
  </div>
</template>
