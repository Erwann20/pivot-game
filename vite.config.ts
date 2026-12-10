import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // index.html = the game; style.html = the art direction prototype (reference for the 3D);
      // panels.html = demo of the management panels with a hand-filled game (src/ui/panels/demo)
      input: { main: 'index.html', style: 'style.html', panels: 'panels.html' },
    },
  },
});
