import { defineConfig } from 'vite';
// base './' : sayt istalgan papkada ishlaydi (GitHub Pages ham)
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
