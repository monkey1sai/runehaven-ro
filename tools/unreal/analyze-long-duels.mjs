import {readFile, writeFile, mkdir, readdir} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync, gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {diagnoseBout, compareThirtySecondPrefix} from './duel-diagnostics.mjs';

const [runArg, oldArg, outArg, manifestArg] = process.argv.slice(2);
assert(runArg && oldArg && outArg && manifestArg,
  'Usage: node analyze-long-duels.mjs <Saved long run> <frozen 30s comparison directory> <new output> <source-manifest.json>');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), project = resolve(root, 'unreal/Runehaven');
const run = resolve(runArg), oldDir = resolve(oldArg), out = resolve(outArg), sourceManifest = resolve(manifestArg);
const sourceCopy = sourceManifest.replace(/-manifest\.json$/, ''); assert.notEqual(sourceCopy, sourceManifest);
const hash = b => createHash('sha256').update(b).digest('hex').toUpperCase();
const json = b => JSON.parse(b.toString(b[0] === 0xff && b[1] === 0xfe ? 'utf16le' : 'utf8').replace(/^\uFEFF/, ''));
const read = async path => json(await readFile(path));
const [headerBytes, summaryBytes, oldHeaderBytes, oldSummaryBytes, sourceBytes, oldManifestBytes] = await Promise.all([
  readFile(resolve(run, 'header.json')), readFile(resolve(run, 'summary.json')), readFile(resolve(oldDir, 'header.json')),
  readFile(resolve(oldDir, 'summary.json')), readFile(sourceManifest), readFile(resolve(oldDir, 'manifest.json'))]);
const header = json(headerBytes), summary = json(summaryBytes), oldHeader = json(oldHeaderBytes), oldSummary = json(oldSummaryBytes);
assert.equal(summary.headerSha256, hash(headerBytes)); assert.equal(oldSummary.headerSha256, hash(oldHeaderBytes));
const expected = structuredClone(oldHeader.comparison); expected.version = 'RH-UE-LONG-COMPARE-v1'; expected.durationMs = 120000;
assert.deepEqual(header.comparison, expected); assert.deepEqual(header.inventory, oldHeader.inventory);
for (const key of ['tactics', 'catalog', 'attack']) assert.deepEqual(header[key], oldHeader[key], `${key} gameplay drift`);
for (const s of [summary, oldSummary]) {assert.equal(s.expected, 396); assert.equal(s.recorded, 396); assert.equal(s.cases.length, 396);}
const oldManifest = new Map(json(oldManifestBytes).map(s => [s.path, s]));
for (const [name, bytes] of [['header.json', oldHeaderBytes], ['summary.json', oldSummaryBytes]]) assert.equal(hash(bytes), oldManifest.get(name).sha256);
const sourceFiles = json(sourceBytes), sourcePaths = new Set(sourceFiles.map(s => s.path.replaceAll('\\', '/')));
const headerPaths = new Map(header.sources.map(s => [s.path.replaceAll('\\', '/'), s.sha256]));
assert.equal(headerPaths.size, header.sources.length, 'Duplicate header source');
for (const name of (await readdir(resolve(project, 'Source/Runehaven'))).filter(n => /\.(cpp|h)$/.test(n))) {
  assert(headerPaths.has(`Source/Runehaven/${name}`), `Header missing ${name}`);
  assert(sourcePaths.has(`unreal/Runehaven/Source/Runehaven/${name}`), `Frozen manifest missing ${name}`);
}
for (const s of sourceFiles) {
  assert.equal(hash(await readFile(resolve(root, s.path))), s.sha256, `Current drift: ${s.path}`);
  assert.equal(hash(await readFile(resolve(sourceCopy, s.path))), s.sha256, `Frozen drift: ${s.path}`);
}
for (const s of header.sources) {
  assert.equal(hash(await readFile(resolve(project, s.path))), s.sha256, `Header drift: ${s.path}`);
  assert.equal(sourceFiles.find(f => f.path.replaceAll('\\', '/') === `unreal/Runehaven/${s.path.replaceAll('\\', '/')}`)?.sha256, s.sha256);
}
assert.equal((await readdir(resolve(run, 'cases'))).filter(n => n.endsWith('.json')).length, 396);
await mkdir(out); await mkdir(resolve(out, 'cases'));
const manifest = [], rows = [], seen = new Set();
const write = async (name, bytes) => {await writeFile(resolve(out, name), bytes); manifest.push({path: name, sha256: hash(bytes), bytes: bytes.length});};
const writeJson = (name, data) => write(name, Buffer.from(JSON.stringify(data, null, 2) + '\n'));
await write('header.json', headerBytes); await write('summary.json', summaryBytes); await write('source-manifest.json', sourceBytes);
await writeJson('binding.json', {sourceManifestSha256: hash(sourceBytes), oldManifestSha256: hash(oldManifestBytes),
  oldHeaderSha256: hash(oldHeaderBytes), oldSummarySha256: hash(oldSummaryBytes),
  compiledDllSha256: headerPaths.get('Binaries/Win64/UnrealEditor-Runehaven.dll'), fullHeaderVerified: true});
for (const [i, entry] of summary.cases.entries()) {
  const id = entry.input.caseId; assert(/^[a-z0-9-]+$/.test(id) && !seen.has(id)); seen.add(id);
  assert.deepEqual(entry.input, header.inventory[i]); assert.deepEqual(entry.input, oldSummary.cases[i].input);
  assert(entry.verified && entry.chunkReplayEqual, `Failed long case ${id}`);
  const file = `cases/${id}.json`; assert.equal(entry.artifact, file);
  const bytes = await readFile(resolve(run, file)); assert.equal(hash(bytes), entry.artifactSha256);
  const full = json(bytes); assert(full.verified && full.chunkReplayEqual); assert.deepEqual(full.input, entry.input);
  const oldGzip = await readFile(resolve(oldDir, `${file}.gz`)), oldRecord = oldManifest.get(`${file}.gz`);
  assert.equal(hash(oldGzip), oldRecord.sha256); const oldBytes = gunzipSync(oldGzip);
  assert.equal(hash(oldBytes), oldRecord.decodedSha256); assert.equal(hash(oldBytes), oldSummary.cases[i].artifactSha256);
  const old = json(oldBytes); assert(old.verified && old.chunkReplayEqual);
  for (const actor of ['player', 'enemy']) assert.equal(full[`${actor}Issued`].profile.ledger.spent, 135);
  compareThirtySecondPrefix(full, old);
  const diagnostic = diagnoseBout(full), priorDiagnostic = diagnoseBout(old);
  rows.push({input: entry.input, outcome: entry.outcome, priorOutcome: oldSummary.cases[i].outcome,
    durationMs: entry.durationMs, diagnostic, priorDiagnostic});
  assert.equal(diagnostic.durationMs, entry.durationMs);
  const compressed = gzipSync(bytes, {level: 9}); assert.equal(hash(gunzipSync(compressed)), hash(bytes));
  await write(`${file}.gz`, compressed); manifest.at(-1).decodedSha256 = hash(bytes);
}
const aggregate = list => {
  const sum = fn => list.reduce((n, row) => n + fn(row), 0);
  const actors = Object.fromEntries(['player', 'enemy'].map(id => {
    const ms = sum(r => r.diagnostic.actors[id].aliveMs), low = sum(r => r.diagnostic.actors[id].lowResourceMs);
    const windows = list.flatMap(r => r.diagnostic.windows).filter(w => w.actor === id);
    return [id, {aliveMs: ms, lowResourceMs: low, lowResourceFraction: ms ? low / ms : 0,
      spent: sum(r => r.diagnostic.actors[id].spent), restored: sum(r => r.diagnostic.actors[id].restored),
      recoverStarted: sum(r => r.diagnostic.actors[id].recoverStarted), recoverCompleted: sum(r => r.diagnostic.actors[id].recoverCompleted),
      recoverCancelled: sum(r => r.diagnostic.actors[id].recoverCancelled), recoverInterrupted: sum(r => r.diagnostic.actors[id].recoverInterrupted),
      windows: windows.length, followedWindows: windows.filter(w => w.firstDamageDelayMs !== null).length,
      fullWindows: windows.filter(w => w.observedMs === 5000).length,
      fullEmptyWindows: windows.filter(w => w.observedMs === 5000 && w.firstDamageDelayMs === null).length}];
  }));
  return {n: list.length, playerDeaths: sum(r => +(r.outcome === 'player-dead')),
    enemyDeaths: sum(r => +(r.outcome === 'enemy-dead')), timeouts: sum(r => +(r.outcome === 'timeout')),
    priorTimeouts: sum(r => +(r.priorOutcome === 'timeout')), meanDurationMs: list.length ? sum(r => r.durationMs) / list.length : null, actors};
};
const groups = {baseline: 72, mixed: 36, 'swapped-spawns': 72, 'extra-seed': 216};
for (const [group, n] of Object.entries(groups)) assert.equal(rows.filter(r => r.input.group === group).length, n);
const aggregates = {all: aggregate(rows), groups: {}, jobs: [], concentrated: [], mixed: [], styles: []};
for (const group of Object.keys(groups)) aggregates.groups[group] = aggregate(rows.filter(r => r.input.group === group));
for (const p of expected.jobs) for (const e of expected.jobs) {
  const pair = rows.filter(r => r.input.playerInput.job === p && r.input.enemyInput.job === e);
  aggregates.jobs.push({player: p, enemy: e, ...aggregate(pair)});
  for (const preset of expected.concentrated) aggregates.concentrated.push({player: p, enemy: e, preset: preset.id,
    ...aggregate(pair.filter(r => ['baseline', 'extra-seed'].includes(r.input.group) && r.input.preset === preset.id))});
  for (const preset of expected.mixed) aggregates.mixed.push({player: p, enemy: e, preset: preset.id,
    ...aggregate(pair.filter(r => r.input.group === 'mixed' && r.input.preset === preset.id))});
}
for (const style of expected.styles) aggregates.styles.push({style, ...aggregate(rows.filter(r => r.input.enemyStyle === style))});
await writeJson('diagnostics.json', rows); await writeJson('aggregates.json', aggregates);
await writeJson('verification.json', {cases: rows.length, prefixesEqual: rows.length, ledgersAndHP: rows.length,
  fullReplaysEqual: rows.length, currentAndFrozenSourcesEqual: true, oldArtifactsHashChecked: true});
await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({out, all: aggregates.all, jobs: aggregates.jobs, manifestSha256: hash(await readFile(resolve(out, 'manifest.json')))}, null, 2));
