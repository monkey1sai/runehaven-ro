import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { sourceEntry, verifySourceBytes, materializeSourceBytes } from './fetch-source.mjs';

const digest = createHash('sha256').update('known source\n').digest('hex');

test('source paths cannot traverse, use Windows separators, or target unrelated files', () => {
  for (const path of ['../secret', 'db/../../secret', 'db/./data.yml', 'db//data.yml', '/src/map/a.cpp', 'db\\data.yml', '.env', '.git/config']) {
    assert.throws(() => sourceEntry(resolve('.cache/ref'), path, digest));
  }
  assert.equal(sourceEntry(resolve('.cache/ref'), 'db/pre-re/attr_fix.yml', digest), resolve('.cache/ref/db/pre-re/attr_fix.yml'));
});

test('source digests reject malformed metadata and tampered bytes', () => {
  assert.throws(() => sourceEntry(resolve('.cache/ref'), 'LICENSE', 'not-a-digest'));
  assert.throws(() => verifySourceBytes(Buffer.from('tampered source\n'), digest, 'LICENSE'), /hash mismatch/);
  assert.deepEqual(verifySourceBytes(Buffer.from('known source\n'), digest, 'LICENSE'), Buffer.from('known source\n'));
});

test('explicit CRLF materialization verifies both upstream and historical bytes', () => {
  const lf=Buffer.from('known source\n');
  const crlf=Buffer.from('known source\r\n');
  const crlfDigest=createHash('sha256').update(crlf).digest('hex');
  assert.deepEqual(materializeSourceBytes(lf,crlfDigest,'LICENSE',digest),crlf);
  assert.throws(()=>materializeSourceBytes(Buffer.from('changed\n'),crlfDigest,'LICENSE',digest),/upstream LF/);
  assert.throws(()=>materializeSourceBytes(lf,digest,'LICENSE',digest),/hash mismatch/);
});
