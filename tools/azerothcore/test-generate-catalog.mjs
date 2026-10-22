import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, access, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalJson, sha256, gitBlobSha1, validateInputs, verifySources, projectOutput, writeOutput, runCli, REQUIRED_SOURCE_PATHS } from './generate-catalog.mjs';

const coreCommit = '1b4717c9310a1e686064e63ebed1e80f1c61ced7';
const eligibleSpellIds = [853, 5588, 5589, 10308, 1766, 6552];
const ids = [118, 12824, 12825, 12826, ...eligibleSpellIds];
function fixture() {
  const base = { schemaVersion: 1, sourceKind: 'AC_SQL_EXPORT', selectedIds: ids, tables: {} };
  const raw = { ...base, canonicalDigest: sha256(canonicalJson(base)) };
  const rawBytes = Buffer.from(canonicalJson(raw));
  const source = Buffer.from('hello\n');
  const receipt = path => ({ path, bytes: source.length, sha256: sha256(source), gitBlobSha1: gitBlobSha1(source) });
  const update = receipt('data/sql/updates/db_world/fixture_0000.sql');
  const audit = { pin: coreCommit, treeSha: coreCommit, repository: 'azerothcore/azerothcore-wotlk', scanComplete: true, failedCount: 0, failures: [],
    scannedCount: 949, verifiedCount: 949, updateSqlFileCount: 949, targetIds: ids, savedRelevantCount: 1, totalVerifiedBytes: 949 * source.length,
    allFileResults: Array.from({ length: 949 }, (_, i) => ({ ...receipt(`data/sql/updates/db_world/fixture_${String(i).padStart(4, '0')}.sql`), tables: i === 0 ? ['conditions'] : [], targetIds: [], savedRelevantSource: i === 0, dynamicSqlMarker: false })) };
  const auditBytes = Buffer.from(canonicalJson(audit));
  const lock = { schemaVersion: 1, coreCommit, rawArtifactSha256: sha256(rawBytes), rawCanonicalDigest: raw.canonicalDigest,
    configuration: { playerLevel: 80 }, eligibleSpellIds, updateAudit: { path: 'tools/azerothcore/db-update-audit.json', sha256: sha256(auditBytes), verifiedFiles: 949, verifiedBytes: audit.totalVerifiedBytes },
    files: [receipt('src/a.cpp'), ...REQUIRED_SOURCE_PATHS.map(receipt), update] };
  const catalog = ids.map(id => ({ id, status: eligibleSpellIds.includes(id) ? 'executable' : 'catalog-only',
    blockers: eligibleSpellIds.includes(id) ? [] : ['unsupported'], ...(eligibleSpellIds.includes(id) ? { skill: { id: `ac:${id}` } } : {}) }));
  return { rawBytes, lock, catalog, source, audit, auditBytes };
}

test('canonical JSON sorts object keys while preserving array order', () => {
  assert.equal(canonicalJson({ z: [3, 1], a: { y: true, b: null } }), '{"a":{"b":null,"y":true},"z":[3,1]}');
});

test('canonical JSON refuses numbers and values JSON would silently corrupt', () => {
  for (const value of [NaN, Infinity, -Infinity, undefined, { x: undefined }, [undefined], 1n, Array(1)]) assert.throws(() => canonicalJson(value));
});

test('hashes match published SHA256 empty input and Git hello blob identities', () => {
  assert.equal(sha256(Buffer.alloc(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(gitBlobSha1(Buffer.from('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a');
});

test('input validation binds raw bytes, canonical digest, commit, ids and executable coverage', () => {
  const f = fixture();
  assert.doesNotThrow(() => validateInputs(f));
  for (const lock of [{ ...f.lock, schemaVersion: 2 }, { ...f.lock, coreCommit: 'a'.repeat(40) },
    { ...f.lock, rawArtifactSha256: '0'.repeat(64) }, { ...f.lock, rawCanonicalDigest: '0'.repeat(64) },
    { ...f.lock, eligibleSpellIds: [853] }]) assert.throws(() => validateInputs({ ...f, lock }));
  assert.throws(() => validateInputs({ ...f, rawBytes: Buffer.from('{}') }));
  assert.throws(() => validateInputs({ ...f, catalog: f.catalog.slice(1) }));
  assert.throws(() => validateInputs({ ...f, catalog: f.catalog.map(e => e.id === 118 ? { ...e, status: 'executable', skill: {} } : e) }));
  assert.throws(() => validateInputs({ ...f, catalog: f.catalog.map(e => e.id === 853 ? { ...e, skill: undefined } : e) }));
});

test('lock validation rejects hostile paths, duplicates and oversized source receipts', () => {
  const f = fixture();
  for (const path of ['../x', 'a/../x', '/x', 'C:/x', 'a\\x', 'a//x', './x', 'x:stream', 'a/./b']) {
    assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, files: [{ ...f.lock.files[0], path }] } }));
  }
  assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, files: [...f.lock.files, ...f.lock.files] } }));
  assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, files: [{ ...f.lock.files[0], bytes: 20 * 1024 * 1024 + 1 }] } }));
});

test('fixed dependency coverage refuses removing base spell data or any required receipt', () => {
  const f = fixture();
  assert.ok(REQUIRED_SOURCE_PATHS.includes('data/sql/base/db_world/spell_dbc.sql'));
  for (const path of REQUIRED_SOURCE_PATHS) assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, files: f.lock.files.filter(file => file.path !== path) } }), /Missing required/);
});

test('audit identity and complete 949-file coverage are mandatory independently of source cache checks', () => {
  const f = fixture();
  assert.throws(() => validateInputs({ ...f, auditBytes: undefined }));
  assert.throws(() => validateInputs({ ...f, auditBytes: Buffer.from('{}') }));
  assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, updateAudit: { ...f.lock.updateAudit, path: 'other.json' } } }));
  for (const change of [{ scanComplete: false }, { failedCount: 1 }, { pin: 'a'.repeat(40) }, { verifiedCount: 948 },
    { allFileResults: f.audit.allFileResults.slice(1) }, { allFileResults: [f.audit.allFileResults[0], ...f.audit.allFileResults.slice(0, -1)] }]) {
    const auditBytes = Buffer.from(canonicalJson({ ...f.audit, ...change }));
    assert.throws(() => validateInputs({ ...f, auditBytes, lock: { ...f.lock, updateAudit: { ...f.lock.updateAudit, sha256: sha256(auditBytes) } } }));
  }
  assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, files: f.lock.files.filter(file => !file.path.endsWith('fixture_0000.sql')) } }), /Relevant update/);
  const auditBytes = Buffer.from(canonicalJson({ ...f.audit, savedRelevantCount: 0,
    allFileResults: f.audit.allFileResults.map((file, i) => i === 0 ? { ...file, savedRelevantSource: false } : file) }));
  assert.throws(() => validateInputs({ ...f, auditBytes, lock: { ...f.lock, updateAudit: { ...f.lock.updateAudit, sha256: sha256(auditBytes) },
    files: f.lock.files.filter(file => !file.path.endsWith('fixture_0000.sql')) } }), /Relevant update/);
  assert.throws(() => validateInputs({ ...f, lock: { ...f.lock, files: f.lock.files.map(file => file.path.endsWith('fixture_0000.sql') ? { ...file, sha256: '0'.repeat(64) } : file) } }), /Relevant update/);
});

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'ac-effective-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('offline source verification checks bytes, SHA256 and Git blob and refuses missing files', async t => {
  const dir = await temporary(t), f = fixture();
  await assert.rejects(verifySources(dir, f.lock));
  await mkdir(join(dir, 'src'));
  await writeFile(join(dir, 'src/a.cpp'), f.source);
  await verifySources(dir, { files: [f.lock.files[0]] });
  for (const changed of [{ bytes: 1 }, { sha256: '0'.repeat(64) }, { gitBlobSha1: '0'.repeat(40) }]) {
    await assert.rejects(verifySources(dir, { ...f.lock, files: [{ ...f.lock.files[0], ...changed }] }));
  }
  await writeFile(join(dir, 'src/a.cpp'), 'changed');
  await assert.rejects(verifySources(dir, f.lock));
});

test('source verification refuses symlinked ancestors and cache root', async t => {
  const dir = await temporary(t), f = fixture();
  await mkdir(join(dir, 'actual'));
  await writeFile(join(dir, 'actual/a.cpp'), f.source);
  await symlink(join(dir, 'actual'), join(dir, 'src'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(verifySources(dir, f.lock), /symlink/i);
  await symlink(dir, join(dir, 'cache-link'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(verifySources(join(dir, 'cache-link'), f.lock), /symlink/i);
});

test('projection binds code/lock/raw identity and produces deterministic canonical bytes', () => {
  const f = fixture();
  const args = { ...f, lockBytes: Buffer.from(canonicalJson(f.lock)), catalogBytes: Buffer.from('catalog'), drBytes: Buffer.from('dr'), generatorBytes: Buffer.from('generator') };
  const first = projectOutput(args);
  assert.deepEqual(first, projectOutput(args));
  const parsed = JSON.parse(first);
  const { canonicalDigest, ...body } = parsed;
  assert.equal(canonicalDigest, sha256(canonicalJson(body)));
  assert.equal(parsed.normalizer.version, 'fixed-player-catalog/1');
  assert.equal(parsed.catalog.length, 10);
  assert.notDeepEqual(first, projectOutput({ ...args, catalogBytes: Buffer.from('changed') }));
});

test('output check is read-only, reports mismatch and never creates missing directories', async t => {
  const dir = await temporary(t), output = join(dir, 'absent/nested/output.json');
  await assert.rejects(writeOutput(output, Buffer.from('expected'), { check: true }));
  await assert.rejects(access(join(dir, 'absent')));
  await writeOutput(output, Buffer.from('expected'));
  assert.equal(await readFile(output, 'utf8'), 'expected');
  await writeOutput(output, Buffer.from('expected'), { check: true });
  await assert.rejects(writeOutput(output, Buffer.from('different'), { check: true }), /differs/);
  assert.equal(await readFile(output, 'utf8'), 'expected');
  assert.deepEqual(await readdir(join(dir, 'absent/nested')), ['output.json']);
});

async function cliFixture(t) {
  const dir = await temporary(t), f = fixture();
  for (const sub of ['tools/azerothcore', 'src/data/pvp/generated', 'src/systems/pvp', '.cache/azerothcore-effective/src']) await mkdir(join(dir, sub), { recursive: true });
  await writeFile(join(dir, 'tools/azerothcore/effective-source-lock.json'), canonicalJson(f.lock));
  await writeFile(join(dir, 'tools/azerothcore/db-update-audit.json'), f.auditBytes);
  await writeFile(join(dir, 'src/data/pvp/generated/ac-sql.json'), f.rawBytes);
  await writeFile(join(dir, 'src/data/pvp/catalog.ts'), `export function getCatalog() { return ${canonicalJson(f.catalog)}; }`);
  await writeFile(join(dir, 'src/systems/pvp/dr.ts'), '// fixture DR');
  for (const file of f.lock.files) {
    const path = join(dir, '.cache/azerothcore-effective', file.path);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, f.source);
  }
  return { dir, f, output: join(dir, 'src/data/pvp/generated/effective-catalog.json') };
}

test('offline CLI generates then checks without cache, with distinct source verification claims', async t => {
  const { dir, output } = await cliFixture(t);
  const generated = await runCli([], { root: dir });
  assert.match(generated.claim, /sources verified/);
  const bytes = await readFile(output);
  await runCli([], { root: dir });
  assert.deepEqual(await readFile(output), bytes);
  assert.match((await runCli(['--check', '--verify-sources'], { root: dir })).claim, /sources verified/);
  await rm(join(dir, '.cache'), { recursive: true });
  assert.match((await runCli(['--check'], { root: dir })).claim, /sources NOT verified/);
  await assert.rejects(runCli(['--check', '--verify-sources'], { root: dir }));
  assert.deepEqual(await readFile(output), bytes);
});

test('CLI rejects unknown arguments, missing inputs and invalid sources before touching output', async t => {
  const { dir, output } = await cliFixture(t);
  await writeFile(output, 'keep');
  for (const args of [['--unknown'], ['--cache'], ['--output', '--check']]) await assert.rejects(runCli(args, { root: dir }));
  await writeFile(join(dir, '.cache/azerothcore-effective/src/a.cpp'), 'corrupt');
  await assert.rejects(runCli([], { root: dir }));
  assert.equal(await readFile(output, 'utf8'), 'keep');
  await rm(join(dir, 'tools/azerothcore/effective-source-lock.json'));
  await assert.rejects(runCli(['--check'], { root: dir }));
  assert.equal(await readFile(output, 'utf8'), 'keep');
});

test('CLI supports explicit cache/output paths and a missing --check output stays absent', async t => {
  const { dir } = await cliFixture(t);
  const output = join(dir, 'new/output.json');
  const args = ['--cache', '.cache/azerothcore-effective', '--output', 'new/output.json'];
  await assert.rejects(runCli(['--check', ...args], { root: dir }));
  await assert.rejects(access(join(dir, 'new')));
  await runCli(args, { root: dir });
  const before = await readFile(output);
  await runCli(['--check', ...args], { root: dir });
  assert.deepEqual(await readFile(output), before);
  await assert.rejects(runCli(['--output', 'src/data/pvp/generated/ac-sql.json'], { root: dir }), /input/);
});

test('CLI refuses missing or changed audit artifact in generation and --check without replacing output', async t => {
  const { dir, f, output } = await cliFixture(t);
  await writeFile(output, 'keep');
  const auditPath = join(dir, 'tools/azerothcore/db-update-audit.json');
  for (const args of [[], ['--check']]) {
    await writeFile(auditPath, '{}');
    await assert.rejects(runCli(args, { root: dir }));
    assert.equal(await readFile(output, 'utf8'), 'keep');
    await rm(auditPath);
    await assert.rejects(runCli(args, { root: dir }));
    assert.equal(await readFile(output, 'utf8'), 'keep');
    await writeFile(auditPath, f.auditBytes);
    const incompleteAudit = Buffer.from(canonicalJson({ ...f.audit, verifiedCount: 948 }));
    await writeFile(auditPath, incompleteAudit);
    await writeFile(join(dir, 'tools/azerothcore/effective-source-lock.json'), canonicalJson({ ...f.lock, updateAudit: { ...f.lock.updateAudit, sha256: sha256(incompleteAudit) } }));
    await assert.rejects(runCli(args, { root: dir }), /coverage/);
    assert.equal(await readFile(output, 'utf8'), 'keep');
    await writeFile(join(dir, 'tools/azerothcore/effective-source-lock.json'), canonicalJson(f.lock));
  }
});
