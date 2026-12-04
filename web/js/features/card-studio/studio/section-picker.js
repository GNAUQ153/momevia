import { html } from '../render/paint.js';
import { icon } from './icons.js';

const sectionIcons = { card: 'content', 'card-item': 'card', 'card-fonts': 'card', 'card-paper': 'card', 'card-stickers': 'card', 'envelope-stickers': 'envelope',
  'item-order': 'grip', cover: 'envelope', music: 'music' };

export const itemSections = Object.freeze({ card: 'card-item', record: 'sound', photo: 'photos', video: 'video', sticker: 'stickers', gift: 'gift' });

export function sectionPicker({ label, options, current, onSelect }) {
  const group = html('div', 'cs-subnav');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const select = html('select', 'cs-select cs-subnav__select');
  select.setAttribute('aria-label', label);
  for (const [id, name] of options) {
    const option = html('option', '', name);
    option.value = id;
    select.append(option);
    const button = html('button', 'cs-subnav__button', icon(sectionIcons[id] ?? id, 18), html('span', '', name));
    button.type = 'button';
    button.dataset.subTab = id;
    button.setAttribute('aria-pressed', String(current === id));
    button.addEventListener('click', () => onSelect(id));
    group.append(button);
  }
  select.value = current;
  select.addEventListener('change', () => onSelect(select.value));
  group.append(select);
  return group;
}
