import fs from 'node:fs';
import { canonicalUiText as canonicalText, vi } from '../../web/js/shared/locale.js';
import { localizeShell } from '../../web/js/shared/markup-i18n.js';

const index = new URL('../../web/index.html', import.meta.url);
const copy = key => {
  if (!Object.hasOwn(vi, key)) throw new Error(`Unknown shell translation: ${key}`);
  return canonicalText(key);
};

export function buildLocalizedHtml() {
  const source = fs.readFileSync(index, 'utf8');
  const html = localizeShell(source, copy);
  if (source !== html) fs.writeFileSync(index, html);
}
