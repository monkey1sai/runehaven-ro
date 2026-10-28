import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { commandOf } from './policy.mjs';
import { createSession } from './session.mjs';

let session,stopping=false;
const output=value=>process.stdout.write(JSON.stringify(value)+'\n');
async function shutdown(){if(stopping)return;stopping=true;try{await session?.cancel();process.exitCode=0;}catch{process.exitCode=1;}process.exit();}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
try{
  const {values}=parseArgs({options:{editor:{type:'string'},'mcp-home':{type:'string'}}});
  session=await createSession({editor:values.editor,mcpHome:values['mcp-home']});
  if(stopping)await session.close();
  else{
    output({ready:true,evidence:session.evidence,mode:'background-offscreen'});
    for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
      if(stopping)break;
      try{
        if(line.length>4096)throw Error('COMMAND_DENIED');const command=commandOf(JSON.parse(line));
        const result=command.op==='key'?await session.key(command.key):command.op==='screenshot'?await session.screenshot(command.filename):await session[command.op]();
        output({op:command.op,ok:true,result});
        if(command.op==='close'||command.op==='missing')break;
      }catch{let cleanup='PASS';try{await session.close();}catch{cleanup='FAILED';}output({ok:false,error:'COMMAND_OR_OPERATION_FAILED',cleanup});process.exitCode=1;break;}
    }
  }
}catch{output({ok:false,error:'STARTUP_FAILED_CHECK_PATHS_VERSION_AND_BUILD'});process.exitCode=1;}
finally{try{await session?.close();}catch{output({ok:false,error:'CLEANUP_FAILED_INSPECT_OWNED_PIDS'});process.exitCode=1;}process.stdin.destroy();}
