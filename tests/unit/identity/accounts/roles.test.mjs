import test from 'node:test';
import assert from 'node:assert/strict';
import { RoleService } from '../../../../src/modules/identity/accounts/roles.service.mjs';

function fixture(now) {
  const users = [{id:'a',role:'admin',name:'Admin'}, {id:'s',role:'sender',name:'Sender'}, {id:'c',role:'sender',name:'Sender 2'}];
  const repository = {get:id=>users.find(user=>user.id===id),all:()=>users,
    update:(id,patch)=>Object.assign(users.find(user=>user.id===id),patch)};
  return {service:new RoleService(repository, now),users};
}

test('Sender không tự đổi role hoặc đổi role người khác', () => {
  const {service,users}=fixture();
  const before=structuredClone(users);
  for(const actor of ['s','c','missing']) {
    for(const target of ['s','c','a']) for(const role of ['sender','admin']) {
      assert.throws(()=>service.change(actor,target,role),{status:403});
    }
    assert.throws(()=>service.list(actor),{status:403});
  }
  assert.deepEqual(users,before);
});

test('Admin đổi một role hợp lệ, không thay thuộc tính tài khoản khác', () => {
  const {service,users}=fixture();
  assert.equal(service.change('a','s','admin').role,'admin');
  assert.equal(users[1].name,'Sender');
  assert.equal(service.change('a','s','sender').role,'sender');
  assert.throws(()=>service.change('a','s','owner'),{status:400});
  // Role Creator đã gỡ.
  assert.throws(()=>service.change('a','c','creator'),{status:400});
  assert.throws(()=>service.change('a',null,'sender'),{status:400});
  assert.throws(()=>service.change('a','missing','sender'),{status:404});
  assert.equal(service.list('a').length,3);
});

test('Admin bị hạ quyền không thể dùng role cũ để đổi quyền tiếp', () => {
  const {service}=fixture();
  service.change('a','s','admin');
  service.change('a','a','sender');
  assert.throws(()=>service.change('a','s','admin'),{status:403});
});

test('Admin cuối được bảo vệ trên cả hai role đích và lịch sử chỉ thêm khi đổi thật', () => {
  let now = Date.UTC(2026, 0, 1);
  const {service}=fixture(() => now);
  assert.throws(()=>service.change('a','a','sender'),{status:409});
  service.change('a','a','admin');
  assert.deepEqual(service.history('a'), []);
  service.change('a','s','admin');
  service.change('a','s','admin');
  service.change('s','a','sender');
  assert.throws(()=>service.history('a'),{status:403});
  assert.throws(()=>service.change('s','s','sender'),{status:409});
  assert.equal(service.history('s').length,2);
  assert.deepEqual(Object.keys(service.history('s')[0]).sort(),['actorId','at','fromRole','toRole','userId']);
  now += 90 * 86400000 - 1;
  assert.equal(service.history('s').length, 2);
  now++;
  assert.deepEqual(service.history('s'),[]);
  now += 86400000;
  assert.deepEqual(service.history('s'),[]);
});
