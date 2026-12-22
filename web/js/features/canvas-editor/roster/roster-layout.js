import { CardView, fitText } from '../../card-studio/render/card.js';
import { photoCoversText } from '../../card-studio/render/paper/card-layout.js';
import { cardText } from '../../card-studio/card-text.js';
import { message, setText, t } from '../../../core/i18n.js';
import { node } from '../dom.js';

export const displayName = row => row.displayName.trim() || row.name.trim();

export function rosterLayout(card, sampleFor, rows, signal, review) {
  const host = node('div', { class: 'gift-roster-scan', hidden: true, role: 'status' });
  const probe = node('div', { class: 'gift-roster-scan__probe', 'aria-hidden': 'true', inert: '' });
  const status = node('span');
  const inspect = node('button', { type: 'button', class: 'btn btn--outline', hidden: true });
  host.append(probe, status, inspect);
  let generation = 0, pending, timer, begin, affected = [];
  const photos = card.elements.some(el => !el.hidden && el.type === 'image');
  const variable = card.elements.some(el => !el.hidden && el.type === 'text' && el.props.binding === 'recipientName');
  async function scan(version) {
    if (version !== generation || !host.isConnected || !host.getClientRects().length) return;
    const ready = rows.filter(row => row.name.trim());
    const keyOf = row => variable ? displayName(row) : '';
    const keys = [...new Set(ready.map(keyOf))];
    const matches = new Set();
    // Tách ghi và đọc bố cục theo nhóm để không dàn lại cả biểu mẫu sau mỗi tên.
    const batchSize = Math.max(2, Math.min(32, Math.floor(240 / card.elements.length)));
    for (let i = 0; i < keys.length; i += batchSize) {
      if (i) await new Promise(resolve => requestAnimationFrame(resolve));
      if (version !== generation) return;
      const batch = keys.slice(i, i + batchSize);
      const faces = batch.map(name => {
        const sample = sampleFor(name);
        return CardView.layoutProbe(card, model => cardText(sample, model));
      });
      probe.replaceChildren(...faces);
      if (!i) {
        probe.getBoundingClientRect();
        await document.fonts.ready;
        if (version !== generation) return;
      }
      const overflow = [...probe.querySelectorAll('.cs-el__text')].filter(box => {
        const line = box.firstElementChild;
        return line && (line.offsetHeight > box.clientHeight || line.scrollWidth > box.clientWidth);
      });
      for (const box of overflow) fitText(box);
      for (const [index, face] of faces.entries()) if (photoCoversText(face)) matches.add(batch[index]);
    }
    affected = ready.filter(row => matches.has(keyOf(row)));
    probe.replaceChildren();
    setText(status, '');
    host.hidden = !affected.length;
    inspect.hidden = !affected.length;
    if (affected.length) setText(inspect, message('delivery.checkOverlap', { count: affected.length }));
  }
  function reset() {
    generation++;
    clearTimeout(timer);
    pending = begin = null;
    affected = [];
    probe.replaceChildren();
    host.hidden = inspect.hidden = true;
  }
  function update(active) {
    reset();
    if (!photos || !active || !rows.some(row => row.name.trim())) return;
    host.hidden = false;
    setText(status, message('delivery.checkingLayout'));
    const version = generation;
    begin = () => pending ??= scan(version).catch(() => {
      if (generation !== version) return;
      probe.replaceChildren();
      setText(status, message('delivery.reviewFailed'));
    });
    timer = setTimeout(begin, 240);
  }
  inspect.addEventListener('click', () => review(affected), { signal });
  signal.addEventListener('abort', reset, { once: true });
  return { host, update, async confirm() {
    if (host.hidden || !begin) return true;
    const version = generation;
    await begin();
    if (version !== generation || signal.aborted) return false;
    return !affected.length || globalThis.confirm(t('delivery.sendAnyway', { count: affected.length }));
  } };
}
