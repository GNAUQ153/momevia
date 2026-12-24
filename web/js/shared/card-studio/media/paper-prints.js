// Illustrated prints repeat. Photographic textures cover the whole sheet without seams.
export const ANIMAL_SKINS = Object.freeze({
  'leopard-gold': 7, snakeskin: 7,
  'leopard-fur': null, 'crocodile-cognac': null, 'python-pearl': null, 'leather-grain': null,
});
// Các loại da đã gỡ khỏi Studio (Họa tiết, Nền, Viền và danh mục Admin).
// Vẫn giữ trong ANIMAL_SKINS để thiệp đã gửi, bản nháp và mẫu cũ còn hợp lệ và hiển thị đúng.
// Da cá sấu (crocodile) không thiệp nào dùng nên đã gỡ hẳn khỏi code và ảnh.
export const RETIRED_SKINS = Object.freeze(['snakeskin', 'crocodile-cognac', 'python-pearl']);
const retiredPrints = new Set(RETIRED_SKINS.flatMap(token => [token, token + '-print']));
export const isRetiredPrint = token => retiredPrints.has(token);

// Da cá sấu đã gỡ hẳn (23/12/2026). Bản nháp khách còn trong trình duyệt (sống tối đa 24 giờ) có thể vẫn dùng nó:
// đổi về mặc định để mở lại được thay vì báo lỗi. Có thể bỏ hàm này từ 25/12/2026.
const removedPrints = { pattern: ['crocodile', 'none'], patternOverride: ['crocodile', null], border: ['crocodile-print', 'none'],
  borderOverride: ['crocodile-print', null], kind: ['crocodile', 'solid'] };
export function forgetRemovedPrints(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, entry] of Object.entries(value)) {
    const rule = removedPrints[key];
    if (rule && entry === rule[0]) {
      if (rule[1] === null) delete value[key];
      else value[key] = rule[1];
    } else forgetRemovedPrints(entry);
  }
}
export const DEFAULT_SKIN_OPACITY = 17;
export const skinAsset = token => '/assets/card-studio/patterns/' + token + '.webp';

export const PRINTED_BORDERS = Object.freeze({
  'christmas-plaid': 'christmas-tartan',
  'leopard-print': 'leopard',
  'circus-print': 'circus-diamonds',
  ...Object.fromEntries(Object.keys(ANIMAL_SKINS).map(token => [token + '-print', token])),
});
