import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages(하위 경로)에서도 동작하도록 상대 경로로 빌드
  base: './',
  build: {
    chunkSizeWarningLimit: 2000, // Phaser 자체가 커서 경고 기준을 올림
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
} as Parameters<typeof defineConfig>[0]);
