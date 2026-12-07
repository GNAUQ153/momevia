import { html } from './paint.js';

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

function paperPopup(target, card, intensity, delay, signal) {
  const petals = Array.from({ length: 6 }, (_, index) => {
    const petal = html('span', 'cs-opening-popup__petal');
    petal.style.setProperty('--petal-angle', `${index * 60}deg`);
    return petal;
  });
  const flower = html('span', 'cs-opening-popup', ...petals);
  const layer = paperLayer(target, 'paper-popup', card.paper, card.borderColor, flower);
  return play([[flower, [
    { transform: 'perspective(420px) rotateX(-89deg) scale(.72)', opacity: 0, easing: 'cubic-bezier(.24,.72,.3,1)' },
    { transform: 'perspective(420px) rotateX(12deg) scale(1.07)', opacity: 1, offset: .38 },
    { transform: 'perspective(420px) rotateX(0deg) scale(1)', opacity: 1, offset: .71 },
    { transform: 'translateY(-20%) scale(.97)', opacity: 0 },
  ], { delay, duration: 710 + intensity * 70, easing: 'linear' }]], signal, () => layer.remove());
}

const cardEffects = { gatefold, 'ink-reveal': inkReveal, 'paper-popup': paperPopup };
export const isPaperOpening = kind => kind === 'tear-strip' || Object.hasOwn(cardEffects, kind);

export function playCardOpening(target, card, { kind, intensity, delay = 0, signal }) {
  if (!target || signal.aborted || !isPaperOpening(kind)) return;
  if (kind === 'tear-strip') return playTearStrip(target, card.paper, card.borderColor, signal);
  return cardEffects[kind](target, card, intensity, delay, signal);
}
