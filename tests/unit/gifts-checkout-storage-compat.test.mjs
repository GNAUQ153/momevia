import test from 'node:test';
import assert from 'node:assert/strict';
import { CheckoutService } from '../../src/modules/checkout/checkout.service.mjs';

const user={sub:'user-test-1'};

// Mua mẫu đã gỡ: dịch vụ chỉ còn đọc lịch sử đơn cũ và quyền mẫu đã cấp.
test('JSON Checkout vẫn đọc đơn mẫu cũ và quyền đã cấp, không còn hàm mua mẫu', async () => {
  const orders=[{id:'o-1',userId:user.sub,templateId:'paid',status:'demo_paid',paymentProvider:'local_demo_only'},
    {id:'o-2',userId:'other',templateId:'paid',status:'demo_paid',paymentProvider:'local_demo_only'}];
  const service=new CheckoutService({repository:{all:()=>orders},config:{},env:{NODE_ENV:'test'},catalog:{}});
  assert.equal(service.purchase,undefined);
  assert.deepEqual((await service.orders(user)).map(order=>order.id),['o-1']);
  assert.equal(await service.hasLicense(user.sub,'paid'),true);
  assert.equal(await service.hasLicense(user.sub,'free'),false);
});
