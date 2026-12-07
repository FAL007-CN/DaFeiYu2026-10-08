import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './styles/theme.css'
import { initStore } from './core/store'
import { startScheduler } from './core/scheduler'

async function boot() {
  await initStore()
  createApp(App).use(router).mount('#app')
  startScheduler()
}

boot()
