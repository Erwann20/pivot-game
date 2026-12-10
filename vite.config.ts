/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    // agents' worktrees live in .claude/; the balance report only runs with `pnpm sim`
    exclude: ['**/node_modules/**', '.claude/**', 'dist/**', ...(process.env.SIM ? [] : ['src/engine/balance/**'])],
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // index.html = the game; style.html = the art direction prototype (reference for the 3D);
      // panels.html = demo of the management panels with a hand-filled game; scene.html = test page of the 3D office
      input: { main: 'index.html', style: 'style.html', panels: 'panels.html', scene: 'scene.html' },
    },
  },
});
