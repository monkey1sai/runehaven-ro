// Private review fixture. Leave the checked-in harbor scene and other working trees untouched.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [fixture, sourceWorktree] = process.argv.slice(2).map(file => path.resolve(file));
const root = path.resolve(fixture);
const deps = path.join(sourceWorktree, 'node_modules');
const { createServer } = await import(pathToFileURL(path.join(deps, 'vite/dist/node/index.js')));
const definition = {
  name: 'ferry-west-bank-scrub.glb',
  sha: '2f9f7d63db8be17ef5b976c16906dbb5f8ad3dfa9a8e565484f66e337f3b5b77',
  placements: [{ position: [0, -.6324735, 0], yaw: Math.PI, scale: 1 }],
};

function replaceOnce(source, old, next) {
  assert.equal(source.split(old).length, 2, 'Review fixture changed around ' + old);
  return source.replace(old, next);
}

function candidateStage(source) {
  source = replaceOnce(source, '{ferry-riparian-ash,ferry-bank-scrub}', '{ferry-riparian-ash,ferry-bank-scrub,ferry-west-bank-scrub}');
  source = replaceOnce(source, '  let useFoliage = false;', '  let useFoliage = false;\n  let useLowWestBank = false;');
  source = replaceOnce(source,
    '    return \' ｜ 渡口 3 棵梣樹／18 片原灌木 · \' + foliage.map',
    '    return \' ｜ 渡口 3 棵梣樹／18 片原灌木 · \' + foliage.filter(item => useLowWestBank || item.name !== ' +
      JSON.stringify(definition.name) + ').map');
  source = replaceOnce(source,
    'item.model.setEnabled(scenery && useFoliage);',
    'item.model.setEnabled(scenery && useFoliage && (useLowWestBank || item.name !== ' + JSON.stringify(definition.name) + '));');
  source = replaceOnce(source,
    "      const candidate = foliageMode.value === 'candidate';",
    "      const candidate = foliageMode.value !== 'original';\n" +
    "      const low = foliageMode.value === 'low-west';\n" +
    "      const legacyCopse = props.find(item => item.name === 'ferry-lookdev.glb' && item.hash === ferryFoliage.overlay)\n" +
    "        ?.model.getChildTransformNodes().find(node => node.name === 'Lookdev_Foothill_Copses');\n" +
    "      if (!legacyCopse) throw new Error('缺少渡口既有坡腳灌叢');");
  source = replaceOnce(source,
    'const definitions = [ferryFoliage.trees, ferryFoliage.scrub];',
    'const definitions = [ferryFoliage.trees, ferryFoliage.scrub, ' + JSON.stringify(definition) + '];');
  source = replaceOnce(source,
    '          original.setEnabled(!candidate);\n          useFoliage = candidate;',
    '          original.setEnabled(!candidate);\n' +
    '          legacyCopse.setEnabled(!low);\n' +
    '          useFoliage = candidate;\n' +
    '          useLowWestBank = low;');
  source = replaceOnce(source,
    "      foliageMode.value = useFoliage ? 'candidate' : 'original';",
    "      foliageMode.value = useLowWestBank ? 'low-west' : useFoliage ? 'candidate' : 'original';");
  source = replaceOnce(source, '    useFoliage = false;',
    '    useFoliage = false;\n    useLowWestBank = false;');
  return source;
}

const app = '/tools/shore-model-stage/';
const original = await readFile(path.join(root, 'tools/shore-model-stage/index.html'), 'utf8');
const html = replaceOnce(original,
  '<option value="candidate">三棵梣樹候選</option>',
  '<option value="candidate">三棵梣樹候選</option>\n          <option value="low-west">低矮西岸灌木候選</option>');
const stagePath = '/src/scenes/harbor/model-stage.ts';
const stage = candidateStage(await readFile(path.join(root, stagePath.slice(1)), 'utf8'));
const server = await createServer({
  root,
  configFile: false,
  publicDir: path.join(sourceWorktree, 'public'),
  cacheDir: path.join(root, 'vite-cache'),
  resolve: {
    alias: Object.fromEntries(['@babylonjs/core', '@babylonjs/loaders'].map(name => [name, path.join(deps, name).replaceAll('\\', '/')])),
  },
  optimizeDeps: { exclude: ['@babylonjs/core', '@babylonjs/loaders'] },
  plugins: [{
    name: 'private-ferry-west-bank-comparison',
    enforce: 'pre',
    load(id) {
      return id.replaceAll('\\', '/').endsWith(stagePath) ? stage : undefined;
    },
    configureServer(vite) {
      vite.middlewares.use(async (request, response, next) => {
        if (request.url?.split('?')[0] !== app) return next();
        response.writeHead(200, { 'Content-Type': 'text/html;charset=UTF-8' });
        response.end(await vite.transformIndexHtml(app, html));
      });
    },
  }],
  server: { host: '127.0.0.1', port: 5270, strictPort: true, watch: null },
});

await server.listen();
console.log('Private ferry compare http://127.0.0.1:5270' + app);
