import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5273,
  },
  build: {
    target: 'es2019',
    assetsInlineLimit: 0,
  },
})
