import { readFileSync, realpathSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative, isAbsolute, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const PORT = 18943;
export const VERSIONS = Object.freeze({ server: '0.5.30', sdk: '1.32.1', ws: '8.22.0' });
export const KEYS = Object.freeze(['W','A','S','D','M','B','G','Tab','Enter','Escape','One','Two','Three','Four','Five','Six','Q','E','R','T','X','F1','F3','F8']);
const fields = { missing: [], start: [], policy: [], play: [], stop: [], audit: [], close: [], key: ['key'], screenshot: ['filename'] };
export function commandOf(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(fields, value.op)) throw Error('COMMAND_DENIED');
  if (Object.keys(value).some(k => k !== 'op' && !fields[value.op].includes(k))) throw Error('COMMAND_DENIED');
  if (value.op === 'key' && !KEYS.includes(value.key)) throw Error('KEY_DENIED');
  if (value.op === 'screenshot' && !/^capture-[a-z0-9-]{1,80}\.png$/.test(value.filename)) throw Error('CAPTURE_DENIED');
  return value;
}
export function configOf(options = {}) {
  const root = realpathSync(options.root ?? ROOT);
  const editor = options.editor ?? process.env.RUNEHAVEN_UNREAL_EDITOR;
  const mcpHome = options.mcpHome ?? process.env.RUNEHAVEN_UNREAL_MCP_HOME;
  if (!editor || !mcpHome) throw Error('PATH_CONFIGURATION_REQUIRED');
  if (!isAbsolute(editor) || !isAbsolute(mcpHome) || /[\r\n]/.test(editor + mcpHome)) throw Error('INVALID_TOOL_PATH');
  const project = join(root, 'unreal/Runehaven/Runehaven.uproject');
  if (!existsSync(project) || !existsSync(editor)) throw Error('TOOL_OR_PROJECT_MISSING');
  return { root, editor: realpathSync(editor), mcpHome: realpathSync(mcpHome), project, port: PORT };
}
export function toolingPaths(home) {
  const modules = join(home, 'node_modules');
  const lock = JSON.parse(readFileSync(new URL('./runtime-lock.json',import.meta.url),'utf8'));
  if (runtimeDigest(modules) !== lock.sha256) throw Error('TOOL_INTEGRITY_MISMATCH');
  for (const [name, version] of [['unreal-engine-mcp-server',VERSIONS.server],['@modelcontextprotocol/sdk',VERSIONS.sdk],['ws',VERSIONS.ws]]) {
    if (JSON.parse(readFileSync(join(modules,name,'package.json'),'utf8')).version !== version) throw Error('TOOL_VERSION_MISMATCH');
  }
  return { client:join(modules,'@modelcontextprotocol/sdk/dist/esm/client/index.js'), stdio:join(modules,'@modelcontextprotocol/sdk/dist/esm/client/stdio.js'), ws:join(modules,'ws/wrapper.mjs'), server:join(modules,'unreal-engine-mcp-server/dist/cli.js') };
}
export function runtimeDigest(modules) {
  const entries=[];
  const visit=directory=>{
    for(const item of readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
      if(directory===modules && ['.bin','.package-lock.json'].includes(item.name))continue;
      const path=join(directory,item.name);
      if(item.isSymbolicLink())throw Error('RUNTIME_LINK_DENIED');
      if(item.isDirectory())visit(path);
      else entries.push([relative(modules,path).replaceAll('\\','/'),sha256(readFileSync(path))]);
    }
  };visit(modules);return sha256(JSON.stringify(entries));
}
// Do not inherit arbitrary MCP, Node, proxy or credential variables, or load .env.
export function childEnvironment(extra = {}, source = process.env) {
  const names = ['PATH','SystemRoot','WINDIR','COMSPEC','USERPROFILE','HOMEDRIVE','HOMEPATH','APPDATA','LOCALAPPDATA','ProgramData','ProgramFiles','ProgramFiles(x86)','CommonProgramFiles','TEMP','TMP'];
  const environment = {};
  for (const [name,value] of Object.entries(source)) if (names.some(n=>n.toLowerCase()===name.toLowerCase()) && value!==undefined) environment[name]=value;
  return {...environment,...extra};
}
export function listeningSockets(output, port = PORT) {
  return output.split(/\r?\n/).map(s=>s.trim().split(/\s+/))
    .filter(a=>a[0]==='TCP'&&a[1]?.endsWith(`:${port}`)&&a[3]==='LISTENING')
    .map(a=>({address:a[1],pid:Number(a[4])}));
}
export function checkedTool(result) {
  const payload=result?.structuredContent;
  if(result?.isError || !payload || payload.success!==true || result.success===false) throw Error('MCP_OPERATION_FAILED');
  return payload;
}
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function treeHashes(root, locations) {
  const result={};
  const visit=path=>{
    const name=relative(root,path).replaceAll('\\','/');
    if(realpathSync(path)!==resolve(path)) throw Error('SOURCE_LINK_DENIED');
    if(statSync(path).isDirectory()) for(const entry of readdirSync(path).sort())visit(join(path,entry));
    else result[name]=sha256(readFileSync(path).toString('utf8').replaceAll('\r\n','\n'));
  };
  for(const location of locations){const path=resolve(root,location);if(isAbsolute(location)||relative(root,path).startsWith('..'))throw Error('SOURCE_PATH_DENIED');visit(path);}
  return result;
}
export const BUILD_INPUTS = ['unreal/Runehaven/Source','unreal/Runehaven/Config','unreal/Runehaven/SourceData','unreal/Runehaven/Runehaven.uproject','unreal/Runehaven/Plugins/McpAutomationBridge/Source','unreal/Runehaven/Plugins/McpAutomationBridge/Config','unreal/Runehaven/Plugins/McpAutomationBridge/McpAutomationBridge.uplugin'];
export function buildBinding(root) {
  return {inputs:treeHashes(root,BUILD_INPUTS),binaries:Object.fromEntries([
    'unreal/Runehaven/Binaries/Win64/UnrealEditor-Runehaven.dll',
    'unreal/Runehaven/Plugins/McpAutomationBridge/Binaries/Win64/UnrealEditor-McpAutomationBridge.dll',
  ].map(path=>[path,sha256(readFileSync(join(root,path)))]))};
}
export function verifyBuild(root) {
  const recorded=JSON.parse(readFileSync(join(root,'.local/unreal-mcp/build.json'),'utf8'));
  if(JSON.stringify(recorded.binding)!==JSON.stringify(buildBinding(root)))throw Error('BUILD_BINDING_MISMATCH');
  return recorded;
}
