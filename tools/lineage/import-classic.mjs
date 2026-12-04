/** Source-locked data import only; never executes SQL or starts a game server. */
import { readFileSync } from 'node:fs';
import { readFile, writeFile, mkdir, rename, unlink, lstat } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute, parse, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { verifySourceBytes } from '../rathena/fetch-source.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const lockBytes = readFileSync(resolve(root, 'tools/lineage/source-lock.json'));
const LOCK = JSON.parse(lockBytes.toString('utf8'));
const COMMIT = '103e6f6c9dd83545959d8e87d3f59f8de1f40ef0';
const INT_MAX = 2147483647;
const TABLES = new Set(['npc', 'droplist', 'mapids', 'drop_item']);
const SELECTED = [45006, 45008, 45009];

function tupleValues(text) {
  const values = [];
  let i = 0;
  while (i < text.length) {
    while (/\s/.test(text[i] ?? '') && i < text.length) i++;
    if (i === text.length) throw new Error('Missing SQL value');
    let value = '';
    if (text[i] === "'") {
      i++; let closed = false;
      while (i < text.length) {
        const c = text[i++];
        if (c === '\\') {
          const escaped = text[i++];
          const escapes = { '0':'\0', n:'\n', r:'\r', t:'\t', b:'\b', Z:'\x1a', "'":"'", '"':'"', '\\':'\\' };
          if (!Object.hasOwn(escapes, escaped)) throw new Error('Unsupported SQL escape');
          value += escapes[escaped];
        } else if (c === "'") {
          if (text[i] === "'") { value += "'"; i++; }
          else { closed = true; break; }
        } else value += c;
      }
      if (!closed) throw new Error('Unterminated SQL string');
    } else {
      const start = i;
      while (i < text.length && text[i] !== ',') i++;
      const token = text.slice(start, i).trim();
      if (/^null$/i.test(token)) value = null;
      else if (/^-?\d+(?:\.\d+)?$/.test(token)) value = token;
      else throw new Error('Unsupported SQL token');
    }
    values.push(value);
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i < text.length) {
      if (text[i++] !== ',' || i === text.length) throw new Error('Invalid SQL separator');
    }
  }
  return values;
}

export function parseInsertTable(sql, tableName) {
  if (!TABLES.has(tableName)) throw new Error('Unsupported table');
  const marker = 'CREATE TABLE `' + tableName + '` (';
  const start = sql.indexOf(marker), end = sql.indexOf('\n)', start);
  if (start < 0 || end < 0 || sql.indexOf(marker, start + marker.length) >= 0) throw new Error('Missing or duplicate schema: ' + tableName);
  const columns = sql.slice(start + marker.length, end).split(/\r?\n/)
    .flatMap(line => { const m = line.match(/^\s*`([^`]+)`/); return m ? [m[1]] : []; });
  if (!columns.length || new Set(columns).size !== columns.length) throw new Error('Invalid schema columns');
  const prefix = 'INSERT INTO `' + tableName + '`';
  return sql.split(/\r?\n/).filter(line => line.startsWith(prefix)).map(line => {
    const head = prefix + ' VALUES (';
    if (!line.startsWith(head) || !line.endsWith(');')) throw new Error('Unsupported INSERT form: ' + tableName);
    const values = tupleValues(line.slice(head.length, -2));
    if (values.length !== columns.length) throw new Error('SQL width mismatch: ' + tableName);
    return Object.fromEntries(columns.map((key, i) => [key, values[i]]));
  });
}

function integer(value, name, min = 0, max = INT_MAX) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new Error('Invalid integer: ' + name);
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error('Integer out of range: ' + name);
  return n;
}
function decimal(value, name, min = 0) {
  if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value)) throw new Error('Invalid decimal: ' + name);
  const n = Number(value);
  if (!Number.isFinite(n) || n < min) throw new Error('Decimal out of range: ' + name);
  return n;
}
function properties(text, consumedKeys) {
  const result = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^\s*[#!]/.test(line)) continue;
    const m = line.match(/^\s*([A-Za-z0-9_.]+)\s*=\s*(.*?)\s*$/);
    if (!m) throw new Error('Invalid property syntax');
    if (!consumedKeys.has(m[1])) continue;
    if (result.has(m[1])) throw new Error('Duplicate consumed property');
    result.set(m[1], m[2]);
  }
  return result;
}
function unique(rows, key) {
  const seen = new Set();
  for (const row of rows) {
    const id = key(row);
    if (seen.has(id)) throw new Error('Duplicate row: ' + id);
    seen.add(id);
  }
  return rows;
}

export function importClassicRewardData({ sql, rates, chars, expTable }) {
  const r = properties(rates, new Set(['RateXp','RateXp52','RateDropItems','RateDropAdena']));
  const c = properties(chars, new Set(Array.from({length:50}, (_, i) => `Lv${i + 50}Exp`)));
  const body = expTable.match(/_expTable\s*\[\]\s*=\s*\{([^}]+)\}/)?.[1];
  if (!body) throw new Error('Missing source XP table');
  const xpThresholds = body.split(',').map(s => s.trim()).filter(Boolean).map(token => {
    if (!/^(?:0x[0-9a-f]+|\d+)$/i.test(token)) throw new Error('Invalid XP literal');
    const n = Number(token);
    if (!Number.isSafeInteger(n) || n < 0 || n > INT_MAX) throw new Error('XP literal out of range');
    return n;
  });
  if (xpThresholds.length !== 100 || xpThresholds[0] !== 0 || xpThresholds.some((n, i) => i && n <= xpThresholds[i - 1])) throw new Error('Invalid source XP curve');
  const xpPenaltyDivisors = Array.from({ length:50 }, (_, i) => integer(c.get(`Lv${i + 50}Exp`), 'XP penalty', 1));
  const npcs = unique(parseInsertTable(sql, 'npc'), row => integer(row.npcid, 'npcid'));
  const drops = unique(parseInsertTable(sql, 'droplist'), row => `${integer(row.mobId, 'mobId')}/${integer(row.itemId, 'itemId', 1)}`);
  const maps = unique(parseInsertTable(sql, 'mapids'), row => integer(row.mapid, 'mapid'));
  const items = unique(parseInsertTable(sql, 'drop_item'), row => integer(row.item_id, 'item_id', 1));
  const mobs = SELECTED.map(npcId => {
    const row = npcs.find(n => Number(n.npcid) === npcId);
    if (!row) throw new Error('Missing selected NPC: ' + npcId);
    return { npcId, level:integer(row.lvl, 'NPC level', 1), baseXp:integer(row.exp, 'NPC exp'),
      drops:drops.filter(d => Number(d.mobId) === npcId).map(d => {
        const min = integer(d.min, 'drop min'), max = integer(d.max, 'drop max');
        if (max < min) throw new Error('Inverted drop count range');
        return { itemId:integer(d.itemId, 'itemId', 1), min, max, chance:integer(d.chance, 'chance') };
      }) };
  });
  return { schema:'rh-classic-reward-study/1', source:{ repository:'monkey1sai/classic', commit:COMMIT, databaseProfile:'m10-baseline-no-updates', licenseFile:'tools/lineage/LICENSE.classic' },
    // Fixed-version mappings: L1ItemId.ADENA, DropTable.setDrop, ExpTable.MAX_LEVEL.
    rules:{ adenaItemId:40308, rollBound:1000000, dropCountCap:2000000000, maxLevel:99,
      xpPenaltyStartLevel:50, xpRateCutoffLevel:52, cookingMultipliers:[1.01,1.02,1.03], dreamMapId:303, dreamXpFactor:0.5 }, // CalcExp.AddExp
    defaults:{ xpRate:decimal(r.get('RateXp'), 'RateXp'), xpRateBelow52:decimal(r.get('RateXp52'), 'RateXp52'), itemRate:decimal(r.get('RateDropItems'), 'RateDropItems', -Infinity), adenaRate:decimal(r.get('RateDropAdena'), 'RateDropAdena', -Infinity) },
    xpThresholds, xpPenaltyDivisors,
    mapRates:Object.fromEntries(maps.map(m => [integer(m.mapid, 'mapid'), decimal(m.drop_rate, 'map drop rate')])),
    itemModifiers:Object.fromEntries(items.map(m => [integer(m.item_id, 'item id', 1), { chanceRate:decimal(m.drop_rate, 'item rate'), amountRate:decimal(m.drop_amount, 'item amount') }])), mobs };
}

async function noLinks(target) {
  const absolute = resolve(target), base = parse(absolute).root;
  let current = base;
  for (const part of absolute.slice(base.length).split(sep).filter(Boolean)) {
    current = resolve(current, part);
    try { if ((await lstat(current)).isSymbolicLink()) throw new Error('Linked path refused: ' + current); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
}

export async function importClassicDirectory({ source, output, sourceLock = LOCK, check = false }) {
  if (sourceLock.repository !== 'monkey1sai/classic' || sourceLock.commit !== COMMIT || sourceLock.databaseProfile !== 'm10-baseline-no-updates' ||
      !Array.isArray(sourceLock.appliedUpdates) || sourceLock.appliedUpdates.length !== 0 || !Array.isArray(sourceLock.files) || !sourceLock.files.length) throw new Error('Invalid classic source lock/profile');
  const base = resolve(source), inputs = new Map();
  for (const entry of sourceLock.files) {
    if (typeof entry.path !== 'string' || entry.path.includes('\\') || entry.path.split('/').some(p => !p || p === '.' || p === '..') ||
        !(entry.path === 'COPYING' || /^(db|src|config)\/[A-Za-z0-9_./-]+$/.test(entry.path)) || inputs.has(entry.path)) throw new Error('Invalid source entry');
    const target = resolve(base, entry.path), rel = relative(base, target);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Source escapes root');
    await noLinks(target);
    const stat = await lstat(target);
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024) throw new Error('Invalid source size/type');
    const bytes = await readFile(target);verifySourceBytes(bytes, entry.sha256, entry.path);
    inputs.set(entry.path, bytes.toString('utf8'));
  }
  const data = importClassicRewardData({ sql:inputs.get('db/l1jdb_m10.sql'), rates:inputs.get('config/rates.properties'), chars:inputs.get('config/charsettings.properties'), expTable:inputs.get('src/l1j/server/server/datatables/ExpTable.java') });
  data.source.sourceLockSha256 = createHash('sha256').update(sourceLock === LOCK ? lockBytes : JSON.stringify(sourceLock)).digest('hex');
  const rendered = Buffer.from(JSON.stringify(data, null, 2) + '\n');
  await noLinks(output);
  if (check) {
    if (!(await readFile(output)).equals(rendered)) throw new Error('Generated classic data differs');
    return data;
  }
  await mkdir(dirname(output), { recursive:true });
  const temp = output + '.tmp-' + randomUUID();
  try { await writeFile(temp, rendered, { flag:'wx' }); await rename(temp, output); }
  catch (e) { await unlink(temp).catch(() => {}); throw e; }
  return data;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), index = args.indexOf('--source');
  if (index < 0 || !args[index + 1] || args.some((a, i) => a !== '--source' && a !== '--check' && i !== index + 1)) {
    console.error('Usage: node tools/lineage/import-classic.mjs --source DIR [--check]');process.exitCode = 1;
  } else importClassicDirectory({ source:resolve(args[index + 1]), output:resolve(root, LOCK.generated), check:args.includes('--check') })
    .then(d => console.log(`PASS classic ${d.mobs.length} NPCs / ${Object.keys(d.mapRates).length} maps / ${Object.keys(d.itemModifiers).length} modifiers @ ${COMMIT}`))
    .catch(e => { console.error(e.message);process.exitCode = 1; });
}
