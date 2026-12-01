// Loại thiệp khác với dịp sử dụng; không suy đoán từ tên hoặc danh mục.
export const CARD_TYPES = Object.freeze(['invitation', 'greeting', 'unspecified']);

// Kho mẫu đã gỡ: loại thiệp lấy từ chế độ của Card Studio (thiệp chúc / thiệp mời).
export function cardStudioType(document) {
  const mode = document?.cardStudio?.mode;
  return mode === 'invitation' || mode === 'greeting' ? mode : 'unspecified';
}

export function normalizeCardTypeFilter(value) {
  return CARD_TYPES.includes(value) ? value : 'all';
}
