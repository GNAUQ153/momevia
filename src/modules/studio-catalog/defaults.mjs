import { serverText } from '../../shared/locale.mjs';
import { CARD_CHOICES, CARD_PICKS, CARD_TEMPLATES, STICKERS, STICKER_THEMES } from '../../../web/js/shared/card-studio/index.js';
import { letteringFonts } from '../../../web/js/shared/card-studio/media/fonts.js';
import { audioLibraryDefaults } from '../designs/music-library.service.mjs';
import { CATALOG_PLACEMENTS } from './validation.mjs';
import { studioOccasionSets } from './occasion-sets.mjs';

const locales = ['vi', 'en'];
const copy = key => Object.fromEntries(locales.map(locale => [locale, serverText(locale, key)]));
const named = value => ({ vi: value, en: value });
const occasionIds = new Set(['wedding', 'birthday', 'graduation', 'meetup', 'christmas', 'gratitude']);
const topics = [...new Set([...STICKER_THEMES, ...CARD_TEMPLATES.flatMap(template => template.themes)])];
const born = '1970-01-01T00:00:00.000Z';
const seed = (kind, id, order, data) => {
  const draft = { description: named(''), topics: [], definition: null, cover: null, rights: null, ...data, order };
  return { kind, id, revision: 1, publishedRevision: 1, visible: true, updatedAt: born, draft, published: draft };
};

function visualResources() {
  const enums = [
    ['background', 'background', 'background'], ['pattern', 'pattern', 'pattern'],
    ['frame', 'frame', 'frame'], ['effect', 'openEffect', 'effect'],
  ];
  // Nền và hoa văn lấy từ CARD_PICKS: các loại da đã gỡ không còn trong danh mục.
  return enums.flatMap(([resourceType, key, label]) => (CARD_PICKS[key] ?? CARD_CHOICES[key]).map((token, order) =>
    seed('resource', resourceType + '-' + token, order, {
      name: copy('cardStudio.option.' + label + '.' + token), resourceType,
      definition: { type: 'builtin', token },
    })));
}

export function studioCatalogDefaults() {
  return [
    ...CARD_TEMPLATES.map((set, order) => seed('set', set.id, order, {
      name: copy('cardStudio.template.' + set.id + '.name'), description: copy('cardStudio.template.' + set.id + '.note'),
      mode: set.mode, topics: set.themes, definition: { type: 'builtin', templateId: set.id },
    })),
    ...studioOccasionSets().map(({ id, ...set }, order) => seed('set', id, CARD_TEMPLATES.length + order, set)),
    ...STICKERS.map((sticker, order) => seed('sticker', sticker.id, order, {
      name: copy('cardStudio.sticker.' + sticker.id), topics: sticker.themes, placements: sticker.placements ?? CATALOG_PLACEMENTS,
      definition: { type: 'builtin', stickerId: sticker.id, animated: Boolean(sticker.motion), thumbnail: sticker.src ?? null },
    })),
    ...topics.map((id, order) => seed('topic', id, order, {
      name: copy('cardStudio.theme.' + id),
      definition: { type: 'builtin', occasion: occasionIds.has(id) },
    })),
    ...visualResources(),
    ...letteringFonts.map(([id, name], order) => seed('resource', 'font-' + id, order, {
      name: named(name), resourceType: 'font', definition: { type: 'builtin', token: id },
    })),
    ...audioLibraryDefaults().map((audio, order) => seed('resource', audio.key.replaceAll(':', '-'), order, {
      name: audio.title, resourceType: audio.kind, rights: { author: audio.artist, license: audio.license, sourceUrl: audio.sourceUrl },
      definition: { type: 'builtin', token: audio.id, src: audio.src, version: audio.version },
    })),
  ];
}

export function seedVersion(item) {
  return { revision: 1, action: 'seed', actorId: null, at: item.updatedAt, content: item.published };
}
