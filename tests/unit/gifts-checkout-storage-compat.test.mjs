import test from 'node:test';
import assert from 'node:assert/strict';
import { CheckoutService } from '../../src/modules/checkout/checkout.service.mjs';

const user={sub:'user-test-1'};
const template={id:'free', title:'Free card', theme:'rose', price:0};
const paid={id:'paid',title:'Paid demo',theme:'sky',price:59000};
const catalog={async getTemplate(id){ return id==='paid' ? paid : template; }};

test('JSON Checkout preserves free templates and duplicate demo purchase idempotency', async () => {
  const orders=[];
  const repo={all:()=>orders,insert(item){orders.push(item);return item;}};
  const service=new CheckoutService({repository:repo,config:{demoEnabled:true,demoTemplateCheckout:true},env:{NODE_ENV:"test"},catalog});
  assert.equal((await service.purchase(user,'free')).status,'free');
  const first=await service.purchase(user,'paid');
  const second=await service.purchase(user,'paid');
  assert.equal(first.id,second.id);
  assert.equal((await service.orders(user)).length,1);
  assert.equal(await service.hasLicense(user.sub,'paid'),true);
});
