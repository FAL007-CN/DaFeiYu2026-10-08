import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'chat', component: () => import('./pages/ChatPage.vue'), meta: { tab: 'chat' } },
    { path: '/diary', name: 'diary', component: () => import('./pages/DiaryPage.vue'), meta: { tab: 'diary' } },
    { path: '/memory', name: 'memory', component: () => import('./pages/MemoryPage.vue'), meta: { tab: 'memory' } },
    { path: '/settings', name: 'settings', component: () => import('./pages/SettingsPage.vue'), meta: { tab: 'settings' } },
    { path: '/profile', name: 'profile', component: () => import('./pages/ProfilePage.vue'), meta: { tab: 'settings' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

export default router
