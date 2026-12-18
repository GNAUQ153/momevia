// Xuất CSV đơn Gói thiệp cho Admin đối chiếu sổ sách. Không suy diễn thành quyền hoàn tiền hoặc rút tiền.
// Mọi ô được bao nháy kép và chặn công thức Excel.
/** @param {unknown} value */
function safeText(value, maxLength = 160) {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .slice(0, maxLength);
}

// Chặn CSV/Formula Injection kể cả khi chuỗi chứa dấu cách trước =, +, -, @.
// Bao toàn bộ trường bằng dấu nháy kép để giữ nguyên dấu phẩy và xuống dòng.
/** @param {unknown} value */
export function csvCell(value) {
  const raw = safeText(value, 200);
  const guarded = /^[\s\uFEFF]*[=+\-@]/u.test(raw) || /^[\t\r\n]/u.test(raw) ? `'${raw}` : raw;
  return `"${guarded.replaceAll('"', '""')}"`;
}

/**
 * @typedef {{decision?:string, amountVnd?:number, seats?:number, reference?:string}} Refund
 * @typedef {{code:string, status:string, provider:string, base:boolean, blocks:number, recipients:number,
 *   amountVnd:number, isTest:boolean, designId:string, ownerId:string, createdAt:string, paidAt?:string|null,
 *   voucherCode?:string|null, discountVnd?:number, reference?:string|null, refundCase?:Refund|null}} CardPlanOrder
 * @param {ReadonlyArray<CardPlanOrder>} orders
 */
export function cardPlanOrdersCsv(orders) {
  const header = [
    'code',
    'status',
    'provider',
    'base',
    'blocks',
    'recipients',
    'amount_vnd',
    'test',
    'design_id',
    'owner_id',
    'created_at',
    'paid_at',
    'reference',
    'refund_status',
    'refund_vnd',
    'revoked_seats',
    'refund_reference',
    'voucher_code',
    'voucher_discount_vnd',
  ];
  const lines = [header.map(csvCell).join(',')];
  for (const order of orders) {
    const refund = order.refundCase;
    const row = [
      order.code,
      order.status,
      order.provider,
      order.base ? 1 : 0,
      order.blocks,
      order.recipients,
      order.amountVnd,
      order.isTest ? 1 : 0,
      order.designId,
      order.ownerId,
      order.createdAt,
      order.paidAt ?? '',
      order.reference ?? '',
      refund?.decision ?? '',
      refund?.amountVnd ?? 0,
      refund?.seats ?? 0,
      refund?.reference ?? '',
      order.voucherCode ?? '',
      order.discountVnd ?? 0,
    ];
    lines.push(row.map(csvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}
