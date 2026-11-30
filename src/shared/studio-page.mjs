import { localizedError } from './http.mjs';

export const STUDIO_PAGE_SIZE = 10;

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

function pageInfo(total, requestedPage) {
  const totalPages = Math.max(1, Math.ceil(total / STUDIO_PAGE_SIZE));
  return { page: Math.min(requestedPage, totalPages), pageSize: STUDIO_PAGE_SIZE, total, totalPages };
}

export function pageStudioItems(items, { page, terms }, searchable) {
  const matches = terms.length ? items.filter(item => {
    const value = folded(searchable(item));
    return terms.every(term => value.includes(term));
  }) : items;
  const pagination = pageInfo(matches.length, page);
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

export function sqlStudioPage(client, { page, select, aggregate = 'COUNT(*) AS total', scope, values, order }) {
  // Đọc tổng số và nội dung trang trong cùng transaction.
  return client.withTransaction(async tx => {
    const [[summary]] = await tx.execute(`SELECT ${aggregate} ${scope}`, values);
    const pagination = pageInfo(Number(summary.total), page);
    const offset = (pagination.page - 1) * pagination.pageSize;
    const [items] = pagination.total
      ? await tx.execute(`SELECT ${select} ${scope} ORDER BY ${order} LIMIT ? OFFSET ?`, [...values, pagination.pageSize, offset])
      : [[]];
    return { items, pagination, summary };
  });
}
