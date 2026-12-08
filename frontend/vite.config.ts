import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 브라우저에는 같은 출처로 보이게 한다. 배포에서는 Vercel rewrites가 같은 일을 한다.
    proxy: {
      // 다른 포트의 백엔드에 붙일 때는 API_PROXY_TARGET을 설정한다.
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:8080',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    // 느린 CI에서는 첫 화면을 그리는 테스트가 5초를 넘길 수 있다.
    testTimeout: 15000,
  },
})
