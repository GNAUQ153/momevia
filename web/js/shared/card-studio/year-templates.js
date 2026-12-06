// All artwork is composed of editable Card Studio elements on its 600 × 840 sheet.
const sticker = (id, x, y, size, rotation = 0) => ({
  type: 'sticker', x, y, width: size, height: size, rotation, props: { sticker: id },
});
const photo = (occasionPhoto, frame, x, y, width, height, rotation = 0) => ({
  type: 'image', x, y, width, height, rotation,
  props: { occasionPhoto, frame, frameColor: '#fffaf0', assetId: null, focusX: .5, focusY: .5, zoom: 1 },
});

function letter({ id, mode = 'greeting', themes, paper, ink, accent, envelope, liner, pattern,
  effect, material, border, mark, backdrop, align = 'center', font = 'display', art, stamp }) {
  const line = (y, height, props) => ({
    type: 'text', x: 54, y, width: 492, height, rotation: 0,
    props: { text: '', font: 'serif', size: 23, color: ink, align, ...props },
  });
  return {
    id, mode, themes, messageKey: 'cardStudio.template.' + id + '.message',
    envelope: { shape: mode === 'invitation' ? 'pointed' : 'classic', color: envelope, material,
      texture: 'grain', pattern: 'none', patternColor: accent, stickers: [sticker(stamp, 424, 243, 133, 6)] },
    liner: { color: liner, pattern, patternColor: accent },
    seal: { kind: 'wax', color: accent, mark, text: '' },
    openEffect: { kind: effect, intensity: 1, sound: true },
    background: { kind: backdrop, color: liner, accent: envelope },
    card: { paper, material, texture: 'grain', pattern: 'none', patternColor: liner, border, borderColor: accent,
      elements: copy => [
        line(54, 34, { text: copy('kicker'), font: 'sans', size: 17, weight: 600, letterSpacing: 2 }),
        line(99, 90, { text: copy('headline'), font, size: 50, lineHeight: 1.12 }),
        ...art,
        line(493, 60, { binding: 'recipientName', font: 'italic', size: 34 }),
        line(565, 142, { binding: 'message', lineHeight: 1.45 }),
        line(727, 59, { binding: 'senderName', font: 'italic', size: 29, align: align === 'left' ? 'right' : align }),
      ] },
  };
}

export const yearTemplates = [
  letter({ id: 'tet-homecoming', themes: ['cutout-vietnam'], paper: '#fff0d6', ink: '#76271b', accent: '#b65a22',
    envelope: '#b83427', liner: '#f8da9d', pattern: 'trellis', material: 'cotton', border: 'double',
    mark: 'flower', backdrop: 'paper', effect: 'petals-spiral', stamp: 'cutout-sheet-82-banh-chung',
    art: [photo('tet', 'arch', 172, 194, 256, 270), sticker('cutout-sheet-82-banh-chung', 65, 311, 168, -8),
      sticker('cutout-13-butter-yellow-blossom', 363, 176, 128, 12), sticker('cutout-13-butter-yellow-blossom', 457, 261, 63)] }),
  letter({ id: 'valentine-post', themes: ['cutout-romance', 'vintage'], paper: '#fff2f0', ink: '#762a42', accent: '#aa3456',
    envelope: '#e8a9b5', liner: '#f7d5d8', pattern: 'stripe', material: 'pearl', border: 'scallop',
    mark: 'heart', backdrop: 'stripe', effect: 'hearts', font: 'italic', stamp: 'crimson-rose-seal',
    art: [photo('valentine', 'polaroid', 106, 207, 244, 249, -5), sticker('bundled-letters', 315, 249, 188, 9),
      sticker('cutout-46-fingerprint-heart', 321, 197, 83, 11)] }),
  letter({ id: 'march-bouquet', themes: ['cutout-flowers'], paper: '#fffbee', ink: '#304d40', accent: '#63816a',
    envelope: '#abc7a8', liner: '#edf2cf', pattern: 'floral', material: 'cotton', border: 'fine',
    mark: 'flower', backdrop: 'dots', effect: 'butterfly-flock', align: 'left', stamp: 'cutout-22-sage-butterfly',
    art: [photo('womensDay', 'stamp', 71, 216, 226, 223), sticker('cutout-sheet-77-kraft-tulips-horizontal', 260, 184, 281, -8),
      sticker('cutout-22-sage-butterfly', 69, 180, 66, -14)] }),
  letter({ id: 'mid-autumn-table', mode: 'invitation', themes: ['meetup'], paper: '#192f49', ink: '#fff0ca', accent: '#ca934f',
    envelope: '#284c65', liner: '#608297', pattern: 'stars', material: 'linen', border: 'double',
    mark: 'star', backdrop: 'solid', effect: 'fireflies', stamp: 'lantern',
    art: [photo('midAutumn', 'circle', 185, 191, 230, 230), sticker('lantern', 68, 201, 114, -5),
      sticker('lantern', 431, 220, 89, 7), sticker('pouring-teapot', 330, 340, 137, 5)] }),
  letter({ id: 'october-flower-cart', themes: ['cutout-vietnam', 'vintage'], paper: '#fff4dc', ink: '#6d3441', accent: '#a45b68',
    envelope: '#d59b87', liner: '#f3ddba', pattern: 'gingham', material: 'linen', border: 'deckle',
    mark: 'flower', backdrop: 'gingham', effect: 'silk-ribbons', align: 'left', stamp: 'cutout-sheet-vn-pink-vietnam-stamp',
    art: [photo('vietnameseWomensDay', 'stamp', 325, 196, 188, 213, 4), sticker('cutout-sheet-vn-flower-bicycle', 60, 186, 278, -3),
      sticker('cutout-sheet-vn-pink-vietnam-stamp', 273, 357, 111, -8)] }),
  letter({ id: 'teachers-keepsake', themes: ['vintage', 'graduation'], paper: '#f9f2de', ink: '#2d473f', accent: '#897044',
    envelope: '#567160', liner: '#dddac4', pattern: 'stripe', material: 'kraft', border: 'fine',
    mark: 'initials', backdrop: 'paper', effect: 'sparkles', align: 'left', stamp: 'pressed-fern-bookmark',
    art: [photo('teachersDay', 'polaroid', 122, 210, 250, 234, -3), sticker('cutout-sheet-74-antique-book-stack', 324, 281, 182, 3),
      sticker('brass-clip', 155, 182, 75, -14)] }),
  letter({ id: 'christmas-snowglobe', themes: ['christmas'], paper: '#eff6fa', ink: '#294862', accent: '#50769a',
    envelope: '#a4bfd1', liner: '#dce9ee', pattern: 'stars', material: 'pearl', border: 'scallop',
    mark: 'star', backdrop: 'argyle', effect: 'snow', stamp: 'christmas-berry-sprig',
    art: [photo('christmas', 'arch', 297, 205, 189, 224), sticker('christmas-snow-globe', 68, 180, 274),
      sticker('christmas-berry-sprig', 403, 368, 105, 14)] }),
  letter({ id: 'new-year-ticket', mode: 'invitation', themes: ['meetup', 'y2k'], paper: '#211f38', ink: '#faf1dd', accent: '#c5a75e',
    envelope: '#403958', liner: '#85809c', pattern: 'confetti', material: 'pearl', border: 'double',
    mark: 'star', backdrop: 'confetti', effect: 'star-fountains', font: 'grotesk', stamp: 'cutout-41-silver-star',
    art: [photo('newYear', 'rect', 100, 212, 280, 214, -3), sticker('cutout-37-mirror-disco-ball', 346, 178, 164),
      sticker('cinema-ticket', 311, 333, 177, 9), sticker('cutout-41-silver-star', 64, 358, 81, -12)] }),
];
