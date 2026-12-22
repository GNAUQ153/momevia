// Requires Docker. Creates and removes its own empty MySQL container and volume.
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { createHmac, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';
import { attestStagingDatabase } from '../../../src/server/staging-check.mjs';
import { createPerformanceMonitor } from '../../../src/shared/runtime/performance-monitor.mjs';

const name='momevia-pool-qa-'+randomUUID(), password=randomUUID();
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',env:{...process.env,MYSQL_ROOT_PASSWORD:password}}).trim();
let created=false, client, server, tick, sample;
const monitor=createPerformanceMonitor({intervalMs:30000,schedule:cb=>{tick=cb;return {unref(){}};},
  cancel:()=>{},emit:value=>{sample=value;}});
const entered=Promise.withResolvers(), resume=Promise.withResolvers(), finished=Promise.withResolvers();
try {
  docker('run','--pull=never','-d','--name',name,'-p','127.0.0.1::3306','-e','MYSQL_ROOT_PASSWORD',
    '-e','MYSQL_DATABASE=momevia_qa','mysql:8.4');
  created=true;
  const endpoint=docker('port',name,'3306/tcp');
  assert.match(endpoint,/^127\.0\.0\.1:\d+$/);
  client=new MySqlClient({env:{MYSQL_HOST:'127.0.0.1',MYSQL_DATABASE:'momevia_qa',MYSQL_USER:'root',
    MYSQL_PASSWORD:password,MYSQL_PORT:endpoint.split(':')[1],MYSQL_CONNECTION_LIMIT:'1'},monitor});
  let ready=false;
  for(let i=0;i<100;i++) {
    try {await client.execute('SELECT 1');ready=true;break;} catch {await delay(500);}
  }
  assert.ok(ready,'Disposable MySQL startup timed out');
  const [[identity]]=await client.execute('SELECT @@server_uuid AS uuid');
  const environmentId=randomUUID(), nonce=randomUUID(), headers=new Headers();
  await attestStagingDatabase({method:'GET',headers:{'x-momevia-staging-check':nonce}},
    {setHeader:(k,v)=>headers.set(k,v)},client,{RAILWAY_ENVIRONMENT_NAME:'staging',RAILWAY_ENVIRONMENT_ID:environmentId,
      DESIGNS_STORAGE:'mysql',GIFTS_STORAGE:'mysql',IDENTITY_STORAGE:'mysql'});
  assert.equal(headers.get('x-momevia-staging-db'),createHmac('sha256',identity.uuid)
    .update([nonce,environmentId,'momevia_qa'].join('\n')).digest('hex'));
  monitor.start(()=>client.active.size);
  const connectionId=async tx=>{const [[row]]=await tx.execute('SELECT CONNECTION_ID() AS id');return row.id;};
  const id=await client.withTransaction(connectionId);
  await assert.rejects(client.withTransaction(async tx=>{assert.equal(await connectionId(tx),id);throw Error('QA rollback');}),/QA rollback/);
  assert.equal(await client.withTransaction(connectionId),id);
  server=http.createServer(async(req,res)=>{
    monitor.observeResponse(res)('gifts');
    if(req.url==='/hold') {
      try {
        await client.withTransaction(async tx=>{
          assert.equal(await connectionId(tx),id);entered.resolve();await resume.promise;
        });
        if(!res.destroyed)res.end();
        finished.resolve();
      } catch(e){finished.reject(e);}
    } else {res.writeHead(req.url==='/error'?500:200);res.end('qa');}
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  for(const [path,status] of [['/ok',200],['/error',500]]){
    const r=await fetch(base+path,{signal:AbortSignal.timeout(3000)});assert.equal(r.status,status);await r.text();
  }
  const abort=new AbortController();
  const pending=fetch(base+'/hold',{signal:abort.signal}).catch(()=>null);
  await entered.promise;tick();assert.equal(sample.http.inFlight,1);assert.equal(sample.mysql.activeOperations,1);
  assert.equal(sample.http.groups.gifts.status['2xx'],1);assert.equal(sample.http.groups.gifts.status['5xx'],1);
  abort.abort();await pending;
  let abortCount=0;
  for(let i=0;i<40;i++){await delay(25);tick();abortCount+=sample.http.groups.gifts.aborted;if(!sample.http.inFlight)break;}
  assert.equal(abortCount,1);assert.equal(sample.http.inFlight,0);assert.equal(sample.mysql.activeOperations,1);
  resume.resolve();await finished.promise;
  assert.equal(await client.withTransaction(connectionId),id);
  tick();assert.equal(sample.http.inFlight,0);assert.equal(sample.mysql.activeOperations,0);
  console.log('PASS real MySQL: commit, rollback, connection reuse, HTTP 200/500/abort, DB remains busy until work settles, final HTTP/DB 0/0');
} finally {
  resume.resolve();server?.closeAllConnections();
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  monitor.stop();
  try {await client?.close();} finally {if(created)docker('rm','-f','-v',name);}
}
