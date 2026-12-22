import test from 'node:test';
import assert from 'node:assert/strict';
import { registrationEvidence } from '../../../src/modules/identity/accounts/consent.mjs';
import { registrationConsent } from '../../../web/js/shared/registration-consent.js';
import { IdentityService } from '../../../src/modules/identity/identity.service.mjs';


test('IdentityService works with async MySQL repositories, issues session and checks current user', async () => {
  const rows=[];
  const users={
    findByProvider:async(provider,providerId)=>rows.find(u=>u.provider===provider && u.providerId===providerId),
    insert:async user=>{rows.push(user);return user;},
    update:async(userId,patch)=>Object.assign(rows.find(u=>u.id===userId),patch),
    get:async userId=>rows.find(u=>u.id===userId),
  };
  const session={
    create:async user=>`token-${user.id}`,
    find:async token=>token.startsWith('token-')?{sub:token.slice(6)}:null,
  };
  const service=new IdentityService({users,sessions:session,config:{}});
  const user=await service.findOrCreate('google','caseSensitive-G2',{name:'Tester',email:'tester@example.test'}, {...registrationEvidence(registrationConsent(true, true), 'vi'), source:'google-registration'});
  const repeat=await service.findOrCreate('google','caseSensitive-G2',{name:'Updated'});
  assert.equal(user.id,repeat.id);
  assert.equal(rows.length,1);
  const res={headers:{},setHeader(name,value){this.headers[name]=value;}};
  await service.issueSession(res,user);
  const token=res.headers['set-cookie'][0].match(/^session=([^;]+)/)[1];
  assert.equal((await service.findCurrent({headers:{authorization:`Bearer ${token}`}})).id,user.id);
});

