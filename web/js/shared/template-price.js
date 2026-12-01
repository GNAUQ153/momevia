export const minimumPaidPrice = 1000;
export const maximumTemplatePrice = 500000;

export function isPaidTemplatePrice(price) {
  return Number.isSafeInteger(price) && price >= minimumPaidPrice && price <= maximumTemplatePrice;
}

export function isTemplatePrice(price) {
  return price === 0 || isPaidTemplatePrice(price);
}

// HTML form fields arrive as decimal strings. Empty input never means free.
export function parseTemplatePrice(value) {
  const price = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return isTemplatePrice(price) ? price : null;
}
