import path from 'path';
import { defineConfig } from 'vite';

const protoRoot = import.meta.dirname;
const repoRoot = path.resolve(protoRoot, '../..');

export default defineConfig(({ command }) => ({
  root: protoRoot,
  base: './',
  resolve: {
    alias: {
      '@world': path.resolve(repoRoot, 'src/game'),
      '@types': path.resolve(repoRoot, 'src/types'),
    },
  },
  define:
    command === 'build'
      ? {
          'import.meta.env.DEV': 'false',
          'import.meta.env.PROD': 'true',
        }
      : undefined,
  optimizeDeps: {
    exclude: ['@babylonjs/havok'],
  },
  build: {
    outDir: path.resolve(repoRoot, 'dist-prototype'),
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 3200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@babylonjs/havok')) return 'babylon-havok';
          if (id.includes('@babylonjs/core')) return 'babylon-core';
        },
      },
    },
  },
  server: {
    port: 3001,
    host: '0.0.0.0',
    hmr: false,
  },
}));
