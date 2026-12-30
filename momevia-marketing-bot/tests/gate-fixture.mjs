import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {randomBytes} from 'node:crypto';
import {fixture} from '../scripts/simulation.mjs';
import worker from '../src/worker.mjs';
import {marketingAdminPath} from '../src/admin-grants.mjs';
import {privateDocument,marketingApi,marketingPage} from '../../src/shared/access/private-document.mjs';
import {parseCookies} from '../../src/shared/security.mjs';
import {createMarketingGate} from '../../private-console/http.mjs';

const key=()=>randomBytes(32).toString('base64url');
export function portal(t,{topic=null,mailer=true,connected=true}={}) {
  const a=fixture(),{env,sql}=a;
  const restore=globalThis.fetch;
  t.after(()=>{globalThis.fetch=restore;a.close()});
  delete env.DELIVERY;
  Object.assign(env,{MARKETING_ADMIN_KEY:key(),BOT_TOKEN:env.BOT_ID+':'+key(),
    CONFIRMED_BOT:env.BOT_ID,CONFIRMED_CHATS:'-10,-20'});
  const sent=[];
  globalThis.fetch=async(url,options)=>{
    assert.equal(new URL(url).hostname,'api.telegram.org');
    const msg=JSON.parse(options.body);
    sent.push(msg);
    return Response.json({ok:true,result:{message_id:sent.length}});
  };
  const baseUrl='https://site.example',url='https://worker.example'+marketingAdminPath;
  const account={id:'staff',role:'admin',email:'qa@example.org',emailVerifiedAt:env.CLOCK(),provider:'email'};
  const grant={actor:account.id,id:'one',label:'Nhóm thử',member:'1',chat:'-10',topic,
    permissions:['open','status','content','schedule','profile','sources','ai']};
  const authorize=(rows=[grant])=>{env.MARKETING_ADMIN_GRANTS=JSON.stringify(rows)};
  authorize();
  const identity={sessions:{find:async jti=>jti?{sub:account.id,jti,role:account.role}:null},
    service:{users:{get:async()=>account}}};
  let code,ref='';
  const gate=createMarketingGate({url,key:env.MARKETING_ADMIN_KEY,config:{baseUrl},now:env.CLOCK,
    sendMail:mailer?async mail=>{code=mail.text.match(/\b\d{8}\b/)[0]}:undefined,
    request:async(target,init)=>{
      assert.equal(target,url);
      if(!connected)throw Error('offline');
      return worker.fetch(new Request(target,init),env,{waitUntil:()=>{}});
    }});
  async function request(input,path=marketingApi+'/action',session='first'){
    const req=Object.assign(Readable.from(input?[Buffer.from(JSON.stringify(input))]:[]),{
      method:input?'POST':'GET',url:path,headers:{'content-type':'application/json',origin:baseUrl,cookie:'session='+session+'; '+ref}});
    const result={};
    const res={setHeader(k,v){if(k==='set-cookie')ref=v.split(';')[0]},
      writeHead(status){result.status=status},end(value){if(value&&path.startsWith(marketingApi))result.data=JSON.parse(String(value))}};
    await privateDocument(req,res,{baseUrl},gate,identity,u=>u.role==='admin',parseCookies);
    return result;
  }
  const status=()=>request(null,marketingApi+'/status');
  const page=()=>request(null,marketingPage);
  async function unlock(session='first'){
    assert.equal((await request({action:'request-code'},undefined,session)).status,200);
    assert.ok(code);
    assert.equal((await request({action:'verify-code',code},undefined,session)).status,200);
  }
  const action=(section,name,more={},session)=>request({action:name,group:grant.id,section,...more},undefined,session);
  const get=async(section,name='read',more={},session)=>{
    const r=await action(section,name,more,session);
    assert.equal(r.status,200,section+' '+name);
    return r.data;
  };
  async function prepare(section,values){
    const page=await get(section);
    const changes=Object.entries(values).map(([key,value])=>{
      const f=page.fields.find(f=>f.key===key);
      return {key,value,base:f.rev,draftRev:f.draftRev};
    });
    return {operation:crypto.randomUUID(),context:page.context,changes};
  }
  async function allow(){
    const input=await prepare('connections',{telegramMode:'authorized'});
    const preview=await get('connections','preview',input);
    return get('connections','apply',{...input,context:preview.context,operation:crypto.randomUUID()});
  }
  return {...a,sql,sent,account,authorize,grant,action,get,request,status,page,unlock,allow,prepare,
    code:()=>code,advance:ms=>a.setNow(env.CLOCK()+ms)};
}
