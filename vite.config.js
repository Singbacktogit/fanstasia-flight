import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5199, strictPort: true, host: 'localhost' },
  build: { chunkSizeWarningLimit: 1200 },
});
