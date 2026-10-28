import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,treeHashes} from './policy.mjs';

test('vendored source matches reviewed manifest and exactly five intentional patches',()=>{
  const manifest=JSON.parse(readFileSync(new URL('./source-manifest.json',import.meta.url),'utf8'));
  const current=treeHashes(join(ROOT,'unreal/Runehaven/Plugins/McpAutomationBridge'),['Source','Config','McpAutomationBridge.uplugin','LICENSE','AGENTS.md','README.md','CHANGELOG.md']);
  assert.deepEqual(current,manifest.local);
  assert.deepEqual(Object.keys(current).filter(p=>current[p]!==manifest.upstream[p]),manifest.changed);
  assert.equal(manifest.changed.length,5);
});
