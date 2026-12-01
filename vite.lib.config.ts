import { defineConfig } from 'vite';

// Builds the drop-in sunlight layer as one self-contained script: dist/lib/sunlight.js
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/lib',
    emptyOutDir: false,
    lib: { entry: 'src/sunlight/auto.ts', name: 'LightLabSunlight', formats: ['iife'], fileName: () => 'sunlight.js' },
  },
});
