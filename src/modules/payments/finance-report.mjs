// Báo cáo chỉ đọc: doanh thu đã xác nhận, KHÔNG phải số dư có thể rút.
// Không đưa thông tin người mua, khóa giao dịch hay dữ liệu nhà cung cấp ra API.
// Role Creator đã gỡ: không còn tách phần nền tảng/Creator, toàn bộ tiền đơn thuộc Momevia.

const blank = () => ({ orders: 0, grossVnd: 0 });

function toSafeVnd(value) {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Invalid finance total');
  return result;
}

function summarize(rows) {
  const result = { live: blank(), sandbox: blank() };
  for (const row of rows) {
    const slot = Number(row.is_test) ? result.sandbox : result.live;
    slot.orders = toSafeVnd(row.order_count);
    slot.grossVnd = toSafeVnd(row.gross_vnd);
  }
  return result;
}

export class FinanceReport {
  constructor(client) { this.client = client; }

  async adminOverview() {
    const [totals] = await this.client.execute(`SELECT o.is_test, COUNT(*) AS order_count,
      COALESCE(SUM(o.gross_vnd),0) AS gross_vnd
      FROM orders o JOIN payment_receipts r ON r.order_id=o.id
      WHERE o.status='paid' AND o.payment_provider IN ('momo','payos')
      GROUP BY o.is_test`);
    return { currency: 'VND', scope: 'verified_paid_sales', canPayout: false, summary: summarize(totals) };
  }
}
