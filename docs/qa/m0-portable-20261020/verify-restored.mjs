/** QA-only snapshot verifier. No network, writes, dependency install or product save format. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const assert = (ok, message) => { if (!ok) throw Error(message); };
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function safe(relative) {
  assert(typeof relative === 'string' && /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(relative), 'Unsafe relative path');
  assert(!relative.split('/').some(p => p === '.' || p === '..'), 'Traversal path');
  return relative;
}
function readRegular(relative) {
  let current = root;
  assert(fs.lstatSync(current).isDirectory() && !fs.lstatSync(current).isSymbolicLink(), 'Linked/non-directory restore root');
  for (const part of safe(relative).split('/')) {
    current = path.join(current, part);
    assert(!fs.lstatSync(current).isSymbolicLink(), `Linked path: ${relative}`);
  }
  assert(fs.lstatSync(current).isFile(), `Not a regular file: ${relative}`);
  return fs.readFileSync(current);
}
const manifestBytes = readRegular('metadata/manifest.json');
const manifest = JSON.parse(manifestBytes);
assert(manifest.schema === 'rh-m0-portable-manifest/1', 'Unknown QA manifest schema');
const records = [...manifest.payload, ...manifest.metadata];
const expected = new Set(['metadata/manifest.json']);
for (const entry of records) {
  assert(!expected.has(safe(entry.archivePath)), `Duplicate path: ${entry.archivePath}`);
  expected.add(entry.archivePath);
  const bytes = readRegular(entry.archivePath);
  assert(bytes.length === entry.bytes && digest(bytes) === entry.sha256, `Bytes/SHA256 mismatch: ${entry.archivePath}`);
  if (entry.gitBlobSha1) assert(crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') === entry.gitBlobSha1, `Git blob mismatch: ${entry.archivePath}`);
}
const actual = [];
function walk(relative = '') {
  for (const item of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const child = relative ? `${relative}/${item.name}` : item.name;
    safe(child);
    assert(!item.isSymbolicLink(), `Unexpected symlink: ${child}`);
    if (item.isDirectory()) {
      assert([...expected].some(p => p.startsWith(`${child}/`)), `Unexpected directory: ${child}`);
      walk(child);
    } else {
      assert(item.isFile() && fs.lstatSync(path.join(root, child)).nlink === 1, `Unexpected file type/hardlink: ${child}`);
      actual.push(child);
    }
  }
}
walk();
assert(actual.length === expected.size && actual.every(p => expected.has(p)), 'Archive file set differs');
const payloadBytes = manifest.payload.reduce((n, f) => n + f.bytes, 0);
assert(manifest.payload.length === manifest.counts.payloadFiles && payloadBytes === manifest.counts.payloadBytes, 'Payload totals differ');
console.log(JSON.stringify({status:'PASS',root,payloadFiles:manifest.payload.length,payloadBytes,metadataFiles:manifest.metadata.length+1,archiveRegularFiles:actual.length,manifestSha256:digest(manifestBytes),scope:'Exact pristine restore file set, bytes/SHA256 and declared Git blob identities; no dependencies/runtime/LFS object or original-game claim'},null,2));
