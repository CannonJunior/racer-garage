import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  root: '.',
  publicDir: 'assets',
  build: {
    lib: {
      entry: resolve(__dirname, 'src/main.js'),
      name: 'RacerGarage',
      fileName: (format) => `racer-garage.${format}.js`,
      formats: ['es', 'umd']
    },
    rollupOptions: {
      external: [],
      output: {
        globals: {}
      }
    },
    outDir: 'dist',
    sourcemap: true
  },
  server: {
    port: 8119,
    open: true
  },
  preview: {
    port: 8119
  }
});
