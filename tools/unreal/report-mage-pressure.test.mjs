import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyInventory,verifyBout,coverOccludes} from './report-mage-pressure.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
function fixture(base=1){
 const stats=['str','agi','vit','int','dex','luk'],styles=['aggressive','defensive','deceptive'];
 const profile=(job,focus)=>({job,stats:Object.fromEntries(stats.map(s=>[s,s===focus?40:1]))});
 const inputs=[];for(const policy of [base,base+1])for(const seed of [1,7])for(const seat of [0,1])for(const style of styles)for(const stat of stats){const mage=profile('magician',stat),sword=profile('swordsman','str');inputs.push({caseId:`v${policy}-seed${seed}-seat${seat}-${style}-${stat}`,group:'mage-pressure-v1',policy,seed,styleIndex:styles.indexOf(style),swordStyle:style,preset:stat,mageActor:seat?'enemy':'player',swappedSpawns:false,playerInput:seat?sword:mage,enemyInput:seat?mage:sword});}
 const header={experimentVersion:`RH-UE-MAGE-PRESSURE-COMPARE-v${base}`,tactics:{version:`RH-UE-TACTICS-v${base}`},pressureTactics:{version:`RH-UE-TACTICS-v${base+1}`},inventory:inputs},bytes=Buffer.from(JSON.stringify(header));
 const summary={headerSha256:hash(bytes),recorded:144,expected:144,cases:inputs.map(input=>({input,artifact:`cases/${input.caseId}.json`,verified:true,chunkReplayEqual:true,error:''}))};
 return {header,bytes,summary};
}
test('accepts complete bound inventory, rejects changed header and duplicate artifact',()=>{
 const {bytes,summary}=fixture();assert.equal(verifyInventory(bytes,summary).inventory.length,144);
 assert.throws(()=>verifyInventory(Buffer.from(bytes.toString()+' '),summary),/Header binding/);
 summary.cases[1].artifact=summary.cases[0].artifact;assert.throws(()=>verifyInventory(bytes,summary),/Unique artifacts/);
});
test('cover experiment binds the complete v2/v3 pair and rejects other policy inventory',()=>{
 const {bytes,summary}=fixture(2);assert.equal(verifyInventory(bytes,summary).inventory.length,144);
 const wrong=fixture();wrong.header.experimentVersion='RH-UE-MAGE-PRESSURE-COMPARE-v2';const b=Buffer.from(JSON.stringify(wrong.header));wrong.summary.headerSha256=hash(b);
 assert.throws(()=>verifyInventory(b,wrong.summary));
});
test('rejects duplicated 145th case and rehashed semantic input or policy drift',()=>{
 const a=fixture(2);a.summary.cases.push(a.summary.cases[100]);assert.throws(()=>verifyInventory(a.bytes,a.summary),/Exactly 144 case rows/);
 for(const change of [c=>c.seed=999,c=>c.mageActor='other',c=>c.styleIndex=99,c=>c.playerInput.stats.str=99,c=>c.swappedSpawns=true]){
  const f=fixture(2);change(f.header.inventory[100]);const b=Buffer.from(JSON.stringify(f.header));f.summary.headerSha256=hash(b);assert.throws(()=>verifyInventory(b,f.summary),/Canonical fixed input/);
 }
 const f=fixture(2);f.header.pressureTactics.version='RH-UE-TACTICS-v2';const b=Buffer.from(JSON.stringify(f.header));f.summary.headerSha256=hash(b);assert.throws(()=>verifyInventory(b,f.summary),/Candidate policy binding/);
});
test('independent cover audit rejects historical false cover and tangents',()=>{
 const c={points:{pillar:[[350,100]]},numbers:{pillarHalfCm:80,coverInsetCm:1}};
 assert(!coverOccludes([0,-657],[600,100],c));assert(coverOccludes([0,-657],[350,350],c));
 assert(coverOccludes([100,100],[600,100],c));assert(coverOccludes([350,-150],[350,350],c));
 assert(!coverOccludes([100,180],[600,180],c));assert(!coverOccludes([190,100],[350,260],c));
 assert(!coverOccludes([600,100],[600,100],c));assert(!coverOccludes([0,100],[350,100],c));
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
