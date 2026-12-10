import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // style.html = art direction prototype (the game itself does not exist yet)
      input: { style: 'style.html' },
    },
  },
});
