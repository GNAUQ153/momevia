// Các số trang cần hiện trên thanh phân trang quản trị: trang đầu, trang cuối và hai bên trang hiện tại.
// null là chỗ rút gọn "…"; khoảng trống chỉ một trang thì hiện luôn số trang đó.
export function pageWindow(page, total) {
  const keep = new Set([1, total, page - 1, page, page + 1]);
  if (page <= 3) for (const value of [2, 3, 4]) keep.add(value);
  if (page >= total - 2) for (const value of [total - 1, total - 2, total - 3]) keep.add(value);
  const pages = [...keep].filter(value => value >= 1 && value <= total).sort((a, b) => a - b);
  const result = [];
  let previous = 0;
  for (const value of pages) {
    if (value - previous === 2) result.push(previous + 1);
    else if (value - previous > 2) result.push(null);
    result.push(value);
    previous = value;
  }
  return result;
}
