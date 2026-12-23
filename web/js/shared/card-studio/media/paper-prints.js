// Illustrated prints repeat. Photographic textures cover the whole sheet without seams.
export const ANIMAL_SKINS = Object.freeze({
  'leopard-gold': 7, crocodile: 8, snakeskin: 7,
  'leopard-fur': null, 'crocodile-cognac': null, 'python-pearl': null, 'leather-grain': null,
});
// Các loại da đã gỡ khỏi Studio (Họa tiết, Nền, Viền và danh mục Admin).
// Vẫn giữ trong ANIMAL_SKINS để thiệp đã gửi, bản nháp và mẫu cũ còn hợp lệ và hiển thị đúng.
export const RETIRED_SKINS = Object.freeze(['crocodile', 'snakeskin', 'crocodile-cognac', 'python-pearl']);
const retiredPrints = new Set(RETIRED_SKINS.flatMap(token => [token, token + '-print']));
export const isRetiredPrint = token => retiredPrints.has(token);
export const DEFAULT_SKIN_OPACITY = 17;
export const skinAsset = token => '/assets/card-studio/patterns/' + token + '.webp';

export const PRINTED_BORDERS = Object.freeze({
  'christmas-plaid': 'christmas-tartan',
  'leopard-print': 'leopard',
  'circus-print': 'circus-diamonds',
  ...Object.fromEntries(Object.keys(ANIMAL_SKINS).map(token => [token + '-print', token])),
});
