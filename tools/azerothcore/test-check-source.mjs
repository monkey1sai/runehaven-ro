import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { validateLock, verifyExcerpt } from './check-source.mjs';

const bytes = Buffer.from('first\r\nsecond\r\nthird\r\n');
const entry = { id: 'example', path: 'src/example.cpp', firstLine: 2, lastLine: 2,
  gitBlobSha1: createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
  excerptSha256: createHash('sha256').update('second\n').digest('hex') };
const lock = () => ({ repository: 'monkey1sai/azerothcore-wotlk', commit: 'a'.repeat(40), entries: [{ ...entry }] });

test('verifies the complete Git object before normalized inclusive line extraction', () => {
  assert.equal(verifyExcerpt(bytes, entry).toString(), 'second\n');
  assert.throws(() => verifyExcerpt(Buffer.from('first\nsecond\nthird\n'), entry), /blob mismatch/);
});
test('rejects a changed excerpt digest and missing line range', () => {
  assert.throws(() => verifyExcerpt(bytes, { ...entry, excerptSha256: '0'.repeat(64) }), /hash mismatch/);
  assert.throws(() => verifyExcerpt(bytes, { ...entry, lastLine: 99 }), /Missing source lines/);
});
test('refuses repository substitution and moving/non-commit refs', () => {
  assert.throws(() => validateLock({ ...lock(), repository: 'other/repo' }));
  assert.throws(() => validateLock({ ...lock(), commit: 'master' }));
});
test('refuses traversal and malformed line spans before network or writes', () => {
  for (const path of ['../secret', 'src/../../secret', 'src\\example.cpp', '/src/example.cpp'])
    assert.throws(() => validateLock({ ...lock(), entries: [{ ...entry, path }] }));
  for (const firstLine of [0, -1, .5, NaN])
    assert.throws(() => validateLock({ ...lock(), entries: [{ ...entry, firstLine }] }));
});
test('rejects duplicate evidence ids', () => {
  assert.throws(() => validateLock({ ...lock(), entries: [{ ...entry }, { ...entry }] }));
  assert.equal(validateLock(lock()).entries.length, 1);
});
