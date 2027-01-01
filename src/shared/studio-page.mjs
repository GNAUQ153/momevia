import { localizedError } from './http.mjs';

const STUDIO_PAGE_SIZE = 10;

function folded(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi-VN').trim();
}

export function studioQuery(url) {
  const page = url.searchParams.get('page') ?? '1';
  const query = (url.searchParams.get('q') ?? '').trim();
  if (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)))
    throw localizedError(400, 'errors.studio.invalidPage');
  if (query.length > 100) throw localizedError(400, 'errors.studio.invalidQuery');
  return { page: Number(page), terms: folded(query).split(/\s+/).filter(Boolean) };
}

// Trạng thái đơn người mua lọc được; 'refunded' là đơn đã hoàn đủ số tiền, 'review' gồm cả đơn 'cancelled'.
export const STUDIO_ORDER_STATUSES = Object.freeze(['pending', 'paid', 'review', 'closed_unpaid', 'refunded']);
export const STUDIO_ORDER_SORTS = Object.freeze(['newest', 'oldest']);

export function studioOrderQuery(url) {
  const status = url.searchParams.get('status') ?? '';
  const sort = url.searchParams.get('sort') ?? 'newest';
  if ((status && !STUDIO_ORDER_STATUSES.includes(status)) || !STUDIO_ORDER_SORTS.includes(sort))
    throw localizedError(400, 'errors.validation');
  return { ...studioQuery(url), status, sort };
}

/** Trạng thái người mua thấy: hoàn đủ tiền thì là 'refunded'; 'cancelled' hiện như 'review'. */
export function buyerOrderStatus({ status, amountVnd, refundVnd = 0 }) {
  if (Number(refundVnd) > 0 && Number(refundVnd) === Number(amountVnd)) return 'refunded';
  return status === 'cancelled' ? 'review' : status;
}

export function pageInfo(total, requestedPage, pageSize = STUDIO_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { page: Math.min(requestedPage, totalPages), pageSize, total, totalPages };
}

// Các mục khớp mọi từ khóa (không phân biệt dấu, hoa thường) ở ít nhất một giá trị tìm kiếm.
export function studioMatches(items, terms, searchable) {
  return terms.length ? items.filter(item => {
    const values = searchable(item);
    return (Array.isArray(values) ? values : [values]).some(value => {
      const normalized = folded(value);
      return terms.every(term => normalized.includes(term));
    });
  }) : items;
}

export function pageStudioItems(items, { page, terms, pageSize }, searchable) {
  const matches = studioMatches(items, terms, searchable);
  const pagination = pageInfo(matches.length, page, pageSize);
  const offset = (pagination.page - 1) * pagination.pageSize;
  return { items: matches.slice(offset, offset + pagination.pageSize), pagination };
}

export function studioSearchSql(terms, expression) {
  const name = `REPLACE(REPLACE(CONVERT(${expression} USING utf8mb4), 'Đ', 'D'), 'đ', 'd') COLLATE utf8mb4_unicode_ci`;
  // Từ khóa được bind và coi % cùng _ là ký tự thường.
  return {
    clause: terms.map(() => ` AND ${name} LIKE ? ESCAPE '!'`).join(''),
    values: terms.map(term => '%' + term.replace(/[!%_]/g, '!$&') + '%'),
  };
}

export function sqlStudioPage(client, { page, pageSize = STUDIO_PAGE_SIZE, select, aggregate = 'COUNT(*) AS total', scope, values, order }) {
  // Đọc tổng số và nội dung trang trong cùng transaction.
  return client.withTransaction(async tx => {
    const [[summary]] = await tx.execute(`SELECT ${aggregate} ${scope}`, values);
    const pagination = pageInfo(Number(summary.total), page, pageSize);
    const offset = (pagination.page - 1) * pagination.pageSize;
    const [items] = pagination.total
      ? await tx.execute(`SELECT ${select} ${scope} ORDER BY ${order} LIMIT ? OFFSET ?`, [...values, pagination.pageSize, offset])
      : [[]];
    return { items, pagination, summary };
  });
}
