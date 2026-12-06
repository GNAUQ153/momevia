import { t } from '../../../core/i18n.js';
import { html } from './paint.js';

function button(label, className, action) {
  const node = html('button', className, label);
  node.type = 'button';
  node.addEventListener('click', () => action(node));
  return node;
}

function photo(src) {
  if (!src) return null;
  return Object.assign(html('img'), { src, alt: '', draggable: false });
}

function calendarOpening({ date, title, reveal }) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const grid = html('div', 'days');
  const page = html('section', 'intro');
  const finish = () => reveal(page, 'opening', 800);
  const offset = new Date(Date.UTC(year, month, 1)).getUTCDay();
  for (let i = 0; i < offset; i++) grid.append(html('span'));
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  for (let n = 1; n <= last; n++) {
    if (n !== day) { grid.append(html('span', '', String(n))); continue; }
    const peel = button(String(n), 'peel', finish);
    peel.setAttribute('aria-label', t('cardStudio.opening.peel', { day }));
    let origin;
    peel.onpointerdown = e => { origin = [e.clientX, e.clientY]; peel.setPointerCapture(e.pointerId); };
    peel.onpointermove = e => {
      if (!origin) return;
      const dx = e.clientX - origin[0], dy = e.clientY - origin[1];
      peel.style.transform = `translate(${dx}px, ${dy}px) rotate(-12deg)`;
      if (Math.hypot(dx, dy) > 45) { origin = null; finish(); }
    };
    peel.onpointerup = peel.onpointercancel = () => { origin = null; peel.style.removeProperty('transform'); };
    grid.append(peel);
  }
  const monthName = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const padded = n => String(n).padStart(2, '0');
  page.append(html('div', 'disco'), html('p', 'small', 'MOMEVIA · CLASS OF ' + year),
    html('h1', '', title || 'Save my date!'), html('div', 'calendar', html('div', 'month', monthName), grid,
      html('p', 'small', [padded(day), padded(month + 1), year].join(' · '))),
    html('span', 'star', '✦'), html('p', '', t('cardStudio.opening.peel', { day })),
    button(t('cardStudio.opening.skip'), 'link', finish));
  return html('div', 'sheet', page);
}

function snapshotOpening({ date, title, src, reveal }) {
  const page = html('section', 'intro');
  const shoot = button('', 'camera', () => reveal(page, 'printing', 1100));
  shoot.setAttribute('aria-label', t('cardStudio.opening.shoot'));
  shoot.append(photo('/assets/card-studio/stationery-motifs/mixtape-camera.jpg'));
  page.append(html('p', 'eyebrow', 'Momevia · Class of ' + date.getUTCFullYear()),
    html('div', 'cut', ...Array.from('GRADUATION', letter => html('span', '', letter))),
    html('h2', '', title || 'One last snapshot ♡'), shoot, html('div', 'print', photo(src)),
    html('p', '', t('cardStudio.opening.shoot')), html('span', 'star', '✧ ♡ ✧'));
  return page;
}

function focusOpening({ title, src, reveal }) {
  const dial = Object.assign(html('input', 'dial'), { type: 'range', min: 0, max: 100, value: 0 });
  dial.setAttribute('aria-label', t('cardStudio.option.opening.focus'));
  const lens = html('div', 'lens', photo(src));
  const percent = html('span', '', '0%');
  const camera = html('div', 'camera', lens, html('label', '', 'FOCUS • ', percent, dial));
  const page = html('section', 'cover', html('small', '', 'MOMEVIA / THE LAST CHAPTER'),
    html('h1', '', title || 'Focus on me.'), camera, html('p', 'hint', t('cardStudio.opening.focusHint')));
  function focus(value) {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    dial.value = String(v);
    percent.textContent = v + '%';
    lens.style.setProperty('--blur', (12 * (1 - v / 100)) + 'px');
    if (v === 100) reveal(page, 'focused', 160);
  }
  const angle = e => {
    const rect = lens.getBoundingClientRect();
    return Math.atan2(e.clientY - rect.top - rect.height / 2, e.clientX - rect.left - rect.width / 2);
  };
  let previous;
  lens.onpointerdown = e => { previous = angle(e); lens.setPointerCapture(e.pointerId); };
  lens.onpointermove = e => {
    if (previous === undefined) return;
    const next = angle(e), delta = next - previous;
    previous = next;
    focus(Number(dial.value) + Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) * 36);
  };
  lens.onpointerup = lens.onpointercancel = () => { previous = undefined; };
  dial.oninput = () => focus(Number(dial.value));
  page.append(button(t('cardStudio.opening.autofocus'), 'openbtn', () => focus(100)));
  return html('main', '', page);
}

const covers = { calendar: calendarOpening, snapshot: snapshotOpening, focus: focusOpening };
export function interactiveOpening(kind, design, src, open) {
  if (!Object.hasOwn(covers, kind)) return null;
  const host = html('div', 'cs-interactive-opening');
  host.tabIndex = -1;
  const shadow = host.attachShadow({ mode: 'open' });
  const css = Object.assign(html('link'), { rel: 'stylesheet', href: '/css/card-openings/' + kind + '.css' });
  const stamp = Date.parse(design.event?.date + 'T12:00:00Z');
  const date = new Date(Number.isFinite(stamp) ? stamp : Date.now());
  let pending = false;
  const reveal = (page, className, delay) => {
    if (pending) return;
    pending = true;
    page.classList.add(className);
    setTimeout(() => {
      if (host.isConnected) open(host);
      page.classList.remove(className);
      pending = false;
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : delay);
  };
  shadow.append(css, covers[kind]({ date, title: design.details?.cover?.title, src, reveal }));
  return host;
}
