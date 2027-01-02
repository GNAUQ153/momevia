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

// One unscaled top-edge repeat and the top-right corner from each supplied 600 × 840 SVG.
export const MEANDER_BORDERS = Object.freeze({
  'meander-interlock': {
    pitch: 46.545, innerRail: 32.5, port: 10,
    edge: [
      [[0, 10], [18.336, 10], [18.336, 16.75], [2.821, 16.75], [2.821, 23.5], [40.904, 23.5], [40.904, 16.75], [25.388, 16.75], [25.388, 10], [46.545, 10]],
    ],
    corner: [
      [[0, 10], [22, 10], [22, 32]],
      [[4, 17], [15, 17], [15, 28]],
    ],
  },
  'meander-double-spiral': {
    pitch: 51.2, innerRail: 37.9, port: null,
    edge: [
      [[13.128, 15.4], [7.877, 15.4], [7.877, 22.15], [18.379, 22.15], [18.379, 10], [2.626, 10], [2.626, 28.9], [27.569, 28.9], [27.569, 10], [49.887, 10], [49.887, 28.9], [34.133, 28.9], [34.133, 16.75], [44.636, 16.75], [44.636, 22.15], [39.385, 22.15]],
    ],
    corner: [
      [[3, 11], [22, 11], [22, 29], [3, 29], [3, 17], [16, 17], [16, 23], [9, 23]],
    ],
  },
  'meander-wave': {
    pitch: 42.667, innerRail: 37.9, port: 28.9,
    edge: [
      [[0, 28.9], [11.011, 28.9], [11.011, 10], [37.161, 10], [37.161, 23.5], [22.022, 23.5]],
      [[16.516, 28.9], [16.516, 15.4], [31.656, 15.4], [31.656, 19.45], [22.022, 19.45]],
      [[16.516, 28.9], [42.667, 28.9]],
    ],
    corner: [
      [[0, 28.9], [3.1, 28.9], [3.1, 32]],
      [[4, 10], [22, 10], [22, 28]],
      [[4, 16], [16, 16], [16, 28]],
    ],
  },
});

export const PRINTED_BORDERS = Object.freeze({
  'christmas-plaid': 'christmas-tartan',
  'leopard-print': 'leopard',
  'circus-print': 'circus-diamonds',
  ...Object.fromEntries(Object.keys(ANIMAL_SKINS).map(token => [token + '-print', token])),
});
