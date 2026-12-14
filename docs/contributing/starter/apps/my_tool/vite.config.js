import { basename } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// 폴더 이름이 곧 슬러그입니다. 폴더 이름을 바꾸면 아래 경로가 함께 바뀝니다.
const slug = basename(import.meta.dirname)

export default defineConfig({
  plugins: [vue()],
  base: `/ws/${slug}/`,
  build: {
    outDir: `../../frontend/public/ws/${slug}`,
    // 출력 폴더가 앱 폴더 밖이라 이 줄이 없으면 이전 산출물이 지워지지 않습니다.
    emptyOutDir: true
  },
  server: {
    // 로컬 Flask 로 보냅니다. 포트가 다르면 API_TARGET 환경 변수로 바꿉니다.
    proxy: { '/api': process.env.API_TARGET || 'http://localhost:5050' }
  }
})
