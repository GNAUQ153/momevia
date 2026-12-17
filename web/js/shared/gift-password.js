// Count Unicode characters the same way in Card Studio and on the server.
/** @param {unknown} value */
export function validGiftPassword(value) {
  if (typeof value !== 'string' || value.length > 128 || /[\r\n]/u.test(value)) return false;
  const length = [...value].length;
  return length >= 4 && length <= 64;
}
