import { animated, framed, rule, shape, souvenir, sticker, text } from './template-elements.js';

// The couple's faces are in the upper quarter of the original portrait.
function portrait(frame, x, y, width, height, rotation = 0) {
  const element = framed('weddingPortrait', frame, x, y, width, height, rotation);
  element.props.focusY = 0;
  return element;
}

function wedding({ id, mode, themes = [], ink, accent, paper, envelope, liner, material, pattern, border, stamp,
  effect, ambient, items, detailBlocks, art, headingY = 94, font = 'italic', size = 49, align = 'center' }) {
  const line = (y, height, props) => text(54, y, 492, height, { text: '', font: 'serif', color: ink, align, ...props });
  return {
    id, mode, themes: ['wedding', ...themes], messageKey: 'cardStudio.template.' + id + '.message',
    envelope: { shape: mode === 'invitation' ? 'pointed' : 'classic', material, texture: 'grain',
      color: envelope, pattern: 'none', patternColor: accent, stickers: [sticker(412, 235, 145, stamp, -8)] },
    liner: { color: liner, pattern, patternColor: accent }, seal: { kind: 'wax', color: accent, mark: 'heart', text: '' },
    openEffect: { kind: effect, intensity: 2, sound: true }, backgroundEffect: { kinds: [ambient], intensity: 1 },
    background: { kind: 'paper', color: liner, accent: envelope }, items, detailBlocks,
    card: { paper, material, texture: 'grain', pattern: 'none', patternColor: liner, border, borderColor: accent,
      elements: copy => [
        ...art,
        line(headingY - 41, 33, { text: copy('kicker'), font: 'sans', size: 16, weight: 600, letterSpacing: 2.2 }),
        line(headingY, 88, { text: copy('headline'), font, size, lineHeight: 1.12 }),
        line(498, 60, { binding: 'recipientName', font: 'italic', size: 33 }),
        line(571, 151, { binding: 'message', size: 23, lineHeight: 1.42 }),
        line(744, 52, { binding: 'senderName', font: 'italic', size: 29 }),
      ] },
  };
}

export const weddingTemplates = [
  wedding({ id: 'wedding-vermilion', mode: 'invitation', ink: '#782535', accent: '#ae474a', paper: '#fff1db',
    envelope: '#9c3040', liner: '#efd0ac', material: 'linen', border: 'double', pattern: 'trellis', font: 'display',
    stamp: 'crimson-rose-seal', effect: 'wedding-rings', ambient: 'gold-dust', items: { sticker: souvenir('wax-heart') },
    detailBlocks: ['invitation', 'family', 'eventInfo', 'location', 'rsvp', 'thanks'],
    art: [portrait('arch', 178, 178, 244, 276),
      sticker(55, 294, 165, 'tied-red-roses', -15), animated(389, 183, 118, 'cutout-09-scarlet-rose', 18),
      rule(206, 471, 188, '#ae474a')] }),
  wedding({ id: 'wedding-garden', mode: 'invitation', ink: '#2c5143', accent: '#789370', paper: '#fbfaec',
    envelope: '#9fb894', liner: '#e1ead0', material: 'cotton', border: 'deckle', pattern: 'floral',
    headingY: 398, stamp: 'cutout-sheet-77-babys-breath-bouquet', effect: 'butterfly-flock', ambient: 'fireflies',
    items: { sticker: souvenir('cutout-22-sage-butterfly') }, detailBlocks: ['invitation', 'calendar', 'location', 'rsvp'],
    art: [portrait('arch', 167, 42, 266, 283),
      sticker(71, 163, 155, 'cutout-sheet-77-babys-breath-bouquet', -28),
      sticker(383, 178, 134, 'fern', 23), animated(386, 64, 96, 'cutout-22-sage-butterfly', 13)] }),
  wedding({ id: 'wedding-postdate', mode: 'invitation', themes: ['vintage'], ink: '#384a60', accent: '#54728d', paper: '#fbf6e6',
    envelope: '#a7b9c3', liner: '#dfdfcf', material: 'kraft', border: 'fine', pattern: 'stripe', align: 'left',
    stamp: 'cutout-sheet-73-rose-postage-stamp', effect: 'silk-ribbons', ambient: 'hearts',
    items: { sticker: souvenir('heart-envelope') }, detailBlocks: ['saveDate', 'calendar', 'thanks'],
    art: [framed('weddingLetter', 'stamp', 71, 197, 294, 230, -6), portrait('stamp', 365, 185, 130, 157, 8),
      sticker(350, 300, 134, 'postmark', 12), animated(252, 346, 104, 'cutout-sheet-73-paper-heart-wax-seal', -6),
      rule(60, 467, 475, '#54728d')] }),
  wedding({ id: 'wedding-evening', mode: 'invitation', ink: '#fff3dc', accent: '#c09565', paper: '#252a42',
    envelope: '#3c4159', liner: '#bcb0a6', material: 'pearl', border: 'double', pattern: 'stars',
    font: 'display', size: 42, stamp: 'cutout-sheet-76-clinking-champagne-glasses', effect: 'star-fountains', ambient: 'stars',
    items: { record: { kind: 'record', trackId: 'music-serenade', color: '#76617b' } },
    detailBlocks: ['invitation', 'eventInfo', 'schedule', 'location', 'rsvp'],
    art: [portrait('circle', 155, 179, 261, 261), sticker(363, 279, 165, 'cutout-sheet-76-clinking-champagne-glasses', 9),
      animated(90, 202, 78, 'gold-four-point-star', -8), sticker(414, 184, 54, 'gold-four-point-star', 12), rule(218, 471, 164, '#c09565')] }),
  wedding({ id: 'wedding-swans', mode: 'greeting', ink: '#554358', accent: '#a87c9b', paper: '#faf2f5',
    envelope: '#c9aebe', liner: '#eee0e7', material: 'pearl', border: 'scallop', pattern: 'dots',
    headingY: 389, stamp: 'gilt-heart-frame', effect: 'wedding-rings', ambient: 'sparkles',
    items: { sticker: souvenir('heart-locket') },
    art: [portrait('circle', 191, 40, 218, 218),
      sticker(199, 143, 192, 'swan-pair'), animated(388, 103, 77, 'cutout-sheet-73-pearl-pin', 22)] }),
  wedding({ id: 'wedding-tea', mode: 'greeting', themes: ['vintage'], ink: '#623d37', accent: '#9c6650', paper: '#fbefdc',
    envelope: '#c89477', liner: '#ead7be', material: 'cotton', border: 'fine', pattern: 'gingham',
    size: 43, align: 'left', stamp: 'porcelain-tea-set', effect: 'petals-spiral', ambient: 'petals',
    items: { sticker: souvenir('pouring-teapot') },
    art: [shape(69, 197, 218, 239, { shape: 'rect', fill: '#d6b898', stroke: '#d6b898', strokeWidth: 1 }, -5),
      portrait('polaroid', 82, 188, 208, 238, -4), sticker(276, 250, 233, 'porcelain-tea-set', 3),
      animated(386, 183, 94, 'cutout-sheet-73-pressed-burgundy-rose', 16), rule(59, 469, 473, '#9c6650')] }),
];
