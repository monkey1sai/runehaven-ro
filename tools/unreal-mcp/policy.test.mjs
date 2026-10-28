import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {commandOf,checkedTool,childEnvironment,listeningSockets,runtimeDigest,treeHashes} from './policy.mjs';

test('only narrow commands, exact fields and game keys cross the CLI boundary',()=>{
  for(const value of [null,[],{op:'inspect'},{op:'key',key:'F12'},{op:'play',extra:true},{op:'screenshot',filename:'../capture-x.png'},{op:'__proto__'}])assert.throws(()=>commandOf(value));
  assert.deepEqual(commandOf({op:'key',key:'M'}),{op:'key',key:'M'});
  assert.equal(commandOf({op:'screenshot',filename:'capture-round-1.png'}).op,'screenshot');
});
test('MCP envelope success cannot hide native operation failure',()=>{
  for(const result of [{},{isError:true,structuredContent:{success:true}},{success:true,structuredContent:{success:false}},{content:[{text:'success'}]}])assert.throws(()=>checkedTool(result));
  assert.equal(checkedTool({structuredContent:{success:true,result:{routedToPIE:true}}}).success,true);
});
test('hostile inherited MCP/Node/proxy/key variables are not passed to children',()=>{
  const env=childEnvironment({RUNEHAVEN_MCP_SESSION_TOKEN:'ephemeral'},{Path:'os',SystemRoot:'windows',NODE_OPTIONS:'--require evil',MCP_AUTOMATION_ALLOW_NON_LOOPBACK:'true',HTTPS_PROXY:'external',API_KEY:'private'});
  assert.deepEqual(env,{Path:'os',SystemRoot:'windows',RUNEHAVEN_MCP_SESSION_TOKEN:'ephemeral'});
});
test('detect wildcard and IPv6 port owners, ignore established and other ports',()=>{
  assert.deepEqual(listeningSockets('TCP 0.0.0.0:18943 0.0.0.0:0 LISTENING 22\nTCP [::]:18943 [::]:0 LISTENING 33\nTCP 127.0.0.1:18944 0.0.0.0:0 LISTENING 44\nTCP 127.0.0.1:18943 127.0.0.1:88 ESTABLISHED 55'),[{address:'0.0.0.0:18943',pid:22},{address:'[::]:18943',pid:33}]);
});
test('source binding is LF stable; runtime digest detects added/changed dependencies',()=>{
  const dir=mkdtempSync(join(tmpdir(),'rh-mcp-policy-'));
  try{
    mkdirSync(join(dir,'modules'));writeFileSync(join(dir,'source'),'a\r\nb\r\n');
    const first=treeHashes(dir,['source']);writeFileSync(join(dir,'source'),'a\nb\n');assert.deepEqual(treeHashes(dir,['source']),first);
    assert.throws(()=>treeHashes(dir,['../outside']));
    const modules=join(dir,'modules');writeFileSync(join(modules,'entry.js'),'safe');const digest=runtimeDigest(modules);
    writeFileSync(join(modules,'entry.js'),'changed');assert.notEqual(runtimeDigest(modules),digest);
    writeFileSync(join(modules,'entry.js'),'safe');writeFileSync(join(modules,'extra.js'),'new');assert.notEqual(runtimeDigest(modules),digest);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
