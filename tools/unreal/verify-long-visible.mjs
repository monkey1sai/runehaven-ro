import {readFile, writeFile, mkdir, readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {diagnoseBout} from './duel-diagnostics.mjs';

const [inputArg, outArg] = process.argv.slice(2);
assert(inputArg && outArg, 'Usage: node verify-long-visible.mjs <Saved LongDuels run> <new QA output>');
const input = resolve(inputArg), out = resolve(outArg);
const hash = b => createHash('sha256').update(b).digest('hex').toUpperCase();
const json = b => JSON.parse(b.toString(b[0] === 255 && b[1] === 254 ? 'utf16le' : 'utf8').replace(/^\uFEFF/, ''));
const names = await readdir(input);
assert.equal(names.filter(n => /^bout-\d\.json$/.test(n)).length, 6);
const manifest = [], bouts = [];
await mkdir(out);
for (let i = 0; i < 6; i++) {
  const name = `bout-${i}.json`, bytes = await readFile(resolve(input, name)), b = json(bytes);
  assert.equal(b.bout, i); assert.equal(b.result, 'complete'); assert.equal(b.phase, 'ended');
  assert.equal(b.playerJob, i < 3 ? 'magician' : 'swordsman'); assert.equal(b.enemyJob, 'magician');
  assert.equal(b.style, ['aggressive', 'defensive', 'deceptive'][i % 3]);
  assert(b.core.now > 0 && b.core.now <= 120000);
  assert(b.core.now === 120000 || b.core.actors.some(a => a.health === 0), 'Not a normal terminal');
  for (const id of ['player', 'enemy']) {
    const profile = b[`${id}Issued`].profile;
    const sword = id === 'player' && i >= 3;
    assert.equal(profile.job, sword ? 'swordsman' : 'magician'); assert.equal(profile.ledger.spent, 135);
    assert.deepEqual(profile.stats, {str: sword ? 40 : 1, agi: 1, vit: 1, int: sword ? 1 : 40, dex: 1, luk: 1});
    // Independently require BOTH AI participants, not merely damage from one side.
    const toggles = b.training.filter(e => e.kind === 'ai-toggle' && e.actor === id);
    assert.equal(toggles.length, 1); assert.equal(toggles[0].enabled, true); assert.equal(toggles[0].at, 0);
    assert.equal(toggles[0].style, id === 'player' ? 'aggressive' : b.style);
    assert(b.training.some(e => e.kind === 'ai-execute' && e.actor === id), 'AI never acted');
  }
  const screenshotNames = b.screenshotPauses.map(p => p.screenshot);
  assert(screenshotNames.includes(`bout-${i}-start.png`) && screenshotNames.includes(`bout-${i}-result.png`));
  let lastClock = 0;
  for (const p of b.screenshotPauses) {
    assert(p.clock >= lastClock && p.clock <= b.core.now && p.wallSeconds >= 1);
    lastClock = p.clock; assert(/^bout-[0-5]-(start|result|30000ms|60000ms)\.png$/.test(p.screenshot));
    const image = await readFile(resolve(input, p.screenshot));
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  }
  bouts.push({bout: i, player: b.playerJob, enemy: b.enemyJob, style: b.style, durationMs: b.core.now,
    terminal: b.core.actors.find(a => a.health === 0)?.id ?? 'timeout', screenshots: screenshotNames, diagnostic: diagnoseBout(b)});
}
// Keep original JSON and PNG bytes, including all failures if present elsewhere.
for (const name of names) {
  const bytes = await readFile(resolve(input, name)); await writeFile(resolve(out, name), bytes);
  manifest.push({path: name, bytes: bytes.length, sha256: hash(bytes)});
}
const summary = Buffer.from(JSON.stringify({bouts, claim: 'Visible native UE scripted only; snapshot pauses alter movement input. Not natural OS controls, human audio, FPS or offline trace equivalence.'}, null, 2) + '\n');
await writeFile(resolve(out, 'verification.json'), summary); manifest.push({path: 'verification.json', bytes: summary.length, sha256: hash(summary)});
await writeFile(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({out, bouts: bouts.map(({diagnostic, ...rest}) => rest)}, null, 2));
