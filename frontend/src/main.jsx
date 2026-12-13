import { Buffer } from 'buffer';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './i18n/index.js';
import App from './App.jsx';

// @solana/web3.js foi escrito assumindo o `Buffer` global do Node; no navegador (Vite não
// polyfilla isso por padrão) ele quebra com "Expected Buffer" ao montar/assinar transações.
window.Buffer = window.Buffer ?? Buffer;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
