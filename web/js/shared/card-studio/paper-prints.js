// Illustrated prints repeat. Photographic textures cover the whole sheet without seams.
export const ANIMAL_SKINS = Object.freeze({
  'leopard-gold': 7, crocodile: 8, snakeskin: 7,
  'leopard-fur': null, 'crocodile-cognac': null, 'python-pearl': null, 'leather-grain': null,
});
export const DEFAULT_SKIN_OPACITY = 17;
export const skinAsset = token => '/assets/card-studio/patterns/' + token + '.webp';

export const PRINTED_BORDERS = Object.freeze({
  'christmas-plaid': 'christmas-tartan',
  'leopard-print': 'leopard',
  'circus-print': 'circus-diamonds',
  ...Object.fromEntries(Object.keys(ANIMAL_SKINS).map(token => [token + '-print', token])),
});
