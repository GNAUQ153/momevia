export const giftRecipientFilters = ['', 'manual', 'self', 'list'];
export const giftEditFilters = ['', 'remaining', 'exhausted'];
// Bảng thiệp ở trang quản trị: số dòng mỗi trang và các cột được sắp xếp (server kiểm cùng danh sách này).
export const giftPageSizes = [20, 50, 100];
export const giftSorts = ['created', 'expires', 'replies'];
export const giftSortDirections = ['desc', 'asc'];

// A copied recipient link may include private invitation or recipient tokens.
export function giftSearchText(value) {
  const query = value.trim();
  const link = /^(?:https?:\/\/[^/]+)?\/g\/([A-Za-z0-9_-]{18,48})\/?(?:[?#].*)?$/i.exec(query);
  return link?.[1] ?? query;
}
