import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('./pilot', import.meta.url)),
  base: '/portal/',
  appType: 'mpa',
  plugins: [vue()],
  build: {
    outDir: fileURLToPath(new URL('./dist-pilot', import.meta.url)),
    emptyOutDir: true,
    assetsDir: 'pilot-assets',
    manifest: true,
    rolldownOptions: {
      input: [
        fileURLToPath(new URL('./pilot/index.html', import.meta.url)),
        fileURLToPath(new URL('./pilot/tasks.html', import.meta.url)),
        fileURLToPath(new URL('./pilot/analytics.html', import.meta.url)),
        fileURLToPath(new URL('./pilot/employee.html', import.meta.url)),
      ],
    },
  },
});
