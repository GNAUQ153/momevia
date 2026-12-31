import { attr, t, text } from '../core/i18n.js';
import { createHomeMarkup } from '../shared/marketing/home-markup.js';

export function createHomeViews({ buttonLink }) {
  return createHomeMarkup({ buttonLink, text, attr, translate: t });
}
