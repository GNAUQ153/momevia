import test from 'node:test';
import assert from 'node:assert/strict';
import { cardPlanOrdersCsv, csvCell } from '../../../src/modules/card-plans/export-csv.mjs';

test('CSV quote mọi ô và vô hiệu hóa công thức Excel ở trường không tin cậy', () => {
  for (const payload of [
    '=HYPERLINK("https://evil.invalid")',
    '   =1+1',
    '+1+1',
    '-2+3',
    '@SUM(1,2)',
    '\t=1+1',
  ]) {
    const value = csvCell(payload);
    assert(value.startsWith('"\''), payload);
    assert(value.endsWith('"'), payload);
  }
  assert.equal(csvCell('value,"test"'), '"value,""test"""');
  assert.equal(csvCell("\n=1+2"), "\"\' =1+2\"");
});

test('CSV đơn Gói thiệp có BOM, đủ cột và chặn công thức ở mã tham chiếu', () => {
  const csv = cardPlanOrdersCsv([{ code: 'MV1', status: 'paid', provider: 'payos', base: true, blocks: 1, recipients: 30,
    amountVnd: 14000, isTest: false, designId: 'd', ownerId: 'o', createdAt: '2026-12-10T00:00:00.000Z', paidAt: null, voucherCode: 'TET2027', discountVnd: 14000,
    reference: '=HYPERLINK("x")', refundCase: { decision: 'refunded', amountVnd: 14000, seats: 30, reference: 'R1' } }]);
  const [head, row] = csv.slice(1).split('\r\n');
  assert(csv.startsWith('﻿'));
  assert.equal(head.split(',').length, 19);
  assert.match(row, /^"MV1","paid","payos","1","1","30","14000","0","d","o"/);
  assert.match(row, /"'=HYPERLINK\(""x""\)","refunded","14000","30","R1","TET2027","14000"$/);
});
