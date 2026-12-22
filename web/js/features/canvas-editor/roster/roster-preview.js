import { message, t } from '../../../core/i18n.js';
import { pageViewCard } from '../../../shared/card-studio/model.js';
import { cardText } from '../../card-studio/card-text.js';
import { CardView, fitCard } from '../../card-studio/render/card.js';
import { photoCoversText } from '../../card-studio/render/paper/card-layout.js';
import { displayName, rosterLayout } from './roster-layout.js';
import { field, node } from '../dom.js';

export function createRosterPreview(source, assetUrl, rows, signal, anonymous) {
  const design = source?.cardStudio;
  if (!design?.items?.card?.enabled || !assetUrl) return null;
  const card = pageViewCard(design, design.items.card.pageId ?? 'main');
  const select = node('select', { class: 'app-select' });
  const frame = node('div', { class: 'gift-roster-preview__frame', inert: '' });
  const warning = node('p', { role: 'status', class: 'gift-roster__status', hidden: true }, message('delivery.overlap'));
  const details = node('details', {}, node('summary', {}, message('delivery.preview')),
    field(message('delivery.previewName'), select), frame);
  const root = node('div', { class: 'gift-roster-preview' }, details, warning);
  let selected, timer, check, marked = [];
  function sampleFor(name) {
    const bindings = { ...source.bindings, recipientName: { value: name } };
    if (anonymous.checked) bindings.senderName = { value: t('inbox.anonymousSigner') };
    return { ...source, personalization: { mode: 'manual' }, bindings };
  }
  const layout = rosterLayout(card, sampleFor, rows, signal, affected => {
    marked = affected;
    selected = affected[0];
    details.open = true;
    refresh();
    select.focus();
  });
  root.prepend(layout.host);
  const resize = new ResizeObserver(() => {
    if (frame.clientWidth && frame.firstChild) fitCard(frame.firstChild, frame.getBoundingClientRect());
  });
  resize.observe(frame);

  function draw() {
    cancelAnimationFrame(check);
    warning.hidden = true;
    frame.replaceChildren();
    if (!details.open || !selected || root.hidden) return;
    const sample = sampleFor(displayName(selected));
    const view = new CardView({ assetUrl, thumbnail: true, text: element => cardText(sample, element) });
    const face = view.render({ ...design, card });
    frame.append(face);
    fitCard(face, frame.getBoundingClientRect());
    const measure = () => {
      if (face.isConnected && details.open) warning.hidden = !photoCoversText(face);
    };
    check = requestAnimationFrame(() => {
      measure();
      if (document.fonts?.status === 'loading') document.fonts.ready.then(measure);
    });
  }
  function refresh() {
    clearTimeout(timer);
    const ready = rows.filter(row => row.name.trim());
    if (!ready.includes(selected)) selected = ready[0];
    const flagged = new Set(marked);
    select.replaceChildren(...ready.map(row => node('option', {}, (flagged.has(row) ? '⚠ ' : '') + displayName(row))));
    select.selectedIndex = ready.indexOf(selected);
    draw();
  }
  function update() {
    clearTimeout(timer);
    marked = [];
    root.hidden = !rows.some(row => row.name.trim());
    warning.hidden = true;
    layout.update(!root.hidden && !root.closest('.gift-roster')?.hidden);
    if (details.open) timer = setTimeout(refresh, 100);
  }
  details.addEventListener('toggle', () => {
    if (details.open) refresh();
    else { clearTimeout(timer); frame.replaceChildren(); warning.hidden = true; }
  }, { signal });
  anonymous.addEventListener('change', update, { signal });
  select.addEventListener('change', () => {
    selected = rows.filter(row => row.name.trim())[select.selectedIndex];
    draw();
  }, { signal });
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    cancelAnimationFrame(check);
    resize.disconnect();
  }, { once: true });
  return { root, update, confirm: layout.confirm };
}
