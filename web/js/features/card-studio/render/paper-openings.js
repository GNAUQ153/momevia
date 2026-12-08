import { html } from './paint.js';
import { CARD_PAPER_POPUP } from '../../../shared/card-studio/model.js';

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
    { transform: 'perspective(520px) rotateY(0deg)', opacity: 1 },
    { transform: `perspective(520px) rotateY(${direction * 74}deg)`, opacity: 1, offset: .78 },
    { transform: `perspective(520px) rotateY(${direction * 105}deg)`, opacity: 0 },
  ], { delay: delay + index * 65, duration: 480 + intensity * 55, easing: paperEasing }]), signal, () => layer.remove());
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
    { clipPath: 'inset(-5% 100% -5% -5%)', opacity: 0 },
    { clipPath: 'inset(-5% 88% -5% -5%)', opacity: 1, offset: .12 },
    { clipPath: 'inset(-5%)', opacity: 1 },
  ], { delay, duration: 535 + intensity * 65, easing: 'linear' }]], signal, () => delete text.dataset.paperOpening);
}

const cardEffects = { gatefold, 'ink-reveal': inkReveal };
export const isPaperOpening = kind => kind === 'tear-strip' || Object.hasOwn(cardEffects, kind);

export function playCardOpening(target, card, { kind, intensity, delay = 0, signal }) {
  if (!target || signal.aborted || !isPaperOpening(kind)) return;
  if (kind === 'tear-strip') return playTearStrip(target, card.paper, card.borderColor, signal);
  return cardEffects[kind](target, card, intensity, delay, signal);
}

function cardBack(target, kind, paper) {
  const back = html('span', 'cs-viewer__card-back');
  back.setAttribute('aria-hidden', 'true');
  back.style.backgroundColor = paper;
  target.dataset.paperOpening = kind;
  target.append(back);
  return () => {
    delete target.dataset.paperOpening;
    back.remove();
  };
}

export function playPocketPopup(insert, card, { mouth, top, intensity, compact, signal }) {
  const target = insert.querySelector('.cs-item__card');
  if (!target || signal.aborted) return;
  const turn = 510 + intensity * 70;
  const rise = compact ? 360 : 460;
  const duration = rise + turn + (compact ? 240 : 300);
  const x = mouth.x - insert.offsetLeft;
  const center = y => `translate(calc(-50% + ${x}px), ${y - insert.offsetTop}px) rotate(0deg)`;
  const lifted = center(top);
  const cleanup = cardBack(target, CARD_PAPER_POPUP, card.paper);
  const layer = insert.style.zIndex;
  insert.style.zIndex = String(insert.parentElement.childElementCount + 1);
  return play([
    [insert, [
      { transform: center(mouth.y), clipPath: 'inset(0 0 100% 0)', easing: 'cubic-bezier(.22,.8,.3,1)' },
      { transform: lifted, clipPath: 'inset(-12%)', offset: rise / duration },
      { transform: lifted, clipPath: 'inset(-12%)', offset: (rise + turn) / duration, easing: paperEasing },
      { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))', clipPath: 'inset(-12%)' },
    ], { duration }],
    [target, [
      { transform: 'perspective(1200px) rotateY(0deg)' },
      { transform: 'perspective(1200px) rotateY(360deg)' },
    ], { delay: rise, duration: turn, easing: paperEasing }],
  ], signal, () => {
    insert.style.zIndex = layer;
    cleanup();
  });
}

export function playCardRiseSpin(target, card, { travel, intensity, signal }) {
  if (!target || signal.aborted) return;
  const rise = 420;
  const duration = rise + 510 + intensity * 70;
  const turn = 'perspective(1200px) rotateY';
  return play([[target, [
    { transform: `translateY(${travel}px) ${turn}(0deg)`, easing: 'cubic-bezier(.2,.8,.2,1)' },
    { transform: `translateY(0px) ${turn}(0deg)`, offset: rise / duration, easing: paperEasing },
    { transform: `translateY(0px) ${turn}(360deg)` },
  ], { duration }]], signal, cardBack(target, CARD_PAPER_POPUP, card.paper));
}
