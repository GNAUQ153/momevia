import { CARD_PAPER_POPUP } from '../../../../shared/card-studio/model.js';

async function play(tracks, signal, cleanup) {
  const animations = [];
  const cancel = () => animations.forEach(animation => animation.cancel());
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || signal.aborted) {
    cleanup();
    return;
  }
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

export function playInkReveal(target, card, { intensity, delay, signal }) {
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
    { maskPosition: '100% 50%', opacity: 0 },
    { maskPosition: '83% 50%', opacity: .9, offset: .18 },
    { maskPosition: '15% 50%', opacity: 1, offset: .84 },
    { maskPosition: '0% 50%', opacity: 1 },
  ], { delay, duration: 620 + intensity * 80 }]], signal, () => delete text.dataset.paperOpening);
}

export function playPocketPopup(insert, { mouth, intensity, compact, signal, packet = false }) {
  const face = insert.querySelector('.cs-item__card');
  if (!face || signal.aborted) return;
  // The pocket itself occludes the print. Keep the hinge inside it and preserve the saved layer order.
  const dx = packet ? 0 : mouth.x - insert.offsetLeft;
  const dy = packet ? 0 : mouth.y - insert.offsetTop - insert.offsetHeight * .3;
  const angle = 54 + intensity * 5;
  const timing = { duration: compact ? 730 : 950 };
  const rise = packet ? 'var(--packet-rise)' : 'var(--item-rise)';
  const rest = `translate(-50%, calc(${rise} * -1)) rotate(var(--item-angle))`;
  face.dataset.paperOpening = CARD_PAPER_POPUP;
  return play([
    [insert, [
      { transform: `translate(calc(-50% + ${dx}px), ${dy}px) rotate(0deg)`, easing: 'cubic-bezier(.22,.8,.3,1)' },
      { transform: `translate(-50%, calc(${rise} * -1 - ${intensity}%)) rotate(var(--item-angle))`,
        offset: .75, easing: 'ease-in-out' },
      { transform: rest },
    ], timing],
    [face, [
      { transform: `perspective(1100px) rotateX(${angle}deg)`, easing: 'cubic-bezier(.45,.05,.25,1)' },
      { transform: 'perspective(1100px) rotateX(0deg)' },
    ], timing],
  ], signal, () => delete face.dataset.paperOpening);
}
