// Khung ngày (giờ Việt Nam) dùng giao diện Tết cho header, thanh thông báo và nền các trang khách
// (Trang chủ, Khám phá, Giới thiệu, Studio). Hết khung tự quay về màu thường (hồng tím).
// Dùng chung cho trình duyệt và trang dựng sẵn (build Hostinger, gateway), nên không phụ thuộc DOM.
// Mùa Tết sau thêm một dòng mới.
const tetThemeWindows = Object.freeze([
  { from: '2026-12-01', to: '2027-02-21' },
]);

// Ngày tại Việt Nam dạng YYYY-MM-DD, không phụ thuộc múi giờ của máy.
export function vietnamDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function tetThemeOn(date = new Date()) {
  const day = vietnamDay(date);
  return tetThemeWindows.some(({ from, to }) => day >= from && day <= to);
}
