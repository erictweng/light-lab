import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Multi-page: one HTML entry per page. Studies get added here as they ship.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        roomWall: resolve(import.meta.dirname, 'studies/room-wall/index.html'),
        sunlight: resolve(import.meta.dirname, 'sunlight/index.html'),
      },
    },
  },
  preview: { host: '127.0.0.1', port: 4570, strictPort: true, allowedHosts: ['.ts.net'] },
  server: { host: '127.0.0.1', port: 4570, strictPort: true, allowedHosts: ['.ts.net'] },
});
