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
const child=spawn(dotnet,[ubt,'RunehavenEditor','Win64','Development',
  `-Project=${join(ROOT,'unreal/Runehaven/Runehaven.uproject')}`,
  `-Plugin=${join(ROOT,'unreal/Runehaven/Plugins/McpAutomationBridge/McpAutomationBridge.uplugin')}`,
  '-WaitMutex','-NoHotReload','-MaxParallelActions=2','-NoUBA','-NoXGE'],
  {cwd:ROOT,env:childEnvironment(),windowsHide:true,stdio:['ignore','pipe','pipe']});
for(const stream of [child.stdout,child.stderr])stream.on('data',bytes=>{output.write(bytes);process.stdout.write(bytes);});
child.on('error',()=>{output.end();console.error('UBT_START_FAILED_CHECK_ENGINE_PATH');process.exitCode=1;});
child.on('close',code=>{
  output.end();if(code!==0){process.exitCode=1;return;}
  writeFileSync(join(directory,'build.json'),JSON.stringify({builtAt:new Date().toISOString(),log,binding:buildBinding(ROOT)},null,2)+'\n');
  console.log('Build binding recorded.');
});
