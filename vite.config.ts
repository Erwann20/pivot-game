import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // index.html = the game; style.html = the art direction prototype (reference for the 3D)
      input: { main: 'index.html', style: 'style.html' },
    },
  },
});
