import { attr, text } from '../../core/i18n.js';
import { inputMarkup } from '../../ui/controls.js';
import { icon } from '../../ui/icons.js';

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

// Thanh phân trang của bảng quản trị (Tài nguyên Studio, Danh mục Card Studio): trang đầu/cuối, trước/sau,
// các số trang quanh trang hiện tại và ô nhảy tới trang. pageAttribute/jumpAttribute là thuộc tính data- để trang gắn sự kiện.
export function tablePager({ page, totalPages }, { pageAttribute, jumpAttribute }) {
  if (totalPages <= 1) return '';
  const chevron = icon('chevron-down', 16);
  const step = (target, key, cls, disabled, glyph) => `<button type="button" class="btn btn--outline admin-pager__step ${cls}"
    ${pageAttribute}="${target}"${disabled ? ' disabled' : ''}>${glyph}<span>${text(key)}</span></button>`;
  const numbers = pageWindow(page, totalPages).map(value => value === null
    ? '<li class="admin-pager__gap" aria-hidden="true">…</li>'
    : `<li><button type="button" class="admin-pager__page" ${pageAttribute}="${value}"${value === page ? ' aria-current="page"' : ''}
        ${attr('aria-label', 'admin.gifts.pageNumber', { page: value })}>${value}</button></li>`).join('');
  return `<nav class="admin-pager admin-resource-pager" ${attr('aria-label', 'admin.planOrders.pages')}>
    ${step(1, 'admin.studioResources.list.first', 'is-first', page <= 1, chevron + chevron)}
    ${step(page - 1, 'admin.featured.previous', 'is-previous', page <= 1, chevron)}
    <ol>${numbers}</ol>
    ${step(page + 1, 'admin.featured.next', 'is-next', page >= totalPages, chevron)}
    ${step(totalPages, 'admin.studioResources.list.last', 'is-last', page >= totalPages, chevron + chevron)}
    <form class="admin-pager__jump" ${jumpAttribute}>
      <label><span>${text('admin.studioResources.list.jump')}</span>
        ${inputMarkup({ type: 'number', name: 'page', min: 1, max: totalPages, step: 1, inputmode: 'numeric', required: true })}</label>
      <button class="btn btn--outline" type="submit">${text('admin.studioResources.list.jumpGo')}</button>
    </form>
  </nav>`;
}
