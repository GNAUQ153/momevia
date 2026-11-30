import { message, setAttr, setText } from '../../core/i18n.js';

// One native editing surface preserves selection offsets, IME composition,
// clipboard and undo across pages. The mirror only measures visual lines.
export function mountReplyPages(area, controls, signal) {
  const space = document.createElement('span');
  space.className = 'reply-page-space';
  const windowEl = document.createElement('span');
  windowEl.className = 'reply-page-window';
  const mirror = document.createElement('span');
  mirror.className = 'reply-line-mirror';
  mirror.setAttribute('aria-hidden', 'true');
  area.before(space);
  space.append(windowEl);
  windowEl.append(mirror, area);
  const copy = document.createTextNode('');
  mirror.append(copy);
  const range = document.createRange();
  const button = (label, symbol) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn btn--outline';
    if (symbol) { el.textContent = symbol; setAttr(el, 'aria-label', message(label)); }
    else setText(el, message(label));
    return el;
  };
  const previous = button('gift.page.previous', '‹');
  const next = button('gift.page.next', '›');
  const extend = button('gift.reply.selectRange');
  extend.setAttribute('aria-pressed', 'false');
  const counter = document.createElement('output');
  counter.setAttribute('aria-live', 'polite');
  controls.append(previous, counter, next, extend);
  let page = 0, count = 1, pageHeight = 0, anchor = null;
  const caret = () => area.selectionDirection === 'backward' ? area.selectionStart : area.selectionEnd;

  function renderPage(n) {
    page = Math.max(0, Math.min(count - 1, n));
    area.style.transform = 'translateY(' + (-page * pageHeight) + 'px)';
    previous.disabled = page === 0;
    next.disabled = page === count - 1;
    counter.textContent = (page + 1) + ' / ' + count;
    setAttr(counter, 'aria-label', message('gift.page.position', { index: page + 1, count }));
  }
  function textTop(offset) {
    const at = Math.min(offset, copy.length - 1);
    range.setStart(copy, at);
    range.setEnd(copy, at + 1);
    return range.getBoundingClientRect().top - mirror.getBoundingClientRect().top;
  }
  function followCaret() {
    if (pageHeight) renderPage(Math.floor(Math.max(0, textTop(caret())) / pageHeight));
  }
  function turn(delta) {
    renderPage(page + delta);
    if (anchor !== null || area.selectionStart !== area.selectionEnd || document.activeElement !== area) return;
    // If the keyboard stays open, typing continues on the page just chosen.
    let low = 0, high = area.value.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (textTop(mid) < page * pageHeight) low = mid + 1;
      else high = mid;
    }
    area.setSelectionRange(low, low);
  }
  function layout() {
    if (!space.clientHeight) return;
    const line = parseFloat(getComputedStyle(area).lineHeight);
    const style = getComputedStyle(space);
    const available = space.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    pageHeight = Math.max(1, Math.floor(available / line)) * line;
    windowEl.style.height = pageHeight + 'px';
    // A final marker measures the empty line after a trailing newline.
    copy.data = area.value + '\u200b';
    const textHeight = Math.ceil(mirror.getBoundingClientRect().height);
    area.style.height = Math.max(pageHeight, textHeight) + 'px';
    if (area.scrollHeight > area.clientHeight) area.style.height = area.scrollHeight + 'px';
    area.scrollTop = 0;
    count = Math.max(1, Math.ceil(textHeight / pageHeight));
    followCaret();
  }
  function toggleAnchor(value) {
    anchor = value;
    extend.setAttribute('aria-pressed', String(anchor !== null));
    setText(extend, message(anchor === null ? 'gift.reply.selectRange' : 'gift.reply.selectEnd'));
  }
  extend.addEventListener('click', () => toggleAnchor(anchor === null ? caret() : null), { signal });
  area.addEventListener('pointerup', () => {
    if (anchor === null) return;
    // Touch engines finalize their native caret at the end of the gesture.
    requestAnimationFrame(() => {
      if (signal.aborted || anchor === null) return;
      const end = caret();
      area.setSelectionRange(Math.min(anchor, end), Math.max(anchor, end), end < anchor ? 'backward' : 'forward');
      toggleAnchor(null);
      followCaret();
    });
  }, { signal });
  previous.addEventListener('click', () => turn(-1), { signal });
  next.addEventListener('click', () => turn(1), { signal });
  controls.addEventListener('pointerdown', e => {
    if (document.activeElement === area && e.target.closest('button')) e.preventDefault();
  }, { signal });
  area.addEventListener('input', () => {
    if (anchor !== null) toggleAnchor(null);
    layout();
  }, { signal });
  area.addEventListener('compositionend', layout, { signal });
  const onSelection = () => { if (document.activeElement === area && pageHeight) followCaret(); };
  area.addEventListener('selectionchange', onSelection, { signal });
  area.addEventListener('keyup', onSelection, { signal });
  const resize = new ResizeObserver(layout);
  resize.observe(space);
  document.fonts?.addEventListener('loadingdone', layout, { signal });
  windowEl.addEventListener('pointerdown', e => {
    // The final page can end above the bottom of the field.
    if (e.target !== windowEl) return;
    area.focus({ preventScroll: true });
    area.setSelectionRange(anchor ?? area.value.length, area.value.length);
    if (anchor !== null) toggleAnchor(null);
    followCaret();
  }, { signal });
  signal.addEventListener('abort', () => {
    resize.disconnect();
    space.before(area);
    space.remove();
    area.style.removeProperty('height');
    area.style.removeProperty('transform');
  }, { once: true });
  layout();
  return layout;
}
