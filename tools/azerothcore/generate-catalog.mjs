import { createHash, randomUUID } from 'node:crypto';
import { readFile, lstat, mkdir, open, rename, unlink } from 'node:fs/promises';
import { resolve, dirname, parse, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite JSON number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${Array.from(value, canonicalJson).join(',')}]`;
  if (value && Object.getPrototypeOf(value) === Object.prototype) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  throw new Error('Unsupported JSON value');
}
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const gitBlobSha1 = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

const CORE_COMMIT = '1b4717c9310a1e686064e63ebed1e80f1c61ced7';
const ELIGIBLE = [853, 5588, 5589, 10308, 1766, 6552];
const IDS = [118, 12824, 12825, 12826, ...ELIGIBLE];
// Independent dependency contract: never derive this set from the supplied lock.
export const REQUIRED_SOURCE_PATHS = Object.freeze([
  ...['chrclasses_dbc', 'playercreateinfo_spell_custom', 'skilllineability_dbc', 'skillraceclassinfo_dbc',
    'spell_cooldown_overrides', 'spell_custom_attr', 'spell_dbc', 'spell_group', 'spell_group_stack_rules',
    'spell_linked_spell', 'spell_proc', 'spell_proc_event', 'spell_ranks', 'spell_required', 'spell_script_names',
    'spell_scripts', 'spellcasttimes_dbc', 'spellcategory_dbc', 'spelldifficulty_dbc', 'spellduration_dbc',
    'spellradius_dbc', 'spellrange_dbc', 'spellshapeshiftform_dbc', 'talent_dbc', 'talenttab_dbc', 'version',
    'conditions', 'spell_area'].map(table => `data/sql/base/db_world/${table}.sql`),
  'modules/CMakeLists.txt', 'src/cmake/macros/ConfigureScripts.cmake',
  ...['DBUpdater.cpp', 'UpdateFetcher.cpp', 'UpdateFetcher.h'].map(file => `src/server/database/Updater/${file}`),
  ...['AI/SmartScripts/SmartAI.cpp', 'DataStores/DBCStores.cpp', 'DungeonFinding/LFGScripts.cpp', 'DungeonFinding/LFGScripts.h',
    'Conditions/ConditionMgr.cpp', 'Conditions/ConditionMgr.h', 'Entities/Player/Player.cpp', 'Entities/Unit/Unit.cpp',
    'Entities/Unit/Unit.h', 'Entities/Unit/UnitDefines.h', 'Handlers/SpellHandler.cpp',
    'Scripting/ScriptDefines/GlobalScript.cpp', 'Scripting/ScriptDefines/GlobalScript.h', 'Scripting/ScriptMgr.cpp',
    'Scripting/ScriptMgr.h', 'Scripting/ScriptMgrMacros.h', 'Spells/Auras/SpellAuraDefines.h', 'Spells/Auras/SpellAuraEffects.cpp',
    'Spells/Auras/SpellAuras.cpp', 'Spells/Spell.cpp', 'Spells/SpellDefines.h', 'Spells/SpellEffects.cpp', 'Spells/SpellInfo.cpp',
    'Spells/SpellInfo.h', 'Spells/SpellInfoCorrections.cpp', 'Spells/SpellMgr.cpp', 'World/World.cpp'].map(file => `src/server/game/${file}`),
  ...['CMakeLists.txt', 'ScriptLoader.cpp.in.cmake', 'Spells/spell_paladin.cpp', 'Spells/spell_rogue.cpp', 'Spells/spell_warrior.cpp'].map(file => `src/server/scripts/${file}`),
  'src/server/shared/DataStores/DBCStructure.h', 'src/server/shared/DataStores/DBCStore.h', 'src/server/shared/DataStores/DBCStore.cpp', 'src/server/shared/SharedDefines.h',
  'src/server/shared/DataStores/DBCDatabaseLoader.cpp', 'src/server/shared/DataStores/DBCDatabaseLoader.h',
  'src/common/DataStores/DBCFileLoader.cpp', 'src/common/DataStores/DBCFileLoader.h',
]);
const MAX_FILE = 20 * 1024 * 1024;
const MAX_TOTAL = 96 * 1024 * 1024;
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const sameIds = (a, b) => Array.isArray(a) && a.length === b.length && [...a].sort((x, y) => x - y).every((id, i) => id === [...b].sort((x, y) => x - y)[i]);
const hash = (value, length) => typeof value === 'string' && new RegExp(`^[a-f0-9]{${length}}$`).test(value);

function validateAudit(lock, auditBytes) {
  assert(lock.updateAudit?.path === 'tools/azerothcore/db-update-audit.json', 'Unexpected update audit path');
  assert(Buffer.isBuffer(auditBytes) && hash(lock.updateAudit.sha256, 64) && sha256(auditBytes) === lock.updateAudit.sha256, 'Update audit artifact hash mismatch/missing');
  const audit = JSON.parse(auditBytes.toString('utf8'));
  canonicalJson(audit);
  assert(audit.pin === CORE_COMMIT && audit.treeSha === CORE_COMMIT && audit.repository === 'azerothcore/azerothcore-wotlk', 'Unpinned update audit');
  assert(audit.scanComplete === true && audit.failedCount === 0 && Array.isArray(audit.failures) && audit.failures.length === 0, 'Incomplete/failed update audit');
  assert(audit.scannedCount === 949 && audit.verifiedCount === 949 && audit.updateSqlFileCount === 949
    && lock.updateAudit.verifiedFiles === 949 && Array.isArray(audit.allFileResults) && audit.allFileResults.length === 949, 'Missing 949-file update audit coverage');
  assert(sameIds(audit.targetIds, IDS), 'Unexpected update audit target IDs');
  const paths = new Set(), receipts = new Map(lock.files.map(file => [file.path, file]));
  let total = 0, saved = 0;
  for (const file of audit.allFileResults) {
    assert(typeof file.path === 'string' && /^data\/sql\/updates\/db_world\/[A-Za-z0-9_.-]+\.sql$/.test(file.path), 'Unsafe update audit path');
    assert(!paths.has(file.path.toLowerCase()), 'Duplicate update audit path');
    paths.add(file.path.toLowerCase());
    assert(Number.isSafeInteger(file.bytes) && file.bytes >= 0 && file.bytes <= MAX_FILE && hash(file.sha256, 64) && hash(file.gitBlobSha1, 40), 'Invalid update audit receipt');
    assert(Array.isArray(file.tables) && file.tables.every(table => typeof table === 'string') && Array.isArray(file.targetIds)
      && file.targetIds.every(id => Number.isSafeInteger(id)) && typeof file.savedRelevantSource === 'boolean', 'Missing update relevance coverage');
    total += file.bytes;
    if (file.savedRelevantSource) saved++;
    // Require actual receipts from structural matches as well as retained bodies;
    // the saved flag alone can never establish that the source was verified.
    if (file.tables.length > 0 || file.targetIds.some(id => IDS.includes(id)) || file.savedRelevantSource) {
      const receipt = receipts.get(file.path);
      assert(receipt && ['bytes', 'sha256', 'gitBlobSha1'].every(key => receipt[key] === file[key]), `Relevant update receipt missing/mismatch: ${file.path}`);
    }
  }
  assert(total <= 64 * 1024 * 1024 && audit.totalVerifiedBytes === total && lock.updateAudit.verifiedBytes === total, 'Update audit byte coverage mismatch');
  assert(audit.savedRelevantCount === saved, 'Update audit retained count mismatch');
}

export function validateInputs({ rawBytes, lock, catalog, auditBytes }) {
  canonicalJson(lock);
  assert(lock.schemaVersion === 1 && lock.coreCommit === CORE_COMMIT, 'Unsupported effective source identity/schema');
  assert(hash(lock.rawArtifactSha256, 64) && sha256(rawBytes) === lock.rawArtifactSha256, 'Raw artifact hash mismatch');
  const raw = JSON.parse(rawBytes.toString('utf8'));
  assert(raw.schemaVersion === 1 && raw.sourceKind === 'AC_SQL_EXPORT', 'Unsupported raw schema/source');
  assert(hash(lock.rawCanonicalDigest, 64) && raw.canonicalDigest === lock.rawCanonicalDigest, 'Raw canonical digest identity mismatch');
  assert(sameIds(raw.selectedIds, IDS) && sameIds(lock.eligibleSpellIds, ELIGIBLE), 'Unexpected selected/eligible spell IDs');
  assert(lock.configuration && Object.getPrototypeOf(lock.configuration) === Object.prototype && Object.keys(lock.configuration).length > 0, 'Missing fixed configuration');
  assert(Array.isArray(lock.files) && lock.files.length > 0 && lock.files.length <= 800, 'Invalid source receipt count');
  const paths = new Set();
  let total = 0;
  for (const file of lock.files) {
    assert(typeof file.path === 'string' && /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(file.path)
      && !file.path.split('/').some(part => part === '.' || part === '..'), 'Unsafe source path');
    const normalized = file.path.toLowerCase();
    assert(!paths.has(normalized), 'Duplicate source path');
    paths.add(normalized);
    assert(Number.isSafeInteger(file.bytes) && file.bytes >= 0 && file.bytes <= MAX_FILE, 'Invalid source byte limit');
    total += file.bytes;
    assert(total <= MAX_TOTAL, 'Total source byte limit exceeded');
    assert(hash(file.sha256, 64) && hash(file.gitBlobSha1, 40), 'Invalid source hash');
  }
  for (const required of REQUIRED_SOURCE_PATHS) assert(lock.files.some(file => file.path === required), `Missing required source receipt: ${required}`);
  validateAudit(lock, auditBytes);
  canonicalJson(catalog);
  assert(sameIds(catalog.map(entry => entry.id), IDS), 'Unexpected catalog IDs');
  for (const entry of catalog) {
    const eligible = ELIGIBLE.includes(entry.id);
    assert(entry.status === (eligible ? 'executable' : 'catalog-only'), 'Unexpected catalog status');
    assert(Array.isArray(entry.blockers) && (eligible ? entry.blockers.length === 0 : entry.blockers.length > 0), 'Unexpected catalog blockers');
    assert(eligible ? entry.skill?.id === `ac:${entry.id}` : entry.skill === undefined, 'Unexpected executable skill coverage');
  }
  return raw;
}

async function rejectSymlinkAncestors(target) {
  const absolute = resolve(target), root = parse(absolute).root;
  let current = root;
  for (const part of absolute.slice(root.length).split(/[\\/]/).filter(Boolean)) {
    current = join(current, part);
    try {
      assert(!(await lstat(current)).isSymbolicLink(), `Refusing symlink: ${current}`);
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
  }
}

export async function verifySources(cache, lock) {
  await rejectSymlinkAncestors(cache);
  for (const file of lock.files) {
    // Revalidate receipt paths even when this helper is used independently.
    assert(typeof file.path === 'string' && /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(file.path)
      && !file.path.split('/').some(p => p === '.' || p === '..'), 'Unsafe source path');
    const path = resolve(cache, ...file.path.split('/'));
    await rejectSymlinkAncestors(path);
    const stat = await lstat(path);
    assert(stat.isFile() && stat.size <= MAX_FILE && stat.size === file.bytes, `Source byte mismatch: ${file.path}`);
    const bytes = await readFile(path);
    assert(bytes.length === file.bytes && sha256(bytes) === file.sha256 && gitBlobSha1(bytes) === file.gitBlobSha1, `Source hash/blob mismatch: ${file.path}`);
  }
}

export function projectOutput({ rawBytes, lock, lockBytes, catalog, catalogBytes, drBytes, generatorBytes, auditBytes }) {
  validateInputs({ rawBytes, lock, catalog, auditBytes });
  assert(canonicalJson(JSON.parse(lockBytes.toString('utf8'))) === canonicalJson(lock), 'Source lock bytes mismatch');
  const body = { schemaVersion: 1, coreCommit: lock.coreCommit,
    normalizer: { version: 'fixed-player-catalog/1', catalogSha256: sha256(catalogBytes), drSha256: sha256(drBytes), generatorSha256: sha256(generatorBytes) },
    rawArtifactSha256: sha256(rawBytes), sourceLockSha256: sha256(lockBytes), updateAuditSha256: sha256(auditBytes),
    sourceSetSha256: sha256(canonicalJson([...lock.files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0))), configuration: lock.configuration, catalog };
  return Buffer.from(canonicalJson({ ...body, canonicalDigest: sha256(canonicalJson(body)) }) + '\n');
}

export async function writeOutput(output, bytes, { check = false } = {}) {
  if (check) {
    assert((await readFile(output)).equals(bytes), 'Effective catalog differs; regenerate with verified cached sources');
    return;
  }
  await rejectSymlinkAncestors(output);
  await mkdir(dirname(output), { recursive: true });
  const temporary = join(dirname(output), `.effective-catalog-${randomUUID()}.tmp`);
  let owned = false;
  try {
    const handle = await open(temporary, 'wx');
    owned = true;
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    await rename(temporary, output);
    owned = false;
  } finally {
    if (owned) await unlink(temporary);
  }
}

export async function runCli(argv, { root = resolve(dirname(fileURLToPath(import.meta.url)), '../..') } = {}) {
  let check = false, verify = false;
  let cache = resolve(root, '.cache/azerothcore-effective');
  let output = resolve(root, 'src/data/pvp/generated/effective-catalog.json');
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const argument = argv[i];
    assert(!seen.has(argument), `Duplicate argument: ${argument}`);
    seen.add(argument);
    if (argument === '--check') check = true;
    else if (argument === '--verify-sources') verify = true;
    else if (argument === '--cache' || argument === '--output') {
      assert(typeof argv[i + 1] === 'string' && argv[i + 1].length > 0 && !argv[i + 1].startsWith('--'), `Missing value: ${argument}`);
      const path = resolve(root, argv[++i]);
      if (argument === '--cache') cache = path; else output = path;
    } else throw new Error(`Unknown argument: ${argument}`);
  }
  const rawPath = resolve(root, 'src/data/pvp/generated/ac-sql.json');
  const lockPath = resolve(root, 'tools/azerothcore/effective-source-lock.json');
  const auditPath = resolve(root, 'tools/azerothcore/db-update-audit.json');
  const catalogPath = resolve(root, 'src/data/pvp/catalog.ts');
  const drPath = resolve(root, 'src/systems/pvp/dr.ts');
  const generatorPath = fileURLToPath(import.meta.url);
  assert(![rawPath, lockPath, auditPath, catalogPath, drPath, generatorPath].some(path => path.toLowerCase() === output.toLowerCase()), 'Output must not replace an input');
  const [rawBytes, lockBytes, catalogBytes, drBytes, generatorBytes, auditBytes] = await Promise.all([rawPath, lockPath, catalogPath, drPath, generatorPath, auditPath].map(path => readFile(path)));
  const lock = JSON.parse(lockBytes.toString('utf8'));
  // The UI, simulator and generator execute exactly the same catalog projection.
  // Keep this import lazy so helper tests do not need TypeScript loading.
  const { getCatalog } = await import(pathToFileURL(catalogPath).href);
  const catalog = getCatalog();
  const bytes = projectOutput({ rawBytes, lock, lockBytes, catalog, catalogBytes, drBytes, generatorBytes, auditBytes });
  const sourcesVerified = !check || verify;
  if (sourcesVerified) await verifySources(cache, lock);
  await writeOutput(output, bytes, { check });
  return { claim: `${check ? 'CHECK PASS' : 'GENERATED'}: data/code/lock/digest verified; cached sources ${sourcesVerified ? 'verified' : 'NOT verified (use --verify-sources)'}`,
    sha256: sha256(bytes), bytes: bytes.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2)).then(result => console.log(result.claim, result.sha256, result.bytes)).catch(error => {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  });
}
