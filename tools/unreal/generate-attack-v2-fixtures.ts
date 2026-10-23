import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {attackV2} from '../../src/systems/duel/attackV2.ts';
const root=new URL('../../',import.meta.url);
const rules=JSON.parse(readFileSync(new URL('unreal/Runehaven/SourceData/attack-v2.json',root),'utf8'));
const cases=[];
for(const diff of [-1000,-75,0,45,1000])for(const dex of [1,40,1000000])for(let flags=0;flags<16;flags++)for(const kind of ['basic','break','magic']){
 const input={amount:157.25,hit:1000+diff,flee:1000,dex,cri:14.3,luk:1,reductionBp:783,
  physical:kind!=='magic',basic:kind==='basic',controlled:!!(flags&1),casting:!!(flags&2),sword:!!(flags&4),front:!!(flags&8)};
 const table=attackV2(input,rules,0,0);
 for(const first of [...new Set([0,table.dodge-1,table.dodge,table.dodge+table.parry-1,table.dodge+table.parry,9999])].filter(n=>n>=0))
 for(const second of [...new Set([0,Math.max(0,table.crit-1),table.crit,9999])])
  cases.push({input,first,second,expected:attackV2(input,rules,first,second)});
}
const out=new URL('unreal/Runehaven/SourceData/attack-v2-fixtures.json',root);
writeFileSync(out,JSON.stringify({version:'RH-UE-ATTACK-v2',cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,path:fileURLToPath(out)}));
