import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    conditions: ['@tacker/source'],
  },
  server: {
    host: 'localhost',
    port: 5280,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:4000', xfwd: true, timeout: 0, proxyTimeout: 0 },
    },
  },
});
