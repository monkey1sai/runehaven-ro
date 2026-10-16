/** Fetch the pinned public source using anonymous HTTPS, with per-file SHA256 checks. */
import { readFile, writeFile, mkdir, lstat } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function sourceEntry(destination, path, expected) {
  if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('Invalid SHA256');
  if (typeof path !== 'string' || path.includes('\\') || path.split('/').some(p => !p || p === '.' || p === '..') ||
      !(path === 'LICENSE' || /^(db|src)\/[A-Za-z0-9_./-]+$/.test(path))) throw new Error('Invalid source path');
  const target = resolve(destination, path);
  const rel = relative(destination, target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Source escapes destination');
  return target;
}

export function verifySourceBytes(bytes, expected, path) {
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) throw new Error(`Source hash mismatch: ${path}`);
  return bytes;
}

export function materializeSourceBytes(bytes, expected, path, upstreamLfDigest) {
  if (upstreamLfDigest) {
    verifySourceBytes(bytes, upstreamLfDigest, `${path} upstream LF`);
    bytes = Buffer.from(bytes.toString('utf8').replace(/\r?\n/g, '\r\n'));
  }
  return verifySourceBytes(bytes, expected, path);
}

async function assertNoLinks(path) {
  const rel = relative(root, path);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Cache escapes project');
  let current = root;
  for (const part of rel.split(/[\\/]/)) {
    current = resolve(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink()) throw new Error('Refusing linked cache path');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export async function fetchSource() {
  const lock = JSON.parse(await readFile(resolve(root, 'tools/rathena/source-lock.json'), 'utf8'));
  if (lock.repository !== 'monkey1sai/rathena' || !/^[a-f0-9]{40}$/.test(lock.commit) ||
      lock.manifest !== 'src/data/generated/rathena-source-manifest.json') throw new Error('Invalid source lock');
  const manifest = JSON.parse(await readFile(resolve(root, lock.manifest), 'utf8'));
  const destination = resolve(root, '.cache/rathena-ref');
  const verified = [];
  // Validate and download all bytes before writing the cache; do not modify D:/rathena-ref.
  for (const [path, expected] of Object.entries(manifest.files)) {
    const target = sourceEntry(destination, path, expected);
    await assertNoLinks(target);
    let bytes;
    try { bytes = verifySourceBytes(await readFile(target), expected, path); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!bytes) {
      const url = `https://raw.githubusercontent.com/${lock.repository}/${lock.commit}/${path}`;
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`Source download failed: ${path} HTTP ${response.status}`);
      if (Number(response.headers.get('content-length')) > 16 * 1024 * 1024) throw new Error('Source exceeds size limit');
      bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 16 * 1024 * 1024) throw new Error('Source exceeds size limit');
      bytes = materializeSourceBytes(bytes, expected, path, lock.workingCopyCrlf?.[path]);
    }
    verified.push({ target, bytes, expected, path });
  }
  if (!verified.length) throw new Error('Source manifest is empty');
  for (const { target, bytes, expected, path } of verified) {
    await assertNoLinks(target);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' }).catch(async error => {
      if (error.code !== 'EEXIST') throw error;
      verifySourceBytes(await readFile(target), expected, path);
    });
  }
  console.log(`PASS verified ${verified.length} source files at ${lock.repository}@${lock.commit}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fetchSource().catch(error => { console.error(error.message); process.exitCode = 1; });
}
