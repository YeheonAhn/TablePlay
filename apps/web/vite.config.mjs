import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve: command === 'serve' ? {
    alias: {
      'react/jsx-runtime': resolve(process.cwd(), '../../node_modules/react/cjs/react-jsx-runtime.development.js'),
      'react/jsx-dev-runtime': resolve(process.cwd(), '../../node_modules/react/cjs/react-jsx-dev-runtime.development.js'),
      react: resolve(process.cwd(), '../../node_modules/react/cjs/react.development.js'),
      'react-dom/client': resolve(process.cwd(), '../../node_modules/react-dom/cjs/react-dom-client.development.js'),
      'react-dom': resolve(process.cwd(), '../../node_modules/react-dom/cjs/react-dom.development.js'),
      scheduler: resolve(process.cwd(), '../../node_modules/scheduler/cjs/scheduler.development.js'),
    },
  } : undefined,
  server: { fs: { strict: false } },
}));
