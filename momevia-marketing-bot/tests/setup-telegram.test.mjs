import assert from 'node:assert/strict';
import {test} from 'node:test';
import {botDetails,inspectWebhook,suggestedGroups,discoverGroup} from '../scripts/setup-telegram.mjs';
import {Socket} from 'node:net';

globalThis.fetch=Socket.prototype.connect=()=>assert.fail('offline');
const me={is_bot:true,username:'fixture_bot',id:1234};
const url='https://worker.example.org/hook';
const profile={...botDetails(me),TRUSTED_ADMINS:'21,22',BOT_WEBHOOK_URL:url};
const token='1234:'+'x'.repeat(32);
async function scenario(hooks,bot=me,approve=true){
  const lines=[],calls=[];
  const state=await inspectWebhook(profile,{
    log:v=>lines.push(v),credentials:()=>({BOT_TOKEN:token,BOT_SECRET:'z'.repeat(32)}),
    unchanged:()=>true,ask:async label=>{lines.push(label);return approve?'y':'n'},
    request:async (endpoint,init)=>{
      const method=endpoint.split('/').at(-1);
      calls.push({method,endpoint,init});
      let result=method==='getMe'?bot:method==='setWebhook'?true:hooks.shift();
      if(result===undefined)throw Error(token);
      return Response.json({ok:true,result});
    }
  });
  for(const {method,endpoint,init} of calls){
    assert.equal(endpoint,'https://api.telegram.org/bot'+token+'/'+method);
    assert.equal(init.redirect,'error');
    assert.ok(['getMe','getWebhookInfo','setWebhook'].includes(method));
    if(method==='setWebhook')assert.equal(JSON.parse(init.body).drop_pending_updates,false);
  }
  assert.ok(!lines.join(' ').includes(token));
  return {state,methods:calls.map(c=>c.method)};
}

test('S10 · sai bot, kiểu ID, is_bot hoặc thiếu tên không đi tiếp',async()=>{
  for(const bad of [{id:42},{id:'1234'},{id:[1234]},{is_bot:false},{username:null},{username:'other'}]){
    assert.deepEqual(await scenario([],{...me,...bad}),{state:'unknown',methods:['getMe']});
  }
  assert.deepEqual((await scenario([],me,false)).methods,[]);
});

test('S11–12 · webhook đúng, khác, chưa rõ và đổi giữa chừng không bị ghi đè',async()=>{
  for(const [response,state] of [[{url},'match'],[{url:url+'2'},'conflict'],[undefined,'unknown'],[{url:''},'unknown']]){
    const result=await scenario([response,{url}]);
    assert.equal(result.state,state);
    assert.ok(!result.methods.includes('setWebhook'));
  }
  const added=await scenario([{url:''},{url:''},{url}]);
  assert.equal(added.state,'registered');
  assert.deepEqual(added.methods,['getMe','getWebhookInfo','getWebhookInfo','setWebhook','getWebhookInfo']);
});

test('S11–13 · chỉ đọc một lần khi trống webhook và được phép, không offset, không tin người đầu tiên',async()=>{
  const message={text:'/start@fixture_bot',chat:{type:'group',id:-9876567},from:{id:21,is_bot:false}};
  const changes=[{from:{id:92,is_bot:false}},{sender_chat:{}},{text:'/start@other'}, {text:'private'},{}, {message_thread_id:52}];
  for(const hook of [null,url,'']){
    const calls=[],logs=[];
    const choice=await discoverGroup(profile,async(label,parse)=>parse('2'),{
      request:async(endpoint,init)=>{
        const method=endpoint.split('/').at(-1);
        calls.push([method,JSON.parse(init.body)]);
        const result=method==='getMe'?me:method==='getWebhookInfo'?{url:hook}:
          changes.map((change,index)=>({update_id:index,message:{...message,...change}}));
        return Response.json({ok:true,result});
      },
      credentials:()=>({BOT_TOKEN:token}),ask:async()=> 'y',log:line=>logs.push(line)
    });
    assert.deepEqual(calls,[['getMe',{}],['getWebhookInfo',{}],...hook===''?[['getUpdates',{timeout:0}]]:[]]);
    assert.deepEqual(choice,hook===''?{chat:String(message.chat.id),member:'21',topic:52}:null);
    assert.doesNotMatch(logs.join(' '),/private|9876567|other/);
  }
});

test('S12–13 · không nhận gợi ý từ người lạ, bot khác, tài khoản bị hạ quyền hay sự kiện chưa xác minh',()=>{
  const event={bot:'1234',webhook:url,role:'admin',action:'/start',verified:true,member:'21',chat:'-10'};
  const changes=[{}, {member:'22',topic:15}, {verified:false}, {role:'member'}, {bot:'555'}, {member:'9'}, {webhook:url+'2'}];
  assert.deepEqual(suggestedGroups(profile,changes.map(v=>({...event,...v}))),
    [{member:'21',chat:'-10',topic:0},{member:'22',chat:'-10',topic:15}]);
});
