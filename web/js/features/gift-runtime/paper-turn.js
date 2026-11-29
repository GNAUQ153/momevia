import { message, setText } from '../../core/i18n.js';

export function renderPaperTurn(root, entry, { live, signal, motion, speed, button }) {
  const layer = (tag, className) => Object.assign(document.createElement(tag), { className });
  const frame = layer('div', 'gift-paper-turn-frame');
  const plane = layer('div', 'gift-paper-turn-plane');
  const front = layer('p', 'gift-interaction-copy gift-paper-turn-face');
  const back = layer('p', 'gift-interaction-copy gift-paper-turn-face gift-paper-turn-face--back');
  const status = layer('span', 'visually-hidden');
  status.setAttribute('role', 'status');
  back.setAttribute('aria-hidden', 'true');
  setText(front, entry.heading);
  setText(back, entry.body);
  plane.append(front, back);
  frame.append(plane);
  let turned = false, active;
  const toggle = button(message('gift.interactions.flip'), () => {
    const animate = motion?.enabled();
    const pose = animate ? getComputedStyle(plane).transform : null;
    active?.abort();
    turned = !turned;
    const end = `rotateY(${turned ? 180 : 0}deg)`;
    plane.style.transform = end;
    front.setAttribute('aria-hidden', String(turned));
    back.setAttribute('aria-hidden', String(!turned));
    toggle.setAttribute('aria-pressed', String(turned));
    setText(status, message(turned ? 'correspondence.flip.back' : 'correspondence.flip.front'));
    if (!animate) return;
    active = new AbortController();
    const duration = { fast: 280, normal: 425, slow: 530 }[speed] ?? 425;
    void motion.run(plane, [{ transform: pose === 'none' ? 'rotateY(0deg)' : pose }, { transform: end }],
      { duration, easing: 'cubic-bezier(.28,.65,.25,1)' }, active.signal);
  });
  if (live) toggle.setAttribute('aria-pressed', 'false');
  signal?.addEventListener('abort', () => active?.abort(), { once: true });
  root.classList.add('gift-paper-turn');
  root.append(frame, toggle, status);
}
