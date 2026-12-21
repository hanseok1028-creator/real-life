import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' — 정적 호스팅, Capacitor 앱 번들(WebView) 등 하위 경로에서도 동작하도록 상대 경로 사용
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: true,
  },
  preview: {
    host: true,
  },
});
