import { CORRESPONDENCE_IMAGE_IDS } from './correspondence-media.js';
import { NATURAL_ARTWORK_LABEL } from './event-media.js';

export function attachArtwork(document, assetId) {
  if (!document.assets.some(ref => ref.assetId === assetId)) document.assets.push({ assetId, kind: 'image' });
}

export function correspondencePhoto(art, at, key, subject, box, { radius = 7, focalPoint = { x: .5, y: .5 } } = {}) {
  const assetId = CORRESPONDENCE_IMAGE_IDS[subject];
  attachArtwork(art.doc, assetId);
  return art.add(at, 'image', key, box, { assetId, fit: 'cover', focalPoint, radius }, {
    accessibility: { decorative: true, label: NATURAL_ARTWORK_LABEL },
  });
}

export function paperSheet({ shape }, at, key, box, color, trim) {
  const layer = shape(at, key, box, color, 'rectangle', { radius: 7, strokeColor: trim, strokeWidth: 1 });
  layer.effects = { surface: { id: 'S01' } };
  return layer;
}

export function stationArt(art, at, p) {
  const { shape, vector } = art;
  paperSheet(art, at, 'cover-art-ticket', [37, 239, 316, 373], '#FFF3D8', '#C09B64');
  correspondencePhoto(art, at, 'cover-art-station', 'station', [49, 251, 292, 234], { radius: 4, focalPoint: { x: .54, y: .55 } });
  for (const [side, x] of [['left', 27], ['right', 343]]) {
    shape(at, 'cover-art-notch-' + side, [x, 484, 20, 20], p.cover, 'ellipse');
  }
  vector(at, 'cover-art-perforation', [54, 494, 282, 5], p.accent,
    [{ d: 'M0 50H100', fill: 'none', stroke: 'color', strokeWidth: 2, dash: '3 5' }]);
  vector(at, 'cover-art-barcode', [133, 582, 124, 10], '#655036',
    [{ d: 'M0 0H4V100H0ZM8 0H15V100H8ZM19 0H22V100H19ZM27 0H38V100H27ZM42 0H46V100H42ZM51 0H54V100H51ZM60 0H69V100H60ZM73 0H76V100H73ZM81 0H86V100H81ZM91 0H100V100H91Z', fill: 'color' }]);
}

export function postcardArt(art, at, p, { prefix = 'cover-art', cool = false } = {}) {
  const { shape, vector } = art;
  const mark = suffix => prefix + '-' + suffix;
  paperSheet(art, at, mark('back'), [49, 252, 293, 344, -7], p.support, '#7C9C8F');
  paperSheet(art, at, mark('front'), [37, 268, 316, 327, 4], '#FFFAEE', '#D7B8A0');
  const picture = [51, 285, 288, 249, 4];
  correspondencePhoto(art, at, mark('coast'), 'postcard', picture, { radius: 3, focalPoint: { x: .51, y: .48 } });
  if (cool) {
    shape(at, mark('cool-haze'), picture, '#426580', 'rectangle', { radius: 3 }).opacity = .33;
  }
  vector(at, mark('print-mark'), [259, 547, 62, 25, 4], p.accent,
    [{ d: 'M0 25Q20 5 40 25T80 25 M10 50Q30 30 50 50T90 50 M20 75Q40 55 60 75T100 75', fill: 'none', stroke: 'color', strokeWidth: 3 }]);
}
