import { message, setText } from '../../core/i18n.js';
import {
  defaultOpening3d, openingAngle, openingFinishes, openingModels, openingPalettes,
} from '../../shared/canvas/opening-3d.js';
import { mountThreeCard } from '../gift-runtime/three-card.js';
import { threeDesignData } from '../gift-runtime/three-data.js';
import { field, node, trapDialog } from './dom.js';

const label = key => message('editor.three.' + key);
const clampAngle = value => Math.round(Math.min(openingAngle.max, Math.max(openingAngle.min, value)));

export function openThreeStudio({ draft, templateId, controlId, assetUrl, signal, dialogs, onApply }) {
  if (signal.aborted) return;
  const lifetime = new AbortController();
  const active = lifetime.signal;
  const listen = { signal: active };
  const defaults = { ...defaultOpening3d(templateId), controlId };
  let settings = draft.opening3d ? { ...draft.opening3d, controlId } : defaults;
  let useCustom = true;
  const data = threeDesignData(draft, settings, assetUrl);
  const choice = (key, values) => node('select', { 'data-three-field': key },
    ...values.map(id => node('option', { value: id }, label(key + '.' + id))));
  const model = choice('model', openingModels);
  const palette = choice('palette', openingPalettes);
  const finish = choice('finish', openingFinishes);
  const angle = node('input', {
    type: 'range', min: openingAngle.min, max: openingAngle.max, step: 1, 'data-three-field': 'angle',
  });
  const angleValue = node('output');
  const sparkles = node('input', { type: 'checkbox', 'data-three-field': 'sparkles' });
  const stage = node('div', { class: 'three-studio__stage' });
  const feedback = node('p', { class: 'three-studio__feedback', role: 'status' }, label('drag'));
  const play = node('button', { type: 'button', 'data-three-action': 'play' }, label('play'));
  const reset = node('button', { type: 'button', 'data-three-action': 'reset' }, label('reset'));
  const closeButton = node('button', { type: 'button', 'data-three-action': 'close' }, label('cancel'));
  const apply = node('button', { type: 'submit', 'data-three-action': 'apply', class: 'three-studio__apply' }, label('apply'));
  const form = node('form', { class: 'three-studio__form' },
    node('div', { class: 'three-studio__body' },
      node('div', { class: 'three-studio__preview' }, stage,
        node('div', { class: 'three-studio__preview-tools' }, feedback, play)),
      node('div', { class: 'three-studio__settings' },
        field(label('model'), model),
        field(label('palette'), palette),
        field(label('finish'), finish),
        field(node('span', { class: 'three-studio__range-label' }, label('angle'), angleValue), angle),
        node('label', { class: 'three-studio__check' }, sparkles, node('span', {}, label('sparkles'))),
      ),
    ),
    node('footer', { class: 'three-studio__actions' }, reset, closeButton, apply),
  );
  const dialog = node('dialog', { class: 'three-studio', 'aria-labelledby': 'three-studio-title' },
    node('h2', { id: 'three-studio-title' }, label('title')),
    form,
  );
  document.body.append(dialog);
  dialogs.add(dialog);
  const close = trapDialog(dialog, () => dialogs.delete(dialog), { signal, lifetime });
  if (active.aborted) return;
  const unavailable = () => {
    play.disabled = true;
    setText(feedback, label('unavailable'));
  };
  const viewport = mountThreeCard(stage, data, active, { observe: true, onContextLoss: unavailable });
  if (!viewport) unavailable();
  const sync = () => {
    model.value = settings.model;
    palette.value = settings.palette;
    finish.value = settings.finish;
    angle.value = settings.angle;
    angleValue.value = settings.angle + '°';
    sparkles.checked = settings.sparkles;
    dialog.dataset.palette = settings.palette;
    dialog.dataset.model = settings.model;
  };
  function update(patch, redraw = true) {
    settings = { ...settings, ...patch };
    useCustom = true;
    sync();
    if (redraw) viewport?.setDesign({ ...data, kind: settings.model, settings });
  }
  for (const control of [model, palette, finish]) {
    control.addEventListener('change', () => update({ [control.dataset.threeField]: control.value }), listen);
  }
  sparkles.addEventListener('change', () => update({ sparkles: sparkles.checked }), listen);
  function rotate(value) {
    update({ angle: clampAngle(value) }, false);
    viewport?.setAngle(settings.angle);
  }
  angle.addEventListener('input', () => rotate(Number(angle.value)), listen);
  let drag = null;
  stage.addEventListener('pointerdown', event => {
    if (!stage.querySelector('canvas') || event.button !== 0 || drag) return;
    drag = { pointer: event.pointerId, x: event.clientX, angle: settings.angle };
    stage.setPointerCapture(event.pointerId);
  }, listen);
  stage.addEventListener('pointermove', event => {
    if (drag?.pointer === event.pointerId) rotate(drag.angle + (event.clientX - drag.x) * .32);
  }, listen);
  stage.addEventListener('lostpointercapture', () => { drag = null; }, listen);
  play.addEventListener('click', () => {
    if (globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) viewport?.seek(1);
    else void viewport?.play(active);
  }, listen);
  reset.addEventListener('click', () => {
    update(defaults);
    useCustom = false;
    viewport?.seek(0);
  }, listen);
  closeButton.addEventListener('click', close, listen);
  form.addEventListener('submit', event => {
    event.preventDefault();
    onApply(useCustom ? settings : null);
    close();
  }, listen);
  sync();
}
