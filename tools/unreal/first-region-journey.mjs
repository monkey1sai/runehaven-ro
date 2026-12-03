import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, childEnvironment, verifyBuild } from '../unreal-mcp/policy.mjs';

const { values } = parseArgs({ options: { editor: { type: 'string' } } });
if (!values.editor) throw Error('Pass --editor <UnrealEditor.exe>');
const editor = resolve(values.editor);
if (!editor.toLowerCase().endsWith('\\unrealeditor.exe')) throw Error('Expected Windows UnrealEditor.exe');
verifyBuild(ROOT);
const id = randomUUID();
const directory = join(ROOT, '.local', 'first-region', id);
mkdirSync(directory, { recursive: true });
const project = join(ROOT, 'unreal', 'Runehaven', 'Runehaven.uproject');

async function run(name, suite, expected, gameArgs = []) {
  const report = join(directory, name);
  mkdirSync(report);
  const args = [project, ...gameArgs, '-unattended', '-nosplash', '-NoP4', '-NoLiveCoding',
    '-ddc=InstalledNoZenLocalFallback', '-LocalDataCachePath=' + join(ROOT, '.local', 'unreal-mcp', 'ddc'),
    '-ExecCmds=Automation RunTests ' + suite, '-TestExit=Automation Test Queue Empty',
    '-ReportExportPath=' + report, '-abslog=' + join(report, 'engine.log')];
  const child = spawn(editor, args, { cwd: ROOT, env: childEnvironment(), windowsHide: true, stdio: 'ignore' });
  const timer = setTimeout(() => child.kill(), 480_000);
  let code;
  try {
    code = await new Promise((done, reject) => { child.on('error', reject); child.on('exit', done); });
  } finally { clearTimeout(timer); }
  const output = JSON.parse(readFileSync(join(report, 'index.json'), 'utf8').replace(/^\uFEFF/, ''));
  const tests = output.tests.map(test => ({ name: test.fullTestPath, state: test.state,
    messages: test.entries.map(entry => entry.event?.message).filter(Boolean) }));
  const passed = code === 0 && tests.length === expected.length &&
    expected.every(path => tests.some(test => test.name === path && test.state === 'Success'));
  const result = { id, name, pid: child.pid, code, passed, tests };
  writeFileSync(join(report, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
  if (!passed) throw Error('Failed: ' + report);
}

await run('rules', 'Runehaven.FirstRegion.Progress', [
  'Runehaven.FirstRegion.Progress.RoundTrip', 'Runehaven.FirstRegion.Progress.SaveConflict'], ['-NullRHI']);
const scene = ['/Game/Forest/Maps/ForestEdge', '-game', '-RenderOffScreen', '-windowed', '-ResX=1280', '-ResY=720',
  '-d3d11', '-FirstRegionAcceptance=' + id];
await run('create', 'Runehaven.FirstRegion.Journey', ['Runehaven.FirstRegion.Journey'], scene);
await run('restart', 'Runehaven.FirstRegion.Journey', ['Runehaven.FirstRegion.Journey'], [...scene, '-FirstRegionResume']);
console.log('Two-process evidence: ' + directory);
