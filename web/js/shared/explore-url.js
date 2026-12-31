export function exploreUrl({ style, cardType } = {}) {
  const query = new URLSearchParams();
  if (style) query.set('style', style);
  if (cardType) query.set('cardType', cardType);
  return query.size ? `/explore?${query}` : '/explore';
}
