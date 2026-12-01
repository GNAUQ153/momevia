import manifest from './stationery-artwork.json' with { type: 'json' };

const assets = new Map(manifest.assets.map(asset => [asset.id, Object.freeze(asset)]));
export const stationeryArtwork = id => assets.get(id);
export const stationeryArtworkUrl = id => assets.has(id)
  ? '/assets/envelope-studio/original-seven/' + assets.get(id).file
  : null;
export const isStationeryMask = id => assets.has(id) && id.endsWith('-mask');
