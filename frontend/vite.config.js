import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // @solana/web3.js (e dependências dele) foram escritos assumindo o ambiente Node (`global`,
  // além do `Buffer` já polyfillado em main.jsx) — sem isso, algumas chamadas quebram no navegador.
  define: { global: 'globalThis' },
});
