/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Local dev: the API runs on 8080 (mvn spring-boot:run or docker compose).
    proxy: { '/api': 'http://localhost:8080' },
  },
  build: { sourcemap: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/rum.ts'],
      thresholds: { lines: 85, branches: 80, functions: 85 },
    },
  },
});
