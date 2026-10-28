import { spawn } from 'node:child_process';
import { mkdirSync,writeFileSync,createWriteStream,existsSync } from 'node:fs';
import { dirname,join,resolve,isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT,childEnvironment,buildBinding } from './policy.mjs';

const {values}=parseArgs({options:{editor:{type:'string'}}});
const editor=values.editor??process.env.RUNEHAVEN_UNREAL_EDITOR;
if(process.platform!=='win32'||!editor||!isAbsolute(editor)||!existsSync(editor))throw Error('VALID_WINDOWS_EDITOR_PATH_REQUIRED');
const engine=resolve(dirname(editor),'../..');
const dotnet=join(engine,'Binaries/ThirdParty/DotNet/10.0/win-x64/dotnet.exe');
const ubt=join(engine,'Binaries/DotNET/UnrealBuildTool/UnrealBuildTool.dll');
const directory=join(ROOT,'.local/unreal-mcp');mkdirSync(directory,{recursive:true});
const log=join(directory,`build-${Date.now()}.log`),output=createWriteStream(log,{flags:'wx'});
// Build the project target, which includes its enabled Editor plugin.
// Foreign-plugin mode omits the game module and shares the UBT makefile key.
const common=[ubt,'RunehavenEditor','Win64','Development',
  `-Project=${join(ROOT,'unreal/Runehaven/Runehaven.uproject')}`,
  '-WaitMutex','-NoHotReload','-MaxParallelActions=2','-NoUBA','-NoXGE'];
async function build(extra){
  return await new Promise(resolveCode=>{
    const child=spawn(dotnet,[...common,...extra],{cwd:ROOT,env:childEnvironment(),windowsHide:true,stdio:['ignore','pipe','pipe']});
    for(const stream of [child.stdout,child.stderr])stream.on('data',bytes=>{output.write(bytes);process.stdout.write(bytes);});
    child.on('error',()=>{console.error('UBT_START_FAILED_CHECK_ENGINE_PATH');resolveCode(1);});
    child.on('close',code=>resolveCode(code===0?0:1));
  });
}
try {
  if(await build([])!==0)process.exitCode=1;
  else {
    writeFileSync(join(directory,'build.json'),JSON.stringify({builtAt:new Date().toISOString(),log,binding:buildBinding(ROOT)},null,2)+'\n');
    console.log('Build binding recorded.');
  }
} finally {output.end();}
