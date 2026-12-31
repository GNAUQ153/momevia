import { canonicalUiText, displayCopy, escapeHtml } from './locale.js';

export const textBindingMarker = 'momevia-i18n:';
const encode = (key, params) => encodeURIComponent(JSON.stringify([key, params]));

export function markupBindings(translate) {
  return {
    // Leave text in its original DOM position, including inside buttons and options.
    text: (key, params) => `<!--${textBindingMarker}${encode(key, params)}-->${escapeHtml(displayCopy(translate(key, params)))}<!--/momevia-i18n-->`,
    attr: (name, key, params) => `${name}="${escapeHtml(translate(key, params))}" data-i18n-${name}="${encode(key, params)}"`,
  };
}

export const canonicalMarkup = { ...markupBindings(canonicalUiText), translate: canonicalUiText };

export function localizeShell(source, translate) {
  const copy = key => escapeHtml(translate(key));
  return source.replace(/(<[a-z][^>]*?\bdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/)/gi,
    (_, opening, key, closing) => `${opening}${copy(key)}${closing}`)
    .replace(/<[a-z][^>]*\bdata-i18n-[a-z-]+="[^"]+"[^>]*>/gi, tag => {
      for (const [, name, key] of tag.matchAll(/\bdata-i18n-([a-z-]+)="([^"]+)"/g))
        tag = tag.replace(new RegExp(`(\\s${name}=")[^"]*(")`), (_, opening, closing) => `${opening}${copy(key)}${closing}`);
      return tag;
    });
}
