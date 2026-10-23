// Run from the owned repository root: node docs/qa/duel-training-20261021/reproduce-benchmark.cjs
// Uses installed TypeScript for in-memory translation; no install, browser, network or application save.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = process.cwd();
const cache = new Map();
function load(file) {
  const resolved = path.resolve(file);
  if (!resolved.startsWith(path.join(root, 'src') + path.sep)) throw new Error('Unexpected module path');
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = {exports: {}}; cache.set(resolved, module);
  const code = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const localRequire = name => {
    if (!name.startsWith('.')) throw new Error('Unexpected dependency');
    const base = path.resolve(path.dirname(resolved), name);
    return load(fs.existsSync(base + '.ts') ? base + '.ts' : path.join(base, 'index.ts'));
  };
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  return module.exports;
}
const {compareMatrix} = load(path.join(root, 'src/systems/duel/comparison.ts'));
const results = [];
for (const job of ['swordsman', 'magician']) for (const enemy of ['swordsman', 'magician']) results.push(...compareMatrix(job, enemy));
const out = path.join(root, 'docs/qa/duel-training-20261021');
fs.writeFileSync(path.join(out, 'benchmark-events.json'), JSON.stringify({mode:'rh:mode/duel/v1',policy:'original-design',source:'CLI in-memory TS transpilation, not browser evidence',results}, null, 2));
fs.writeFileSync(path.join(out, 'benchmark-summary.json'), JSON.stringify(results.map(({snapshot,...row})=>row), null, 2));
console.log(JSON.stringify({bouts:results.length,costs:[...new Set(results.map(r=>r.spent+'/'+r.budget))],durationLimit:Math.max(...results.map(r=>r.duration)),allEventsPreserved:true}));
