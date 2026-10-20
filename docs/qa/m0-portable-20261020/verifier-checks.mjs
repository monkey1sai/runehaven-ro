// Characterization tests of the immutable archive's read-only verifier.
// All fixtures are newly created under this worktree's ignored scratch and are retained.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const dir=path.dirname(fileURLToPath(import.meta.url));
const worktree=path.resolve(dir,'../../..');
const scratch=path.join(worktree,'.local/ab-convergence/verifier-fixtures');fs.mkdirSync(scratch,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(){
 const root=fs.mkdtempSync(path.join(scratch,'probe-'));
 fs.mkdirSync(path.join(root,'metadata'));fs.mkdirSync(path.join(root,'candidate'));
 fs.writeFileSync(path.join(root,'candidate/example.txt'),'abc');
 const manifest={schema:'rh-m0-portable-manifest/1',payload:[{archivePath:'candidate/example.txt',bytes:3,sha256:hash('abc')}],metadata:[],counts:{payloadFiles:1,payloadBytes:3}};
 const save=()=>fs.writeFileSync(path.join(root,'metadata/manifest.json'),JSON.stringify(manifest));save();
 return {root,manifest,save};
}
function run(f){
 const result=spawnSync(process.execPath,[path.join(dir,'verify-restored.mjs'),f.root],{encoding:'utf8'});
 fs.writeFileSync(f.root+'.stdout.txt',result.stdout||'');fs.writeFileSync(f.root+'.stderr.txt',result.stderr||'');
 assert.equal(result.error,undefined,'Verifier process must execute');return result;
}
function rejects(f,pattern){const r=run(f);assert.equal(r.status,1);assert.match(r.stderr,pattern);assert(!r.stdout.includes('"status": "PASS"'));}
test('valid pristine restore passes and verifier leaves bytes untouched',()=>{
 const f=fixture();const before=fs.readFileSync(path.join(f.root,'metadata/manifest.json'));
 const r=run(f);assert.equal(r.status,0);const value=JSON.parse(r.stdout);
 assert.equal(value.status,'PASS');assert.equal(value.payloadFiles,1);assert.equal(value.payloadBytes,3);assert.equal(value.archiveRegularFiles,2);
 assert(fs.readFileSync(path.join(f.root,'metadata/manifest.json')).equals(before));assert.equal(fs.readFileSync(path.join(f.root,'candidate/example.txt'),'utf8'),'abc');
});
test('same-length corrupted payload is rejected by content digest',()=>{const f=fixture();fs.writeFileSync(path.join(f.root,'candidate/example.txt'),'abd');rejects(f,/Bytes\/SHA256 mismatch/);});
test('extra undeclared file cannot be hidden by valid payload hashes',()=>{const f=fixture();fs.writeFileSync(path.join(f.root,'candidate/extra.txt'),'x');rejects(f,/Archive file set differs/);});
test('relative traversal is rejected before opening an outside path',()=>{const f=fixture();f.manifest.payload[0].archivePath='../outside';f.save();rejects(f,/Traversal path/);});
test('POSIX absolute manifest path is rejected',()=>{const f=fixture();f.manifest.payload[0].archivePath='/outside';f.save();rejects(f,/Unsafe relative path/);});
test('Windows absolute manifest path is rejected on all hosts',()=>{const f=fixture();f.manifest.payload[0].archivePath='C:/outside';f.save();rejects(f,/Unsafe relative path/);});
test('duplicate declared path is rejected despite matching bytes',()=>{const f=fixture();f.manifest.payload.push({...f.manifest.payload[0]});f.save();rejects(f,/Duplicate path/);});
test('hard-linked payload is rejected, including link outside restore tree',()=>{const f=fixture();fs.linkSync(path.join(f.root,'candidate/example.txt'),f.root+'.hardlink');rejects(f,/hardlink/);});
test('symlinked ancestor or Windows junction cannot redirect declared payload',t=>{
 const f=fixture();const actual=f.root+'.actual';fs.renameSync(path.join(f.root,'candidate'),actual);
 try{fs.symlinkSync(actual,path.join(f.root,'candidate'),process.platform==='win32'?'junction':'dir');}
 catch(e){if(e.code==='EPERM'||e.code==='EACCES'){t.skip('Host refused test symlink/junction: '+e.code);return;}throw e;}
 rejects(f,/Linked path/);
});
test('Git blob identity is checked separately from SHA256 and byte length',()=>{const f=fixture();f.manifest.payload[0].gitBlobSha1='0'.repeat(40);f.save();rejects(f,/Git blob mismatch/);});
test('declared payload totals cannot disagree with actual verified entries',()=>{const f=fixture();f.manifest.counts.payloadBytes=4;f.save();rejects(f,/Payload totals differ/);});
test('unknown manifest schema is rejected',()=>{const f=fixture();f.manifest.schema='unknown';f.save();rejects(f,/Unknown QA manifest schema/);});
