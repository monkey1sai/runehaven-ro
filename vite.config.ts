import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    host: '127.0.0.1'
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      input: { main: 'index.html', worldBlockout: 'world-blockout.html', foundation: 'foundation.html', pvp: 'pvp.html', pvpData: 'pvp-data.html', combat: 'combat.html', duel: 'duel.html', sourceStudy: 'source-study.html' }
    }
  }
});
