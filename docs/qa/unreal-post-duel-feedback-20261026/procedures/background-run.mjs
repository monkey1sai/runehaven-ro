import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, openSync, closeSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = 'D:\\agyGame\\.worktrees\\combat-greybox-20261021';
const qa = path.join(root, 'docs/qa/unreal-post-duel-feedback-20261026');
export function start(name, tests, rendered = false, expectedDll) {
  if(!/^[A-F0-9]{64}$/.test(expectedDll??'')) throw Error('Explicit DLL hash required');
  if (!/^(background|regression)\d{2}$/.test(name) || !/^Runehaven\.[A-Za-z0-9.+]+$/.test(tests)) throw Error('Invalid test selection');
  const receipt = path.join(qa, `${name}-launch.json`);
  const exitReceipt = path.join(qa, `${name}-exit.json`);
  if (existsSync(receipt) || existsSync(exitReceipt) || existsSync(path.join(qa,name))) throw Error('Refuse replacing evidence');
  const dllSha256 = createHash('sha256').update(readFileSync(path.join(root,'unreal/Runehaven/Binaries/Win64/UnrealEditor-Runehaven.dll'))).digest('hex').toUpperCase();
  if (dllSha256 !== expectedDll) throw Error('DLL drift');
  const exe = 'D:\\Epic Games\\UE_5.8\\UE_5.8\\Engine\\Binaries\\Win64\\UnrealEditor.exe';
  const args = [path.join(root,'unreal/Runehaven/Runehaven.uproject'), '/Game/Forest/Maps/ForestEdge', '-game', '-unattended', '-nosplash','-stdout','-FullStdOutLogOutput'];
  const ddc = path.join(root,'.local/post-duel-feedback-delivery-20261026/ddc');
  mkdirSync(ddc,{recursive:true});
  args.push('-ddc=InstalledNoZenLocalFallback',`-LocalDataCachePath=${ddc}`);
  args.push(...(rendered ? ['-RenderOffScreen','-windowed','-ResX=1280','-ResY=720'] : ['-nullrhi','-nosound']));
  args.push(`-ExecCmds=Automation RunTests ${tests}`, '-TestExit=Automation Test Queue Empty', `-ReportExportPath=${path.join(qa,name)}`, `-abslog=${path.join(qa,name+'.txt')}`);
  const stdout = openSync(path.join(qa,name+'-stdout.txt'),'wx');
  const stderr = openSync(path.join(qa,name+'-stderr.txt'),'wx');
  const child = spawn(exe, args, { cwd: root, windowsHide:true, stdio:['ignore',stdout,stderr] });
  closeSync(stdout);closeSync(stderr);
  const result = { pid: child.pid, startedAt:new Date().toISOString(), exe, arguments:args, dllSha256, invocation:'Node MCP direct native process', acceptanceMode:rendered?'background rendered UE; no native OS window':'background nullrhi deterministic tests', foregroundActivationRequested:false };
  writeFileSync(receipt, JSON.stringify(result,null,2)+'\n', {flag:'wx'});
  child.once('exit',(code,signal)=>writeFileSync(exitReceipt,JSON.stringify({pid:child.pid,finishedAt:new Date().toISOString(),code,signal},null,2)+'\n',{flag:'wx'}));
  child.once('error',error=>writeFileSync(exitReceipt,JSON.stringify({pid:child.pid,finishedAt:new Date().toISOString(),error:String(error)},null,2)+'\n',{flag:'wx'}));
  child.unref();
  return result;
}
