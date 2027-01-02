import { mix } from './colors.js';

export const PACKAGING_KINDS = Object.freeze(['box', 'drawer', 'parcel', 'scroll', 'book', 'gatefold']);
export const SCROLL_ROLL_ART = '/assets/card-studio/packaging/roll-parchment.webp';

// Physical direction of the opening and the point from which inserts emerge.
export const PACKAGING_OPENINGS = Object.freeze({
  box: { axis: 'y', direction: -1, mouth: [.50, .50], face: [.12, .17, .76, .68], well: [.17, .24, .66, .53] },
  drawer: { axis: 'x', direction: 1, travel: .39, mouth: [.60, .50], face: [.20, .06, .40, .88], well: [.234, .135, .35, .73] },
  parcel: { axis: 'x', direction: 1, travel: .91, mouth: [.50, .52], face: [.11, .13, .78, .43], well: [.16, .23, .68, .57] },
  scroll: { axis: 'y', direction: 1, travel: .615, mouth: [.50, .55], face: [.24, .19, .52, .12], well: [.07, .07, .86, .82] },
  book: { axis: 'x', direction: -1, mouth: [.68, .50], face: [.31, .05, .40, .87], well: [.52, .14, .35, .68] },
  gatefold: { axis: 'x', direction: 1, mouth: [.50, .50], face: [.50, .08, .38, .82], well: [.23, .14, .54, .70] },
});

// Base surface, shadow, detail, lining and contrasting trim. These values are
// also used by the Studio samples, so choosing a finish previews the actual wrap.
export const PACKAGING_PRESETS = Object.freeze([
  { id: 'box-rose', kind: 'box', colors: ['#a74a65', '#552237', '#eeb18a', '#f9ded4', '#fff2de'] },
  { id: 'box-jade', kind: 'box', colors: ['#306e68', '#163c39', '#d8ae6f', '#d8e5ca', '#fff2cc'] },
  { id: 'drawer-ink', kind: 'drawer', colors: ['#335275', '#182b44', '#d7b276', '#e9dcc3', '#fff0cd'] },
  { id: 'drawer-clay', kind: 'drawer', colors: ['#a0584c', '#5c302b', '#e7bb80', '#f6e1ce', '#fff4d8'] },
  { id: 'parcel-kraft', kind: 'parcel', colors: ['#c98f5c', '#7d4d31', '#853642', '#fff0ca', '#fff3db'] },
  { id: 'parcel-lilac', kind: 'parcel', colors: ['#a897c5', '#56456c', '#654189', '#f7e6d4', '#fff3ed'] },
  { id: 'scroll-sage', kind: 'scroll', colors: ['#ebd4a7', '#a4774d', '#3d6b58', '#fff1ca', '#ffe2a8'] },
  { id: 'scroll-berry', kind: 'scroll', colors: ['#f4d3c7', '#b57c71', '#812c4e', '#fff0e8', '#f7bb9b'] },
  { id: 'book-indigo', kind: 'book', colors: ['#435386', '#252a4d', '#d9bf84', '#fff0d6', '#f9df9b'] },
  { id: 'book-lichen', kind: 'book', colors: ['#50726a', '#263f3c', '#e2bd95', '#fbefd7', '#ffdab3'] },
  { id: 'gatefold-blush', kind: 'gatefold', colors: ['#ba7188', '#743747', '#9e455e', '#fce1d6', '#ffe0b5'] },
  { id: 'gatefold-dusk', kind: 'gatefold', colors: ['#77669d', '#483654', '#c59b74', '#eee2f8', '#ffe2b9'] },
]);

export const PACKAGING_IDS = Object.freeze(PACKAGING_PRESETS.map(preset => preset.id));
export const packagingPreset = id => PACKAGING_PRESETS.find(preset => preset.id === id);
// A packet can retain its previous box finish for a round trip through the picker.
export const activePackaging = envelope => envelope.delivery === 'red-packet' ? undefined : packagingPreset(envelope.packaging);

export function packagingColors(preset, design) {
  const { envelope } = design;
  if (envelope.packagingPalette !== 'card') return [envelope.packagingColor ?? preset.colors[0], ...preset.colors.slice(1)];
  const ink = design.seal.kind === 'none' ? design.card.borderColor : design.seal.color;
  const rigid = ['box', 'drawer', 'book'].includes(preset.kind);
  const [pigment, edge, trim, inner] = preset.colors;
  const base = mix(envelope.color, ink, rigid ? .54 : preset.kind === 'gatefold' ? .24 : .07);
  const paper = envelope.packagingColor ?? mix(base, pigment, rigid ? .27 : .13);
  const lining = mix(design.liner.color, inner, .16);
  const accent = rigid ? mix(trim, mix(envelope.color, lining, .52), .48) : mix(ink, trim, .24);
  return [paper, mix(paper, edge, rigid ? .51 : .44), accent, lining, mix(accent, lining, .72)];
}
