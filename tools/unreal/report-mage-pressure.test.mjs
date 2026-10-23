import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyInventory,verifyBout} from './report-mage-pressure.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
function fixture(){
 const inputs=[];for(const policy of [1,2])for(const seed of [1,7])for(const seat of [0,1])for(const style of ['aggressive','defensive','deceptive'])for(const stat of ['str','agi','vit','int','dex','luk'])inputs.push({caseId:`v${policy}-seed${seed}-seat${seat}-${style}-${stat}`,policy,seed,seat,style,stat});
 const header={experimentVersion:'RH-UE-MAGE-PRESSURE-COMPARE-v1',inventory:inputs},bytes=Buffer.from(JSON.stringify(header));
 const summary={headerSha256:hash(bytes),recorded:144,expected:144,cases:inputs.map(input=>({input,artifact:`cases/${input.caseId}.json`,verified:true,chunkReplayEqual:true,error:''}))};
 return {header,bytes,summary};
}
test('accepts complete bound inventory, rejects changed header and duplicate artifact',()=>{
 const {bytes,summary}=fixture();assert.equal(verifyInventory(bytes,summary).inventory.length,144);
 assert.throws(()=>verifyInventory(Buffer.from(bytes.toString()+' '),summary),/Header binding/);
 summary.cases[1].artifact=summary.cases[0].artifact;assert.throws(()=>verifyInventory(bytes,summary),/Unique artifacts/);
});
test('rejects header/summary input mismatch even after recomputing header hash',()=>{
 const {header,summary}=fixture();header.inventory[0]={...header.inventory[0],seed:999};const bytes=Buffer.from(JSON.stringify(header));summary.headerSha256=hash(bytes);
 assert.throws(()=>verifyInventory(bytes,summary),/Header inventory binding/);
});
test('rejects a different legitimate bout with a matching cryptographic hash',()=>{
 const {summary}=fixture(),c=summary.cases[0];let bytes=Buffer.from(JSON.stringify({...c,input:{...c.input}}));c.artifactSha256=hash(bytes);assert.equal(verifyBout(c,bytes).input.caseId,c.input.caseId);
 bytes=Buffer.from(JSON.stringify({...c,input:{...c.input,policy:2}}));c.artifactSha256=hash(bytes);assert.throws(()=>verifyBout(c,bytes),/Artifact input binding/);
 c.artifact=summary.cases[1].artifact;assert.throws(()=>verifyBout(c,bytes),/Canonical case artifact/);
});
test('accepts Unreal UTF16LE BOM JSON while binding original bytes',()=>{
 const {header,summary}=fixture(),bytes=Buffer.from('\uFEFF'+JSON.stringify(header),'utf16le');summary.headerSha256=hash(bytes);
 assert.equal(verifyInventory(bytes,summary).inventory.length,144);
 const c=summary.cases[0],bout=Buffer.from('\uFEFF'+JSON.stringify({...c,input:{...c.input}}),'utf16le');c.artifactSha256=hash(bout);
 assert.equal(verifyBout(c,bout).input.caseId,c.input.caseId);
 assert.throws(()=>verifyBout(c,Buffer.from(bout.toString('utf16le'),'utf8')),/Artifact hash/);
});
