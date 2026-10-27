import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const [clone,expectedHead,output]=process.argv.slice(2);
assert(clone&&expectedHead&&output);
const git=(args,options={})=>{const r=spawnSync('git',args,{cwd:clone,maxBuffer:128*1024*1024,...options});assert.equal(r.status,0,r.stderr.toString());return r.stdout;};
const sha=b=>createHash('sha256').update(b).digest('hex');
const head=git(['rev-parse','HEAD']).toString().trim();assert.equal(head,expectedHead);
const env=git(['lfs','env']).toString(),media=env.split(/\r?\n/).find(l=>l.startsWith('LocalMediaDir=')).slice(14);
assert.equal(resolve(media),resolve(clone,'.git/lfs/objects'));assert(/LocalReferenceDirs=\r?\n/.test(env));assert(!existsSync(resolve(clone,'.git/objects/info/alternates')));
const files=git(['ls-files','-z']).toString().split('\0').filter(Boolean),attrs=git(['check-attr','-z','--stdin','text'],{input:files.join('\0')+'\0'}).toString().split('\0');
const raw=new Set();for(let i=0;i+2<attrs.length;i+=3)if(attrs[i+2]==='unset')raw.add(attrs[i]);
let lfs=0,rawFiles=0,totalBytes=0;const records=[];
for(let start=0;start<files.length;start+=30){const batch=files.slice(start,start+30),blobs=git(['cat-file','--batch'],{input:batch.map(p=>'HEAD:'+p).join('\n')+'\n'});let pos=0;
 for(const path of batch){const end=blobs.indexOf(10,pos),m=/^[a-f0-9]+ blob (\d+)$/.exec(blobs.subarray(pos,end).toString());assert(m,path);const bytes=blobs.subarray(end+1,end+1+Number(m[1]));pos=end+1+bytes.length+1;
  const pointer=bytes.length<1024?/^version https:\/\/git-lfs.github.com\/spec\/v1\noid sha256:([a-f0-9]{64})\nsize (\d+)\n$/.exec(bytes.toString()):null;
  if(pointer||raw.has(path)){const actual=readFileSync(resolve(clone,path)),expected=pointer?pointer[1]:sha(bytes),size=pointer?Number(pointer[2]):bytes.length;assert.equal(actual.length,size,path);assert.equal(sha(actual),expected,path);if(pointer)lfs++;else rawFiles++;totalBytes+=actual.length;records.push({path,bytes:actual.length,sha256:expected,kind:pointer?'lfs':'raw'});}
 }
}
assert.equal(git(['status','--porcelain']).toString(),'');const fsck=git(['lfs','fsck']).toString().trim();
const result={status:'PASS',checkedAt:new Date().toISOString(),head,clone,trackedFiles:files.length,lfsFiles:lfs,preservedRawFiles:rawFiles,checkedBytes:totalBytes,mediaDir:media,noAlternates:true,noReferenceDirs:true,workingTreeClean:true,fsck,files:records};
writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({...result,files:undefined}));
