// Giữ giới hạn UTF-16 và bỏ cả ký tự nếu ranh giới nằm giữa cặp surrogate.
export function clipText(value, max) {
  const text = value.toWellFormed();
  if (text.length <= max) return text;
  const last = text.charCodeAt(max - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max);
}
