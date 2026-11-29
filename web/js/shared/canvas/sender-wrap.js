// Cấu hình gói thiệp chỉ chứa các lựa chọn cố định, dùng chung khi lưu và mở thiệp.
export const wrapChoices = Object.freeze({
  envelope: Object.freeze(['letter', 'folio', 'pocket']),
  seal: Object.freeze(['wax', 'ribbon', 'none']),
  paper: Object.freeze(['cotton', 'sage', 'blush']),
  backdrop: Object.freeze(['lilac', 'garden', 'night']),
});

export const defaultWrap = Object.freeze({ envelope: 'letter', seal: 'wax', paper: 'cotton', backdrop: 'lilac' });

export function isSenderWrap(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === Object.keys(wrapChoices).length &&
    Object.entries(wrapChoices).every(([group, items]) => Object.hasOwn(value, group) && items.includes(value[group]));
}
