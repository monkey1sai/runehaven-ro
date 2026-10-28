import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, mkdtempSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { configOf, toolingPaths, childEnvironment, listeningSockets, checkedTool, verifyBuild, KEYS } from './policy.mjs';

// Each instance owns its handles and ephemeral capability; neither is returned.
export async function createSession(options = {}) {
  if (process.platform !== 'win32') throw Error('WINDOWS_REQUIRED');
  const config=configOf(options), paths=toolingPaths(config.mcpHome);
  const [{Client},{StdioClientTransport},{default:WebSocket}]=await Promise.all([
    import(pathToFileURL(paths.client).href),import(pathToFileURL(paths.stdio).href),import(pathToFileURL(paths.ws).href),
  ]);
  const evidenceRoot=join(config.root,'.local/unreal-mcp');
  mkdirSync(evidenceRoot,{recursive:true});
  mkdirSync(join(evidenceRoot,'ddc'),{recursive:true});
  const evidence=mkdtempSync(join(evidenceRoot,'session-'));
  const lockPath=join(evidenceRoot,'session.lock'), abort=new AbortController(), sockets=new Set();
  let editor,client,transport,token,lock,closing,state='new',auditNumber=0,spawnFailed=false;
  const exited=child=>spawnFailed||child.exitCode!==null||child.signalCode!==null;
  const listeners=()=>listeningSockets(execFileSync(join(process.env.SystemRoot??'C:/Windows','System32/netstat.exe'),['-ano','-p','tcp'],{encoding:'utf8',windowsHide:true,env:childEnvironment()}));
  const receipt=(name,data)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  const active=()=>{if(abort.signal.aborted||state==='closed')throw Error('SESSION_CANCELLED');};
  function assertOwned(){
    active();const found=listeners();
    if(!editor||exited(editor)||found.length!==1||found[0].address!==`127.0.0.1:${config.port}`||found[0].pid!==editor.pid)throw Error('LISTENER_OWNERSHIP_FAILED');
  }
  function acquire(){
    active();if(state!=='new')throw Error('SESSION_ALREADY_USED');
    verifyBuild(config.root);
    if(listeners().length)throw Error('PORT_OCCUPIED');
    lock=openSync(lockPath,'wx');state='starting';
    writeFileSync(lock,JSON.stringify({launcherPID:process.pid,evidence}));
  }
  function spawnEditor(extra,logName){
    active();editor=spawn(config.editor,[config.project,'-NoSplash','-NoLiveCoding','-ddc=InstalledNoZenLocalFallback',`-LocalDataCachePath=${join(config.root,'.local/unreal-mcp/ddc')}`,'-windowed','-d3d11','-RenderOffScreen','-unattended','-NoP4',
      '-ini:EditorSettings:[/Script/UnrealEd.EditorPerformanceSettings]:bThrottleCPUWhenNotForeground=False',`-abslog=${join(evidence,logName)}`],
      {cwd:config.root,env:childEnvironment(extra),stdio:'ignore',windowsHide:true});
    editor.on('error',()=>{spawnFailed=true;abort.abort();});
    editor.on('exit',(code,signal)=>receipt('process-exit',{code,signal}));
    receipt('process',{editorPID:editor.pid,mode:'background-offscreen'});
  }
  async function waitFor(predicate,timeout=300000){
    const until=Date.now()+timeout;
    while(Date.now()<until){active();if(!editor||exited(editor)){receipt('startup-failure',{reason:'EDITOR_EXITED',code:editor?.exitCode,signal:editor?.signalCode});throw Error('EDITOR_EXITED');}if(predicate())return;await delay(200,undefined,{signal:abort.signal});}
    receipt('startup-failure',{reason:'EDITOR_TIMEOUT'});
    throw Error('EDITOR_TIMEOUT');
  }
  async function probe(message,authenticated=false){
    assertOwned();return await new Promise((resolve,reject)=>{
      const socket=new WebSocket(`ws://127.0.0.1:${config.port}`);sockets.add(socket);let sent=false,finished=false;
      const timer=setTimeout(()=>finish(Error('PROBE_TIMEOUT')),10000);
      const cancel=()=>finish(Error('SESSION_CANCELLED'));
      function finish(error,value){if(finished)return;finished=true;clearTimeout(timer);abort.signal.removeEventListener('abort',cancel);sockets.delete(socket);socket.terminate();error?reject(error):resolve(value);}
      abort.signal.addEventListener('abort',cancel,{once:true});
      socket.once('open',()=>{if(abort.signal.aborted){cancel();return;}socket.send(JSON.stringify(authenticated?{type:'bridge_hello',capabilityToken:token}:message));});
      socket.on('message',bytes=>{
        let response;try{response=JSON.parse(bytes.toString());}catch{finish(Error('PROBE_RESPONSE_INVALID'));return;}
        if(authenticated&&response.type==='bridge_ack'&&!sent){sent=true;socket.send(JSON.stringify(message));return;}
        if(authenticated&&response.type!=='automation_response'&&response.type!=='bridge_error')return;
        finish(null,{type:response.type,success:response.success,error:response.error});
      });
      socket.once('error',()=>finish(Error('PROBE_CONNECTION_FAILED')));
      socket.once('close',()=>{if(!finished)finish(Error('PROBE_CONNECTION_CLOSED'));});
    });
  }
  function audit(){
    if(!token)throw Error('NOT_CONNECTED');let files=0,matches=0,skipped=0;
    const visit=dir=>{if(!existsSync(dir))return;for(const entry of readdirSync(dir,{withFileTypes:true})){
      const path=join(dir,entry.name);if(entry.isSymbolicLink()){skipped++;continue;}if(entry.isDirectory())visit(path);
      else if(entry.isFile()){if(statSync(path).size>32*1024*1024){skipped++;continue;}files++;const data=readFileSync(path);if(data.includes(Buffer.from(token))||data.includes(Buffer.from(token,'utf16le')))matches++;}
    }};
    for(const dir of [evidence,join(config.root,'unreal/Runehaven/Config'),join(config.root,'unreal/Runehaven/Saved/Config'),join(config.root,'unreal/Runehaven/Saved/Logs'),join(config.root,'unreal/Runehaven/Saved/Temp')])visit(dir);
    const result={files,matches,skipped};receipt('audit-'+(++auditNumber),result);return result;
  }
  async function close(){
    if(closing)return closing;
    if(state==='closed')return {ownedProcessesGone:true,listenerGone:listeners().length===0};
    abort.abort();state='closing';
    closing=(async()=>{
      let transportFailed=false;const serverPID=transport?.pid;
      for(const socket of sockets)socket.terminate();sockets.clear();
      try{if(client)await Promise.race([client.close(),delay(5000).then(()=>{throw Error('CLOSE_TIMEOUT');})]);}catch{transportFailed=true;}
      try{if(transport)await transport.close();}catch{transportFailed=true;}
      if(editor&&!exited(editor)){editor.kill();const until=Date.now()+15000;while(!exited(editor)&&Date.now()<until)await delay(100);}
      if(editor&&!exited(editor))throw Error('EDITOR_CLEANUP_FAILED');
      if(listeners().some(l=>l.pid===editor?.pid))throw Error('LISTENER_CLEANUP_FAILED');
      if(serverPID){
        const until=Date.now()+5000;let alive=true;
        while(alive&&Date.now()<until){try{process.kill(serverPID,0);}catch(error){if(error.code!=='ESRCH')throw error;alive=false;}if(alive)await delay(100);}
        if(alive)throw Error('MCP_SERVER_STILL_RUNNING');
      }
      const tokenAudit=token?audit():undefined;
      if(lock!==undefined){closeSync(lock);unlinkSync(lockPath);lock=undefined;}
      editor=undefined;client=undefined;transport=undefined;token=undefined;state='closed';
      const result={ownedProcessesGone:true,listenerGone:listeners().length===0,tokenAudit};receipt('closed',result);
      if(transportFailed)throw Error('TRANSPORT_CLEANUP_FAILED');
      if(tokenAudit?.matches)throw Error('TOKEN_PERSISTENCE_DETECTED');
      return result;
    })();
    try{return await closing;}finally{closing=undefined;}
  }
  async function guarded(operation){try{return await operation();}catch(error){try{await close();}catch{throw Error('OPERATION_AND_CLEANUP_FAILED');}throw error;}}
  async function missing(){return guarded(async()=>{
    acquire();spawnEditor({},'missing-token.log');const log=join(evidence,'missing-token.log');
    await waitFor(()=>existsSync(log)&&readFileSync(log,'utf8').includes('Runehaven MCP disabled: session capability unavailable.'));
    if(listeners().length)throw Error('MISSING_TOKEN_LISTENER');
    const result={missingToken:'PASS',listener:'absent'};receipt('missing',result);await close();return result;
  });}
  async function start(){return guarded(async()=>{
    acquire();token=randomBytes(32).toString('hex');spawnEditor({RUNEHAVEN_MCP_SESSION_TOKEN:token},'editor.log');const log=join(evidence,'editor.log');
    await waitFor(()=>listeners().some(l=>l.pid===editor.pid));assertOwned();
    await waitFor(()=>existsSync(log)&&readFileSync(log,'utf8').includes('Total Editor Startup Time'));assertOwned();
    const noHello=await probe({type:'automation_request',requestId:'unauth',action:'control_editor',payload:{action:'play'}});active();
    const missing=await probe({type:'bridge_hello'});active();const wrong=await probe({type:'bridge_hello',capabilityToken:'incorrect'});active();
    if(noHello.error!=='HANDSHAKE_REQUIRED'||missing.error!=='INVALID_CAPABILITY_TOKEN'||wrong.error!=='INVALID_CAPABILITY_TOKEN')throw Error('AUTH_REJECTION_FAILED');
    const cwd=join(evidence,'server-cwd');mkdirSync(cwd);assertOwned();
    transport=new StdioClientTransport({command:process.execPath,args:[paths.server],cwd,stderr:'pipe',env:childEnvironment({
      MCP_AUTOMATION_BRIDGE_ENABLED:'true',MCP_AUTOMATION_WS_PORT:String(config.port),MCP_AUTOMATION_WS_PORTS:String(config.port),MCP_AUTOMATION_SERVER_LEGACY:'false',
      MCP_AUTOMATION_WS_HOST:'127.0.0.1',MCP_AUTOMATION_HOST:'127.0.0.1',MCP_AUTOMATION_CLIENT_HOST:'127.0.0.1',MCP_AUTOMATION_ALLOW_NON_LOOPBACK:'false',MCP_METRICS_PORT:'0',MCP_AUTOMATION_CAPABILITY_TOKEN:token})});
    transport.stderr?.on('data',()=>{});client=new Client({name:'runehaven-safe-bridge',version:'1.0.0'});await client.connect(transport);active();assertOwned();state='connected';
    const result={listener:'owned-loopback',editorPID:editor.pid,serverPID:transport.pid,noHello,missing,wrong};receipt('start',result);return result;
  });}
  async function policy(){return guarded(async()=>{
    if(state!=='connected')throw Error('NOT_CONNECTED');
    const cases=[['python','system_control',{action:'execute_python'},'ACTION_DENIED'],['reflection','inspect',{action:'inspect_cdo'},'ACTION_DENIED'],
      ['subAction','system_control',{action:'screenshot',mode:'game_viewport',subAction:'execute_python'},'ACTION_DENIED'],
      ['unknownField','control_editor',{action:'play',extra:true},'ACTION_DENIED'],['inputBeforePIE','control_editor',{action:'simulate_input',type:'key_down',key:'M'},'INPUT_DENIED']];
    const results=[];for(const [name,action,payload,expected]of cases){const response=await probe({type:'automation_request',requestId:name,action,payload},true);active();if(response.success!==false||response.error!==expected)throw Error('POLICY_REJECTION_FAILED');results.push({name,rejected:true});}
    receipt('policy',results);return results;
  });}
  async function call(action,args={}){
    if(state!=='connected')throw Error('NOT_CONNECTED');assertOwned();
    const response=await client.callTool({name:'control_editor',arguments:{action,...args}},undefined,{timeout:60000});active();return checkedTool(response);
  }
  async function key(name){return guarded(async()=>{
    if(!KEYS.includes(name))throw Error('KEY_DENIED');let down,up;
    try{down=await call('simulate_input',{type:'key_down',key:name});}finally{if(!abort.signal.aborted)up=await call('simulate_input',{type:'key_up',key:name});}
    return {key:name,down:down.success,up:up.success,routedToPIE:down.result?.routedToPIE===true};
  });}
  async function screenshot(filename){return guarded(async()=>{
    if(!/^capture-[a-z0-9-]{1,80}\.png$/.test(filename))throw Error('CAPTURE_DENIED');
    const response=await call('screenshot',{mode:'game_viewport',returnBase64:true}),images=[];
    const visit=v=>{if(!v||typeof v!=='object')return;for(const[k,x]of Object.entries(v)){if(k==='imageBase64'&&typeof x==='string')images.push(x);else if(typeof x==='object')visit(x);}};visit(response);
    if(images.length!==1)throw Error('CAPTURE_FAILED');const path=join(evidence,filename);writeFileSync(path,Buffer.from(images[0],'base64'),{flag:'wx'});return {path,bytes:statSync(path).size};
  });}
  return {evidence,missing,start,policy,key,screenshot,audit,close,cancel:close,
    play:()=>guarded(async()=>({success:(await call('play')).success})),stop:()=>guarded(async()=>({success:(await call('stop')).success}))};
}
