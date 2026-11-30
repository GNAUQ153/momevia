import { message, setAttr, setText, t } from '../../core/i18n.js';
import { displayLayerText } from '../../shared/recipient-naming.js';
import { prosePages } from '../gift-runtime/page-fit.js';

export function textPager(venue, dialog, signal) {
  let full = venue.textContent;
  const row = document.createElement('div');
  row.className = 'recipient-event-venue';
  venue.replaceWith(row);
  const buttons = [-1, 1].map(direction => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = direction < 0 ? '‹' : '›';
    setAttr(button, 'aria-label', message(direction < 0 ? 'gift.page.previous' : 'gift.page.next'));
    button.addEventListener('click', () => display(index + direction), { signal });
    return button;
  });
  row.append(buttons[0], venue, buttons[1]);
  let pages = [full], index = 0;
  function display(page) {
    index = page;
    venue.textContent = pages[index];
    row.toggleAttribute('data-paged', pages.length > 1);
    buttons.forEach((button, i) => {
      button.hidden = pages.length === 1;
      button.disabled = i === 0 ? index === 0 : index === pages.length - 1;
    });
    if (pages.length > 1) {
      venue.setAttribute('aria-live', 'polite');
      setAttr(row, 'aria-label', message('gift.page.position', { index: index + 1, count: pages.length }));
      row.setAttribute('role', 'group');
    } else {
      venue.removeAttribute('aria-live');
      row.removeAttribute('role');
      row.removeAttribute('aria-label');
    }
  }
  function reset() {
    pages = [full];
    display(0);
  }
  reset();
  return { reset, setText(value) { full = value; reset(); }, fit() {
    const previous = index;
    reset();
    if (dialog.scrollHeight <= dialog.clientHeight + 1) return;
    // Test every part at the rendered width, including the two navigation buttons.
    for (let limit = Math.ceil(full.length / 2); limit >= 1; limit = Math.floor(limit / 2)) {
      pages = prosePages(full, limit, { graphemes: true });
      if (pages.every((_, i) => { display(i); return dialog.scrollHeight <= dialog.clientHeight + 1; })) break;
    }
    display(Math.min(previous, pages.length - 1));
  } };
}


export function mountSceneReading(host, nodes, snapshot, scene, signal) {
  const prose = nodes.filter(({model}) => model.type === 'text' && model.visible !== false &&
    model.opacity !== 0 && !model.accessibility?.decorative);
  if (!prose.length) return;
  const bar = document.createElement('div');
  bar.className = 'recipient-event-actions';
  bar.hidden = true;
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.dataset.readScene = '';
  launch.className = 'btn btn--outline';
  launch.setAttribute('aria-haspopup', 'dialog');
  setText(launch, message('gift.event.readScene'));
  bar.append(launch);
  host.after(bar);
  const dialog = document.createElement('dialog');
  dialog.className = 'recipient-event-step';
  dialog.setAttribute('aria-label', scene.name);
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn--outline';
  setText(back, message('gift.event.backToCard'));
  const surface = document.createElement('section');
  surface.className = 'recipient-scene-reading recipient-step-surface';
  const copy = document.createElement('p');
  surface.append(copy);
  dialog.append(back, surface);
  bar.append(dialog);
  const pager = textPager(copy, dialog, signal);
  launch.addEventListener('click', () => {
    pager.setText(prose.map(({model}) => displayLayerText(model, snapshot, t)).filter(text => text.trim()).join('\n\n'));
    dialog.showModal();
    pager.fit();
    back.focus({ preventScroll: true });
  }, { signal });
  back.addEventListener('click', () => dialog.close(), { signal });
  function sync() {
    if (dialog.open) { pager.fit(); return; }
    const small = matchMedia('(max-width: 900px)').matches && prose.some(({node}) => {
      const glyph = document.createTreeWalker(node, NodeFilter.SHOW_TEXT).nextNode();
      if (!glyph?.length) return false;
      const range = document.createRange();
      range.setStart(glyph, 0);
      range.setEnd(glyph, 1);
      const height = range.getBoundingClientRect().height;
      return height > 0 && height < 16;
    });
    if (bar.hidden === small) bar.hidden = !small;
  }
  signal.addEventListener('abort', () => {
    if (dialog.open) dialog.close();
    bar.remove();
  }, { once: true });
  return sync;
}
