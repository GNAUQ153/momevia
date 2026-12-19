import { t } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { playEffectFrames } from '../card-studio/render/effect-frames.js';

const copy = key => t('creator.surface.' + key);

export function effectThumb(effect, image, extraClass = '') {
  if (!effect?.frameDelays) return image;
  return `<button type="button" class="creator-effect-thumb ${extraClass}" data-effect-frames="${e(effect.frameDelays.join(','))}"
    data-effect-speed="${effect.frameSpeed ?? 1}" aria-label="${copy('inspect')}" title="${copy('inspect')}">
    ${image}${icon('play', 16)}
  </button>`;
}

export function bindEffectPreview(root, signal) {
  root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-effect-frames]');
    if (!trigger) return;
    const delays = trigger.dataset.effectFrames.split(',').map(Number);
    const dialog = document.createElement('dialog');
    dialog.className = 'creator-effect-dialog';
    dialog.setAttribute('aria-label', copy('inspect'));
    dialog.innerHTML = `<form method="dialog"><strong>${copy('inspect')}</strong>
      <button class="btn btn--outline" aria-label="${copy('closeEffect')}">${icon('close', 18)}</button></form>
      <img class="creator-artwork-image" alt="${copy('inspect')}">
      <div><button type="button" class="btn btn--dark" data-effect-play>${copy('playEffect')}</button>
      <input type="range" min="1" max="${delays.length}" value="1" aria-label="${copy('frame')}"><output></output></div>`;
    const image = dialog.querySelector('img');
    const slider = dialog.querySelector('input');
    const play = dialog.querySelector('[data-effect-play]');
    const counter = dialog.querySelector('output');
    const close = () => dialog.close();
    let animation;
    function seek() {
      animation?.cancel();
      animation = null;
      play.textContent = copy('playEffect');
      image.style.objectPosition = '50% ' + (slider.valueAsNumber - 1) * 100 / (delays.length - 1) + '%';
      counter.textContent = slider.value + ' / ' + delays.length;
    }
    slider.addEventListener('input', seek);
    play.addEventListener('click', () => {
      if (animation) {
        slider.value = String(1 + Math.round(parseFloat(getComputedStyle(image).objectPosition.split(' ')[1]) * (delays.length - 1) / 100));
        seek();
        return;
      }
      animation = playEffectFrames(image, delays, Number(trigger.dataset.effectSpeed));
      if (!animation) return;
      animation.currentTime = delays.slice(0, slider.valueAsNumber - 1).reduce((sum, delay) => sum + delay, 0);
      animation.play();
      play.textContent = copy('pauseEffect');
      counter.textContent = '';
    });
    dialog.addEventListener('close', () => {
      signal.removeEventListener('abort', close);
      animation?.cancel();
      dialog.remove();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    signal.addEventListener('abort', close, { once: true });
    image.src = trigger.querySelector('img').src;
    seek();
    document.body.append(dialog);
    dialog.showModal();
    play.focus();
  }, { signal });
}
