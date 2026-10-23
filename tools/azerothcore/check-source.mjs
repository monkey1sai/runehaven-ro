/** Verify pinned full Git blobs and normalized line excerpts; no native REA claim. */
import { readFile, writeFile, mkdir, lstat } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { sourceEntry, verifySourceBytes } from '../rathena/fetch-source.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cache = resolve(root, '.cache/azerothcore-ref');

export function validateLock(lock) {
  if (lock?.repository !== 'monkey1sai/azerothcore-wotlk' || !/^[a-f0-9]{40}$/.test(lock.commit)
    || !Array.isArray(lock.entries) || !lock.entries.length) throw new Error('Invalid AzerothCore lock');
  const ids = new Set();
  for (const e of lock.entries) {
    if (!/^[a-z][a-z0-9-]*$/.test(e.id) || ids.has(e.id) || !/^[a-f0-9]{40}$/.test(e.gitBlobSha1)
      || !Number.isSafeInteger(e.firstLine) || !Number.isSafeInteger(e.lastLine)
      || e.firstLine < 1 || e.lastLine < e.firstLine) throw new Error('Invalid source span');
    sourceEntry(cache, e.path, e.excerptSha256);
    ids.add(e.id);
  }
  return lock;
}

export function verifyExcerpt(bytes, entry) {
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if (blob !== entry.gitBlobSha1) throw new Error(`Git blob mismatch: ${entry.path}`);
  const lines = bytes.toString('utf8').replace(/\r\n/g, '\n').split('\n');
  if (entry.lastLine > lines.length) throw new Error(`Missing source lines: ${entry.path}`);
  const excerpt = Buffer.from(lines.slice(entry.firstLine - 1, entry.lastLine).join('\n') + '\n');
  return verifySourceBytes(excerpt, entry.excerptSha256, `${entry.path}:${entry.firstLine}-${entry.lastLine}`);
}

async function noLinks(path) {
  const rel = relative(root, path);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Cache escapes project');
  let current = root;
  for (const part of rel.split(/[\\/]/)) {
    current = resolve(current, part);
    try { if ((await lstat(current)).isSymbolicLink()) throw new Error('Linked cache path'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export async function checkSource(download = false) {
  const lock = validateLock(JSON.parse(await readFile(resolve(root, 'tools/azerothcore/source-lock.json'), 'utf8')));
  const files = new Map();
  for (const entry of lock.entries) {
    const target = sourceEntry(cache, entry.path, entry.excerptSha256);
    await noLinks(target);
    let bytes = files.get(target)?.bytes;
    if (!bytes) {
      try { bytes = await readFile(target); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (!bytes) {
        if (!download) throw new Error(`Cache missing; use --fetch: ${entry.path}`);
        const response = await fetch(`https://raw.githubusercontent.com/${lock.repository}/${lock.commit}/${entry.path}`, {
          redirect: 'error', signal: AbortSignal.timeout(30000)
        });
        if (!response.ok) throw new Error(`Source HTTP ${response.status}: ${entry.path}`);
        if (Number(response.headers.get('content-length')) > 16 * 1024 * 1024) throw new Error('Source too large');
        bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length > 16 * 1024 * 1024) throw new Error('Source too large');
      }
      files.set(target, { bytes, entry });
    }
    verifyExcerpt(bytes, entry);
  }
  // Only materialize after every span passes. Never replace changed existing bytes.
  for (const [target, { bytes }] of files) {
    await noLinks(target);
    await mkdir(dirname(target), { recursive: true });
    try { await writeFile(target, bytes, { flag: 'wx' }); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (!(await readFile(target)).equals(bytes)) throw new Error('Cache changed during verification');
    }
  }
  console.log(`PASS ${files.size} Git blobs / ${lock.entries.length} SHA256 spans at ${lock.commit}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some(x => x !== '--fetch')) { console.error('Usage: node tools/azerothcore/check-source.mjs [--fetch]'); process.exitCode = 1; }
  else checkSource(args.includes('--fetch')).catch(error => { console.error(error.message); process.exitCode = 1; });
}
