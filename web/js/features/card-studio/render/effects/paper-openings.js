import { html } from '../paint.js';
import { CARD_PAPER_POPUP } from '../../../../shared/card-studio/model.js';

const paperEasing = 'cubic-bezier(.45,.05,.25,1)';

async function play(tracks, signal, cleanup) {
  const animations = [];
  const cancel = () => animations.forEach(animation => animation.cancel());
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = event => { if (event.matches) cancel(); };
  signal.addEventListener('abort', cancel, { once: true });
  motion.addEventListener('change', reduce);
  try {
    for (const [node, frames, timing] of tracks) {
      animations.push(node.animate(frames, { fill: 'both', ...timing }));
    }
    await Promise.allSettled(animations.map(animation => animation.finished));
  } finally {
    signal.removeEventListener('abort', cancel);
    motion.removeEventListener('change', reduce);
    cancel();
    cleanup();
  }
}

function paperLayer(target, kind, paper, accent, ...contents) {
  const node = html('span', 'cs-opening-paper', ...contents);
  node.dataset.paperOpening = kind;
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--opening-paper', paper);
  node.style.setProperty('--opening-accent', accent);
  target.append(node);
  return node;
}

export function playTearStrip(target, paper, accent, signal) {
  if (signal.aborted) return;
  const edge = html('span', 'cs-opening-tear__edge');
  const tail = html('span', 'cs-opening-tear__tail');
  const layer = paperLayer(target, 'tear-strip', paper, accent, edge, tail);
  target.setAttribute('data-tearing', '');
  const timing = { duration: 530, easing: paperEasing };
  return play([
    [edge, [{ clipPath: 'inset(0 0% 0 0)' }, { clipPath: 'inset(0 92% 0 0)', offset: .78 },
      { clipPath: 'inset(0 100% 0 0)' }], timing],
    [tail, [{ clipPath: 'inset(0 0 0 95%)', transform: 'none' },
      { clipPath: 'inset(0 0 0 30%)', transform: 'translate(33%, -23%) rotate(-8deg)', offset: .55 },
      { clipPath: 'inset(0)', transform: 'translate(88%, -64%) rotate(-18deg)', opacity: 0 }], timing],
  ], signal, () => {
    target.removeAttribute('data-tearing');
    layer.remove();
  });
}

function gatefold(target, card, intensity, delay, signal) {
  const left = html('span', 'cs-opening-fold cs-opening-fold--left');
  const right = html('span', 'cs-opening-fold cs-opening-fold--right');
  const layer = paperLayer(target, 'gatefold', card.paper, card.borderColor, left, right);
  return play([[left, -1], [right, 1]].map(([panel, direction], index) => [panel, [
    { transform: 'perspective(520px) rotateY(0deg)', opacity: 1, boxShadow: '0 0 4px #34243240' },
    { transform: `perspective(520px) rotateY(${direction * 58}deg)`, opacity: 1, offset: .6,
      boxShadow: `${-direction * 16}px 4px 20px #34243255` },
    { transform: `perspective(520px) rotateY(${direction * 100}deg)`, opacity: 0, boxShadow: '0 0 0 transparent' },
  ], { delay: delay + index * 65, duration: 620 + intensity * 80, easing: paperEasing }]), signal, () => layer.remove());
}

function inkReveal(target, card, intensity, delay, signal) {
  const elements = card.elements.filter(element => element.type === 'text' && !element.hidden);
  const textNodes = new Map([...target.querySelectorAll('.cs-el__text:not(.is-placeholder)')]
    .filter(text => text.textContent.trim())
    .map(text => [text.parentElement.dataset.elementId, text]));
  const boundText = binding => elements.find(element => element.props.binding === binding && textNodes.has(element.id));
  const element = boundText('recipientName') ?? boundText('message') ?? elements.find(item => textNodes.has(item.id));
  const text = textNodes.get(element?.id);
  if (!text) return;
  text.dataset.paperOpening = 'ink-reveal';
  return play([[text, [
    { maskSize: '0% 0%, 0% 0%, 0% 0%', opacity: 0, filter: 'blur(2px)' },
    { maskSize: '57% 135%, 20% 50%, 0% 0%', opacity: .86, filter: 'blur(1px)', offset: .32 },
    { maskSize: '94% 220%, 90% 180%, 46% 100%', opacity: 1, filter: 'blur(.4px)', offset: .69 },
    { maskSize: '170% 300%, 160% 270%, 170% 300%', opacity: 1, filter: 'blur(0)' },
  ], { delay, duration: 800 + intensity * 115, easing: 'ease-in-out' }]], signal, () => delete text.dataset.paperOpening);
}

const cardEffects = { gatefold, 'ink-reveal': inkReveal };
export const isPaperOpening = kind => kind === 'tear-strip' || Object.hasOwn(cardEffects, kind);

export function playCardOpening(target, card, { kind, intensity, delay = 0, signal }) {
  if (!target || signal.aborted || !isPaperOpening(kind)) return;
  if (kind === 'tear-strip') return playTearStrip(target, card.paper, card.borderColor, signal);
  return cardEffects[kind](target, card, intensity, delay, signal);
}

export function playPocketPopup(insert, card, { mouth, top, intensity, compact, signal }) {
  const target = insert.querySelector('.cs-item__card');
  if (!target || signal.aborted) return;
  const unfold = 720 + intensity * 80;
  const rise = compact ? 360 : 460;
  const duration = rise + unfold + (compact ? 240 : 300);
  const x = mouth.x - insert.offsetLeft;
  const center = y => `translate(calc(-50% + ${x}px), ${y - insert.offsetTop}px) rotate(0deg)`;
  const lifted = center(top);
  // The printed face and its folded foot share one hinge at the bottom edge.
  const foot = html('span', 'cs-popup-foot');
  foot.setAttribute('aria-hidden', 'true');
  foot.style.backgroundColor = card.paper;
  target.dataset.paperOpening = CARD_PAPER_POPUP;
  target.append(foot);
  const layer = insert.style.zIndex;
  insert.style.zIndex = String(insert.parentElement.childElementCount + 1);
  return play([
    [insert, [
      { transform: center(mouth.y - insert.offsetHeight * .5), clipPath: 'inset(0 0 100% 0)', easing: 'cubic-bezier(.22,.8,.3,1)' },
      { transform: lifted, clipPath: 'inset(-12%)', offset: rise / duration },
      { transform: lifted, clipPath: 'inset(-12%)', offset: (rise + unfold) / duration, easing: paperEasing },
      { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))', clipPath: 'inset(-12%)' },
    ], { duration }],
    [target, [
      { transform: 'perspective(1100px) rotateX(57deg)', easing: 'cubic-bezier(.2,.6,.34,1)' },
      { transform: `perspective(1100px) rotateX(${-2 * intensity}deg)`, offset: .62, easing: 'ease-in-out' },
      { transform: 'perspective(1100px) rotateX(0deg)' },
    ], { delay: rise, duration: unfold }],
    [foot, [
      { transform: 'rotateX(0deg)', opacity: 1 },
      { transform: 'rotateX(-111deg)', opacity: 1, offset: .62 },
      { transform: 'rotateX(-90deg)', opacity: 0 },
    ], { delay: rise, duration: unfold, easing: 'ease-in-out' }],
  ], signal, () => {
    insert.style.zIndex = layer;
    foot.remove();
    delete target.dataset.paperOpening;
  });
}
