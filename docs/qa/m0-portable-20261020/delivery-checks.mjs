// QA delivery metadata tests, not product/runtime approval. Explicit Node invocation only.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const receiptFile=path.join(root,'receipt.json');
const receipt=fs.existsSync(receiptFile)?JSON.parse(fs.readFileSync(receiptFile)):null;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>fs.readFileSync(path.resolve(root,p));

test('delivery includes a parseable convergence receipt without erasing worker timeout',()=>{
 assert(receipt,'receipt.json missing');
 assert.equal(receipt.schema,'rh-m0-convergence-receipt/1');
 assert.equal(receipt.originalWorkerProcess.status,'HELD');
 assert.equal(receipt.originalWorkerProcess.timedOut,true);
 assert.equal(receipt.originalWorkerProcess.finalResponseReceived,false);
 assert.equal(receipt.convergence.scope,'LOCAL_LISTED_BYTES_AND_DOCUMENTS_ONLY');
 assert.equal(receipt.ownerApproval,'PENDING');assert.equal(receipt.M0,'PARTIAL');
});
test('archive identity is pinned to frozen original receipt and listed manifest',()=>{
 assert(receipt,'receipt.json missing');
 const raw=JSON.parse(read(receipt.rawEvidence.archiveReceipt.path));
 assert.equal(hash(read(receipt.rawEvidence.archiveReceipt.path)),receipt.rawEvidence.archiveReceipt.sha256);
 assert.equal(receipt.archive.sha256,raw.archive.sha256);assert.equal(receipt.archive.bytes,raw.archive.bytes);
 assert.equal(hash(read('manifest.json')),receipt.archive.manifestSha256);
 const manifest=JSON.parse(read('manifest.json'));
 assert.equal(manifest.payload.length,199);assert.equal(manifest.counts.payloadBytes,6407408);
 assert.equal(receipt.archive.offsite,false);assert.equal(receipt.archive.completeOriginalWorktree,false);
});
test('all historical command stdout and stderr bytes are tracked-portable text artifacts',()=>{
 assert(receipt,'receipt.json missing');
 const logs=receipt.evidenceLogs.historical;
 assert.equal(logs.length,14);
 for(const log of logs){
  assert.match(log.path,/^logs\/[a-z0-9.-]+\.txt$/);
  const bytes=read(log.path);assert.equal(bytes.length,log.bytes,log.path);assert.equal(hash(bytes),log.sha256,log.path);
 }
 const original=JSON.parse(read(receipt.rawEvidence.validationReceipt.path));
 const originalLogs=original.commands.flatMap(c=>c.logs);
 for(const log of logs){const prior=originalLogs.find(e=>e.path===log.originalRelativePath);assert(prior);assert.equal(log.sha256,prior.sha256);}
});
test('new replay commands have exact hash-addressed logs and do not replace original 16-tool claim',()=>{
 assert(receipt,'receipt.json missing');
 assert.equal(receipt.historicalChecks.toolsReadOnly,16);
 assert.equal(receipt.historicalChecks.fullTools,'HELD_NOT_RUN');
 assert.equal(receipt.replayChecks.vitest,136);assert.equal(receipt.replayChecks.tools,23);
 assert.equal(receipt.replayChecks.sourceBlobs,6);assert.equal(receipt.replayChecks.sourceSpans,8);
 assert.equal(receipt.replayChecks.build,'PASS');
 for(const command of receipt.replayCommands){
  assert.equal(command.exitCode,0,command.label);
  for(const log of command.logs){const bytes=read(log.path);assert.equal(bytes.length,log.bytes);assert.equal(hash(bytes),log.sha256);}
 }
});
test('bundled QA verifier still matches immutable archive metadata',()=>{
 assert(receipt,'receipt.json missing');
 const manifest=JSON.parse(read('manifest.json'));
 const verifier=manifest.metadata.find(e=>e.archivePath==='metadata/verify-restored.mjs');
 assert(verifier);assert.equal(hash(read('verify-restored.mjs')),verifier.sha256);
 assert.equal(receipt.verifierSha256,verifier.sha256);
});
test('human-facing QA Markdown links resolve inside the converged evidence tree',()=>{
 for(const name of ['README.md','source-gap.md']){
  const text=read(name).toString('utf8');
  for(const[,url]of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)){
   if(/^(https?:|mailto:|#)/.test(url))continue;
   assert(fs.existsSync(path.resolve(root,url.split('#')[0])),name+' -> '+url);
  }
 }
});
