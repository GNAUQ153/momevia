import { createHmac } from 'node:crypto';
import { attestStagingDatabase } from '../../../src/server/staging-check.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateStage, verifyStage, runStage } from '../../../scripts/quality/performance/staging-load.mjs';

const c = { front:'https://staging.example.test', backend:'https://app-staging.up.railway.app',
  environmentId:'87654321-0000-4000-8000-123456789abc', marker:'12345678-0000-4000-8000-123456789abc',
  databaseUuid:'99999999-0000-4000-8000-123456789abc', database:'qa_staging', verifiedDatabaseIsolation:true, verifiedPhpOrigin:true, slug:'demo_public_qa_123456',
  asset:'/assets/app/main.js' };
test('Preflight rejects production, wrong origins, missing DB review, excessive load or unverified accounts', () => {
  validateStage(c,'read',1);
  for (const changes of [{front:'https://momevia.io.vn'}, {backend:'https://momevia-production.up.railway.app'},
    {backend:c.front}, {front:'https://staging.example.test/other'}, {environmentId:'ea0041cb-3aea-436a-b2ab-a801eb6409a3'},
    {verifiedDatabaseIsolation:false}, {verifiedPhpOrigin:false}, {asset:'/assets/../login.js'}]) {
    assert.throws(()=>validateStage({...c,...changes},'read',1));
  }
  assert.throws(()=>validateStage(c,'read',20));
  assert.throws(()=>validateStage(c,'login',2));
});
test('Verify the same MySQL gift and staging identity both directly and through the frontend relay',async()=>{
  const paths=[];
  function reply(origin,path,body,requestHeaders={}) {
    paths.push([origin,path]);
    const headers=new Headers({'x-momevia-staging-id':c.environmentId});
    if(path.includes('well-known'))return {status:200,body:c.marker};
    if(path.endsWith('health')){
      headers.set('x-momevia-staging-upstream',c.backend);
      headers.set('x-momevia-staging-db',createHmac('sha256',c.databaseUuid)
        .update([requestHeaders['x-momevia-staging-check'],c.environmentId,c.database].join('\n')).digest('hex'));
      return {status:200,headers,body:JSON.stringify({profile:{mode:'mysql',supported:true}})};
    }
    return {status:200,body:JSON.stringify({gift:{slug:c.slug,documentSnapshot:{bindings:{message:{value:c.marker}}}}})};
  }
  await verifyStage(c,reply);
  assert.equal(paths.length,5);
  await assert.rejects(verifyStage({...c,database:'other_staging'},reply));
  for(const [target,route] of [...paths]) {
    await assert.rejects(verifyStage(c,(origin,path,...args)=>origin===target && path===route ?
      {status:302,body:'',headers:new Headers()} : reply(origin,path,...args)));
  }
});
test('DB proof reads the connected server and stays disabled in production, JSON and ordinary health checks',async()=>{
  const nonce=c.marker, headers=new Headers();
  const req={method:'GET',headers:{'x-momevia-staging-check':nonce}};
  const res={setHeader:(k,v)=>headers.set(k,v)};
  const env={RAILWAY_ENVIRONMENT_NAME:'staging',RAILWAY_ENVIRONMENT_ID:c.environmentId,
    DESIGNS_STORAGE:'mysql',GIFTS_STORAGE:'mysql',IDENTITY_STORAGE:'mysql'};
  let queries=0;
  const mysql={async execute(){queries++;return [[{db:c.database,uuid:c.databaseUuid}]];}};
  await attestStagingDatabase(req,res,mysql,{...env,RAILWAY_ENVIRONMENT_NAME:'production'});
  await attestStagingDatabase(req,res,mysql,{...env,GIFTS_STORAGE:'json'});
  await attestStagingDatabase({...req,headers:{}},res,mysql,env);
  assert.equal(queries,0);
  await attestStagingDatabase(req,res,mysql,env);
  assert.equal(queries,1);
  assert.equal(headers.get('x-momevia-staging-db'),createHmac('sha256',c.databaseUuid)
    .update([nonce,c.environmentId,c.database].join('\n')).digest('hex'));
});
test('All journeys count completed requests, classify policy vs edge failures and stop before another level',async()=>{
  const config={...c,accounts:[{email:'perf@example.test',password:'fixture'}]};
  const sample={slug:c.slug,documentSnapshot:{bindings:{message:{value:c.marker}}}};
  let fail='';
  async function transport(origin,path,body,h){
    const headers=new Headers();
    let payload='',status=200;
    if(path.includes('well-known'))payload=c.marker;
    else if(path.endsWith('health')){
      headers.set('x-momevia-staging-upstream',c.backend);
      headers.set('x-momevia-staging-id',c.environmentId);
      headers.set('x-momevia-staging-db',createHmac('sha256',c.databaseUuid)
        .update([h['x-momevia-staging-check'],c.environmentId,c.database].join('\n')).digest('hex'));
      payload=JSON.stringify({profile:{mode:'mysql',supported:true}});
    } else if(path.endsWith('/login')){
      if(fail==='timeout')throw new DOMException('QA','TimeoutError');
      if(fail){status=fail==='server'?503:429;payload=JSON.stringify({messageKey:fail});}
      else {headers.set('set-cookie','session=qa');payload=JSON.stringify({user:{email:body.email}});}
    } else if(path === '/api/gifts/gifts/'+c.slug+'/status?view=reader-v1'){
      if (fail !== 'missing-etag') headers.set('etag', '"qa-reader"');
      if (h?.['if-none-match'] === '"qa-reader"' && fail !== 'ignored-etag') status = 304;
      else payload = JSON.stringify({gift:sample});
    } else if(path.endsWith('/replies')){status=201;payload='{"reply":{"id":"qa"}}';}
    else if(path.startsWith('/api/'))payload=JSON.stringify({gift:sample});
    else if(path===c.asset){headers.set('content-type','text/javascript');payload='void 0;';}
    else {headers.set('content-type','text/html');payload='<html></html>';}
    return {headers,status,body:payload};
  }
  const options={transport,pause:async()=>{}};
  for(const journey of ['static','read','reply','login']){
    const result=await runStage(config,journey,1,options);
    assert.equal(result.httpPassed,true);assert.equal(result.journeysCompleted,5);
    assert.equal(result.requests,{login:5, static:10, reply:10, read:15}[journey]);
    if (journey === 'read') {
      assert.deepEqual(result.reader.open.status, {200:5});
      assert.deepEqual(result.reader.revalidate.status, {304:5});
      assert.equal(result.reader.revalidate.bodyBytes, 0);
    }
    assert.equal(result.recoveryProbePassed,true);
  }
  for (const kind of ['missing-etag', 'ignored-etag']) {
    fail = kind;
    const result = await runStage(config, 'read', 1, options);
    assert.equal(result.httpPassed, false);
    assert.equal(result.journeysCompleted, 0);
  }
  for(const [kind,field] of [['errors.auth.attempts','policy429'],['edge','unclassified429'],['server','serverErrors'],['timeout','timeouts']]){
    fail=kind;
    const result=await runStage(config,'login',1,options);
    assert.equal(result[field],1);assert.equal(result.httpPassed,false);assert.equal(result.requests,1);
  }
});
