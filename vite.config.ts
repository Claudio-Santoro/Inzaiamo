import { defineConfig } from 'vite';

// Top-level await (init di Rapier e WebGPU) richiede ES2022.
export default defineConfig({ build: { target: 'es2022' } });
