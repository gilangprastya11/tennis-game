import { defineConfig } from 'vite';
export default defineConfig({
  root: 'client',
  build: { outDir: '../dist', emptyOutDir: true, assetsDir: 'js', chunkSizeWarningLimit: 1200 },
});
