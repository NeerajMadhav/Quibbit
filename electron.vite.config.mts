import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const native = ['electron', 'sherpa-onnx-node', 'node-llama-cpp', 'pdfjs-dist', /^pdfjs-dist\//, 'mammoth', /^node:/];

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        external: native,
        // Each helper runs in its own process, so a crash there cannot stop the character or reminders.
        input: {
          index: resolve('src/main/index.ts'),
          'speech-worker': resolve('src/speech/worker.ts'),
          'llm-worker': resolve('src/ai/llm-worker.ts'),
          'document-worker': resolve('src/features/documents/worker.ts'),
        },
      },
    },
  },
  preload: { build: { rollupOptions: { input: { index: resolve('src/preload/index.ts') }, output: { format: 'cjs', entryFileNames: '[name].cjs' } } } },
  renderer: {
    root: 'src/renderer',
    plugins: [react()],
    build: { outDir: resolve('out/renderer'), rollupOptions: { input: { pet: resolve('src/renderer/pet/index.html'), ball: resolve('src/renderer/ball/index.html'), panel: resolve('src/renderer/panel/index.html') } } },
  },
});
