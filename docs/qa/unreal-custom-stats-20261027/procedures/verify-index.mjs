import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const git=(args,options={})=>{const r=spawnSync('git',args,{maxBuffer:128*1024*1024,...options});assert.equal(r.status,0,r.stderr.toString());return r.stdout;};
const hash=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const qa='docs/qa/unreal-custom-stats-20261027',seal=JSON.parse(readFileSync(`${qa}/delivery-binding.json`));
for(const f of [...seal.sources,...seal.artifacts.map(f=>({...f,path:`${qa}/${f.path}`}))])assert.equal(hash(readFileSync(f.path)),f.sha256,f.path);
const files=git(['diff','--cached','--name-only','-z']).toString().split('\0').filter(Boolean),records=[];
const attrs=git(['check-attr','-z','--stdin','text'],{input:files.join('\0')+'\0'}).toString().split('\0'),raw=new Set();
for(let i=0;i+2<attrs.length;i+=3)if(attrs[i+2]==='unset')raw.add(attrs[i]);
for(let start=0;start<files.length;start+=30){const batch=files.slice(start,start+30),blobs=git(['cat-file','--batch'],{input:batch.map(p=>':'+p).join('\n')+'\n'});let pos=0;
 for(const path of batch){const end=blobs.indexOf(10,pos),m=/^[a-f0-9]+ blob (\d+)$/.exec(blobs.subarray(pos,end).toString());assert(m,path);const bytes=blobs.subarray(end+1,end+1+Number(m[1]));pos=end+1+bytes.length+1;
 const actual=readFileSync(path),pointer=bytes.length<1024?/^version https:\/\/git-lfs.github.com\/spec\/v1\noid sha256:([a-f0-9]{64})\nsize (\d+)\n$/.exec(bytes.toString()):null;
 if(pointer){assert.equal(actual.length,Number(pointer[2]));assert.equal(hash(actual),pointer[1].toUpperCase());}
 else if(raw.has(path))assert(bytes.equals(actual),`Frozen bytes ${path}`);
 else assert.equal(bytes.toString('utf8'),actual.toString('utf8').replaceAll('\r\n','\n'),path);
 records.push({path,kind:pointer?'lfs':raw.has(path)?'raw':'source',bytes:actual.length,sha256:hash(actual),blob:hash(bytes)});
 }}
writeFileSync('D:/agyGame/.local/custom-stats-delivery-20261027/staged-binding.json',JSON.stringify({status:'PASS',checkedAt:new Date().toISOString(),files:records},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'PASS',files:records.length,lfs:records.filter(r=>r.kind==='lfs').length,raw:records.filter(r=>r.kind==='raw').length}));
