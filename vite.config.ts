import { defineConfig } from 'vite';

// Top-level await (init di Rapier e WebGPU) richiede ES2022.
// prova.html: determinismo e tempi della fisica sul telefono (vedi scripts/determinismo.mjs).
export default defineConfig({ build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', prova: 'prova.html', audio: 'audio.html' } } } });
