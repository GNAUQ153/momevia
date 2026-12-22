// Run via npm run test:relay:local. Uses a disposable app copy and loopback only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { syncWebDemo } from '../../../scripts/dev/web-demo-sync.mjs';
import { runBackendLoad } from '../../../scripts/quality/performance/backend-load.mjs';
import { acceptRelayIp, clientIp } from '../../../src/shared/access/proxy.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'momevia-relay-'));
let npm, ended;
try {
  syncWebDemo(repo,temp);
  fs.symlinkSync(path.join(repo,'node_modules'),path.join(temp,'node_modules'),'junction');
  const listener = net.createServer();
  listener.listen(0,'127.0.0.1');
  await once(listener,'listening');
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const key='ab'.repeat(32);
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>
    /^(PATH|SYSTEMROOT|WINDIR|TEMP|TMP|USERPROFILE|HOME|APPDATA|LOCALAPPDATA|COMSPEC|PATHEXT)$/i.test(k)));
  // Report only the child created by this fixture, including when npm runs through cmd.exe.
  fs.writeFileSync(path.join(temp,'track.cjs'),"if (process.argv[1]?.endsWith('dev.mjs')) require('fs').writeFileSync('service.pid',String(process.pid));");
  Object.assign(env,{ NODE_ENV:'test', NODE_OPTIONS:'--require ./track.cjs',
    HOST:'127.0.0.1',PORT:String(port),PUBLIC_BASE_URL:origin, MOMEVIA_RELAY_IP_KEY:key,
    MOMEVIA_DATA_DIR:path.join(temp,'data'), PAYMENT_ENABLED:'false', PAYMENT_LIVE_ENABLED:'false' });
  npm=spawn(process.execPath,[process.env.npm_execpath,'start'],{cwd:temp,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
  ended=once(npm,'exit');
  npm.stdout.resume(); npm.stderr.pipe(process.stderr);
  let ready=false;
  for(let i=0;i<100 && npm.exitCode===null;i++){
    try {const r=await fetch(origin+'/api/gifts/health',{signal:AbortSignal.timeout(300)}); ready=(await r.json()).ok===true;} catch { /* booting */ }
    if(ready)break;
    await delay(150);
  }
  assert.ok(ready,'npm start must serve the isolated modular monolith');
  const fixture='tests/fixtures/relay-proof.php', stamp=String(Math.floor(Date.now()/1000));
  const php=process.env.RELAY_QA_PHP_DOCKER==='1'
    ? spawnSync('docker',['run','--rm','--network','none','--mount','type=bind,source='+path.join(repo,'deploy/hostinger')+',target=/app/deploy/hostinger,readonly',
      '--mount','type=bind,source='+path.join(repo,'tests/fixtures')+',target=/app/tests/fixtures,readonly',
      'php:8.3-cli-alpine','php','-n','/app/'+fixture,stamp],{encoding:'utf8'})
    : spawnSync('php',['-n',fixture,stamp],{cwd:repo,encoding:'utf8'});
  assert.equal(php.status,0,php.stderr || 'PHP CLI required; or use RELAY_QA_PHP_DOCKER=1');
  const proofs=JSON.parse(php.stdout);
  for(const [label,ip] of Object.entries({a:'192.0.2.10',b:'2001:db8::1',edge:'192.0.2.88'})){
    const req={method:'POST',url:'/api/auth/login',headers:{'x-momevia-relay':proofs[label]},socket:{remoteAddress:'127.0.0.1'}};
    acceptRelayIp(req,key,Number(stamp)*1000);assert.equal(clientIp(req),ip);
  }
  // Read the policy from ordinary HTTP responses; distinct synthetic emails avoid the email quota.
  let attempt=0;
  const firstAttempt=Date.now();
  async function login(proof,expected,alternateOrigin=origin) {
    const response=await fetch(origin+'/api/auth/login',{method:'POST',redirect:'error',
      headers:{origin:alternateOrigin,'content-type':'application/json','x-momevia-relay':proof},
      body:JSON.stringify({email:'local'+(++attempt)+'@example.test',password:'QA-only-invalid'})});
    assert.equal(response.status,expected);
    if(expected===429){
      const seconds=Number(response.headers.get('retry-after'));
      assert(Number.isInteger(seconds)&&seconds<=900&&seconds>=900-Math.floor((Date.now()-firstAttempt)/1000));
    }
    await response.arrayBuffer();
  }
  await login(proofs.a,403,'https://foreign.invalid');
  for(let i=0;i<20;i++)await login(proofs.a,401);
  await login(proofs.a,429);
  await login(proofs.b,401);
  const report=await runBackendLoad({port,requests:20,concurrency:2,timeoutMs:5000});
  assert.equal(report.ok,true,JSON.stringify(report.scenarios));
  console.log(JSON.stringify({entry:'npm start',phpProofs:3,sharedIpStatus:429,otherIpStatus:401,
    loopback:report.scenarios.map(({name,requests,status,latencyMs})=>({name,requests,status,p95:latencyMs.p95}))}));
} finally {
  const pidFile=path.join(temp,'service.pid');
  if(fs.existsSync(pidFile) && npm?.exitCode===null){
    const pid=Number(fs.readFileSync(pidFile,'utf8'));
    if(Number.isSafeInteger(pid)&&pid>0)try{process.kill(pid);}catch(e){if(e.code!=='ESRCH')throw e;}
  }
  if(npm && !fs.existsSync(pidFile) && npm.exitCode===null)npm.kill();
  if(ended)await ended;
  const link=path.join(temp,'node_modules');
  if(fs.lstatSync(link,{throwIfNoEntry:false})?.isSymbolicLink())fs.unlinkSync(link);
  if(path.dirname(temp)===os.tmpdir()&&path.basename(temp).startsWith('momevia-relay-'))fs.rmSync(temp,{recursive:true,force:true});
}
