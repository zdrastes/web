import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/__foundation/',
  appType: 'mpa',
  plugins: [vue()],
  test: { include: ['tests/**/*.spec.ts'] },
});
