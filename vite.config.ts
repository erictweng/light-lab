import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Multi-page: one HTML entry per page. Studies get added here as they ship.
export default defineConfig({
  build: {
    chunkSizeWarningLimit: 900, // three.js core (~195 kB gz) is the only big chunk
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        roomWall: resolve(import.meta.dirname, 'studies/room-wall/index.html'),
        sunlight: resolve(import.meta.dirname, 'sunlight/index.html'),
        sun: resolve(import.meta.dirname, 'studies/sun/index.html'),
        sunR3f: resolve(import.meta.dirname, 'studies/sun/r3f.html'),
        cookie: resolve(import.meta.dirname, 'studies/cookie/index.html'),
        softShadows: resolve(import.meta.dirname, 'studies/soft-shadows/index.html'),
        godRays: resolve(import.meta.dirname, 'studies/god-rays/index.html'),
      },
    },
  },
  preview: { host: '127.0.0.1', port: 4570, strictPort: true, allowedHosts: ['.ts.net'] },
  server: { host: '127.0.0.1', port: 4570, strictPort: true, allowedHosts: ['.ts.net'] },
});
