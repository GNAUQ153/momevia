// Thống kê một đợt sale từ các đơn gói tạo trong khung giờ của đợt.
// Phần mã giảm giá đã trừ thống kê ở trang Mã giảm giá, không gộp vào tiền giảm của đợt sale.
// Chỉ tính đơn tiền thật (bỏ đơn thử và gói cấp thủ công); tiền đã giảm tính theo giá thường lúc tạo đợt.
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Ngày theo giờ Việt Nam (YYYY-MM-DD) của một mốc ISO. */
export function vietnamDay(iso) {
  return dayFormat.format(new Date(iso));
}

export function saleStatus(sale, nowIso) {
  if (nowIso < sale.startsAt) return 'scheduled';
  return nowIso < sale.endsAt ? 'active' : 'ended';
}

function summarize(orders, listPrice) {
  const real = orders.filter(order => order.provider !== 'grant' && !order.isTest);
  // Hoàn tiền không đổi trạng thái đơn: đơn vẫn là 'paid', số đã hoàn nằm ở hồ sơ hoàn tiền.
  const paid = real.filter(order => order.status === 'paid');
  const refundedVnd = paid.reduce((sum, order) => sum + (order.refundVnd ?? 0), 0);
  const grossVnd = paid.reduce((sum, order) => sum + order.amountVnd, 0);
  const discountVnd = listPrice ? paid.reduce((sum, order) => sum + Math.max(0,
    (order.base ? listPrice.base : 0) + order.blocks * listPrice.addon - order.amountVnd - (order.discountVnd ?? 0)), 0) : 0;
  return {
    orders: real.length,
    paid: paid.length,
    buyers: new Set(paid.map(order => order.ownerId)).size,
    recipients: paid.reduce((sum, order) => sum + order.recipients, 0),
    grossVnd,
    refundedVnd,
    revenueVnd: grossVnd - refundedVnd,
    discountVnd,
    conversion: real.length ? Math.round((paid.length / real.length) * 1000) / 10 : null,
    averageVnd: paid.length ? Math.round(grossVnd / paid.length) : 0,
  };
}

/**
 * Số liệu một đợt: tổng trong đợt, theo từng ngày (giờ Việt Nam) và cùng độ dài ngay trước đợt để so sánh.
 * `orders` gồm đơn tạo từ đầu khung so sánh tới cuối đợt (hoặc tới hiện tại nếu đợt chưa kết thúc).
 */
export function saleStats(sale, orders, nowIso) {
  const status = saleStatus(sale, nowIso);
  const end = status === 'ended' ? sale.endsAt : nowIso;
  const length = Math.max(0, Date.parse(end) - Date.parse(sale.startsAt));
  const before = new Date(Date.parse(sale.startsAt) - length).toISOString();
  const inside = orders.filter(order => order.createdAt >= sale.startsAt && order.createdAt < end);
  const earlier = orders.filter(order => order.createdAt >= before && order.createdAt < sale.startsAt);
  const days = new Map();
  for (const order of inside) {
    const day = vietnamDay(order.createdAt);
    days.set(day, [...(days.get(day) ?? []), order]);
  }
  const listPrice = { base: sale.listBasePriceVnd, addon: sale.listAddonPriceVnd };
  return {
    status,
    window: { from: sale.startsAt, to: end, compareFrom: before },
    total: summarize(inside, listPrice),
    previous: length ? summarize(earlier, null) : null,
    daily: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, ...summarize(list, listPrice) })),
  };
}
