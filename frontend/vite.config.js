import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 개발할 때(npm run dev)는 화면을 5174 포트에서 띄우고, /api 요청은 FastAPI(8001)로 넘긴다.
// 배포용(npm run build)은 dist/ 폴더에 만들어지고, FastAPI가 그 폴더를 그대로 보여준다.
export default defineConfig({
  plugins: [react()],
  build: {
    // CSS는 전역 캐스케이드 순서(style → design-v2 → … → palette → mintlify)가 중요하므로 한 파일로 유지한다.
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        // React 런타임을 별도 vendor 청크로 분리해 앱 배포 시 브라우저 캐시 적중률을 높인다.
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
            return 'vendor';
          }
        },
      },
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    // Preserve the browser Host so the API can verify same-origin account writes.
    proxy: { '/api': { target: 'http://127.0.0.1:8001', changeOrigin: false } },
  },
});
