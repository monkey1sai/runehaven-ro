import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { harborAssets, harborCreatures, harborHeroes } from './src/data/world/harbor-assets';
import { harborMillEffects } from './src/data/world/harbor-mill-effects';

const pagesFileLimit = 25 * 1024 * 1024;

function pagesRelease(): Plugin {
  return {
    name: 'runehaven-pages-release',
    transformIndexHtml: (html) => html
      .replace(/^ *<a id="(?:scale-map|legacy)"[^\n]*\n/gm, ''),
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const groups = [harborAssets, harborCreatures, harborHeroes, harborMillEffects];
        for (const group of groups) {
          for (const { url } of Object.values(group)) {
            if (!/^\/assets\/world\/harbor\/[a-z0-9/-]+\.glb$/.test(url)) {
              this.error(`Invalid harbor GLB path: ${url}`);
            }
            const source = readFileSync(`public${url}`);
            if (source.length > pagesFileLimit) this.error(`Pages 25 MiB file limit: ${url}`);
            if (source.length < 20 || source.toString('ascii', 0, 4) !== 'glTF'
                || source.readUInt32LE(4) !== 2 || source.readUInt32LE(8) !== source.length) {
              this.error(`Invalid GLB or unhydrated Git LFS object: public${url}`);
            }
            this.emitFile({ type: 'asset', fileName: url.slice(1), source });
          }
        }
        const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ commit }) + '\n' });
        this.emitFile({
          type: 'asset', fileName: '404.html',
          source: '<!doctype html><meta charset="utf-8"><title>找不到頁面</title><p>找不到頁面</p><a href="/">返回 Runehaven</a>',
        });
        for (const file of Object.values(bundle)) {
          const source = file.type === 'chunk' ? file.code : file.source;
          if (Buffer.byteLength(source) > pagesFileLimit) this.error(`Pages 25 MiB file limit: ${file.fileName}`);
        }
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  publicDir: mode === 'pages' ? false : 'public',
  plugins: mode === 'pages' ? [pagesRelease()] : [],
  server: {
    port: 5173,
    host: '127.0.0.1'
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      input: mode === 'pages'
        ? 'index.html'
        : { main: 'index.html', worldBlockout: 'world-blockout.html', foundation: 'foundation.html', pvp: 'pvp.html', pvpData: 'pvp-data.html', combat: 'combat.html', duel: 'duel.html', sourceStudy: 'source-study.html' }
    }
  }
}));
