export const giftRecipientFilters = ['', 'manual', 'self', 'list'];
export const giftEditFilters = ['', 'remaining', 'exhausted'];

// A copied recipient link may include private invitation or recipient tokens.
export function giftSearchText(value) {
  const query = value.trim();
  const link = /^(?:https?:\/\/[^/]+)?\/g\/([A-Za-z0-9_-]{18,48})\/?(?:[?#].*)?$/i.exec(query);
  return link?.[1] ?? query;
}
