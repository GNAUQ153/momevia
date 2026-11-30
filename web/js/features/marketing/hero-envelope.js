import { message, setAttr, setText, t } from '../../core/i18n.js';
import { originalDefinition } from '../../shared/canvas/originals-data.js';
import { templateValue } from '../catalog/template-copy.js';
import { marketingConnection, marketingDataSaverEnabled } from './motion-preferences.js';

const paper = [
  { base: '#285449', lid: '#467566', fold: '#376459', wax: '#a44367', shape: 'point' },
  { base: '#a24c68', lid: '#c1748b', fold: '#b55d79', wax: '#773347', shape: 'round' },
  { base: '#273c61', lid: '#456089', fold: '#344f77', wax: '#986c35', shape: 'point' },
  { base: '#815039', lid: '#a77552', fold: '#9a6747', wax: '#794131', shape: 'round' },
  { base: '#70608a', lid: '#9787af', fold: '#82719f', wax: '#883f61', shape: 'round' },
];
const knownTemplates = ['snowglobe-countdown', 'candle-wish-box', 'tassel-lift', 'coffee-catchup', 'sealed-garden'];
const initialAngle = 0;

function profileFor(template) {
  const known = knownTemplates.indexOf(template.id);
  const index = known >= 0 ? known : Array.from(template.id).reduce((sum, char) => sum + char.codePointAt(0), 0) % paper.length;
  return paper[index];
}

export function mountHeroEnvelope(root, { signal }) {
  const stage = root.querySelector('[data-hero-envelope]');
  const surface = stage.querySelector('[data-envelope-toggle]');
  const flip = stage.querySelector('[data-envelope-flip]');
  const guide = stage.querySelector('[data-envelope-guide]');
  const canvasHost = stage.querySelector('[data-envelope-three]');
  const title = stage.querySelector('[data-envelope-title]');
  const sender = stage.querySelector('[data-envelope-sender]');
  const addressTitle = stage.querySelector('[data-envelope-address-title]');
  const status = stage.querySelector('[data-envelope-status]');
  const doc = stage.ownerDocument;
  const view = doc.defaultView;
  const desktop = view.matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  const reducedData = view.matchMedia('(prefers-reduced-data: reduce)');
  const connection = marketingConnection(view.navigator);
  let near = false;
  let opened = false;
  let loading = false;
  let unavailable = false;
  let angle = initialAngle;
  let model, playback, cancelIdle, frame, gesture, design, activeId, copy;
  let dragged = false;

  function canRender() {
    return !signal.aborted && !unavailable && near && !doc.hidden && !reduced.matches &&
      view.WebGL2RenderingContext &&
      !marketingDataSaverEnabled({ reducedData: reducedData.matches, saveData: connection?.saveData });
  }

  function discardModel() {
    playback?.abort();
    model?.dispose();
    model = undefined;
    delete stage.dataset.envelopeRenderer;
  }

  async function loadModel() {
    if (!design || !canRender() || loading || model) return;
    loading = true;
    try {
      const { mountThreeCard } = await import('../gift-runtime/three-card.js');
      if (!canRender()) return;
      model = mountThreeCard(canvasHost, design, signal, {
        observe: true,
        onContextLoss() {
          unavailable = true;
          discardModel();
        },
      });
      if (model) {
        model.setAngle(angle);
        model.seek(opened ? 1 : 0);
        stage.dataset.envelopeRenderer = 'three';
      } else unavailable = true;
    } catch {
      unavailable = true;
      discardModel();
    } finally {
      loading = false;
    }
  }

  // CSS hiển thị ngay. Chỉ tự tải WebGL trên máy tính khi người dùng sắp nhìn thấy phong bì.
  function schedule() {
    cancelIdle?.();
    cancelIdle = undefined;
    if (!canRender()) {
      discardModel();
      return;
    }
    if (!desktop.matches || model || loading) return;
    if (view.requestIdleCallback) {
      const id = view.requestIdleCallback(loadModel, { timeout: 1800 });
      cancelIdle = () => view.cancelIdleCallback(id);
    } else {
      const id = view.setTimeout(loadModel, 240);
      cancelIdle = () => view.clearTimeout(id);
    }
  }

  function setAngle(value) {
    angle = value;
    stage.style.setProperty('--envelope-angle', value + 'deg');
    model?.setAngle(value);
  }

  function signalState() {
    stage.dispatchEvent(new view.Event('hero-envelope:state', { bubbles: true }));
  }

  function refreshLabel() {
    const senderSide = stage.dataset.envelopeFace === 'sender';
    const labelKey = opened ? 'close' : senderSide ? 'turnToOpen' : 'open';
    const guideKey = opened ? 'read' : senderSide ? 'turnToOpen' : reduced.matches ? 'tap' : 'tapOrDrag';
    setAttr(surface, 'aria-label', message('home.envelope.' + labelKey));
    setText(guide, message('home.envelope.' + guideKey));
  }

  function announceFace() {
    if (copy) {
      const key = stage.dataset.envelopeFace === 'sender' ? 'senderStatus' : 'sealStatus';
      setText(status, message('home.envelope.' + key, copy));
    }
  }

  function settle(target) {
    setAngle(target % 360);
    stage.dataset.envelopeFace = angle === 0 ? 'seal' : 'sender';
    stage.removeAttribute('data-envelope-engaged');
    refreshLabel();
    announceFace();
    signalState();
  }

  function turnTo(target) {
    view.cancelAnimationFrame(frame);
    if (reduced.matches || Math.abs(target - angle) < 1) {
      settle(target);
      return;
    }
    const origin = angle;
    let start;
    stage.setAttribute('data-envelope-engaged', '');
    signalState();
    function draw(time) {
      start ??= time;
      const progress = Math.min(1, (time - start) / 490);
      if (progress === 1 || reduced.matches) settle(target);
      else {
        setAngle(origin + (target - origin) * (1 - (1 - progress) ** 3));
        frame = view.requestAnimationFrame(draw);
      }
    }
    frame = view.requestAnimationFrame(draw);
  }

  function setOpen(value) {
    opened = value;
    stage.dataset.envelopeOpen = String(opened);
    surface.setAttribute('aria-expanded', String(opened));
    refreshLabel();
    playback?.abort();
    if (model && opened) {
      const active = new AbortController();
      playback = active;
      void model.play(active.signal).then(completed => {
        if (!completed && playback === active && !active.signal.aborted) {
          unavailable = true;
          discardModel();
        }
      });
    } else if (model) model.seek(0);
    signalState();
  }

  function toggleEnvelope() {
    if (stage.hasAttribute('data-envelope-engaged')) return;
    if (stage.dataset.envelopeFace === 'sender') turnTo(angle + 180);
    else setOpen(!opened);
    if (desktop.matches) void loadModel();
  }

  function setTemplate(template, previous, next) {
    stage.toggleAttribute('data-envelope-single', previous.id === template.id);
    stage.style.setProperty('--envelope-previous', profileFor(previous).lid);
    stage.style.setProperty('--envelope-next', profileFor(next).lid);
    const nextTitle = t('home.envelope.sample', { title: templateValue(template, 'title') });
    const nextSender = t(originalDefinition(template.id) ? 'originals.sampleSender' : 'templates.preview.sender');
    const changed = template.id !== activeId;
    if (!changed && copy?.title === nextTitle && copy.sender === nextSender) return;
    const hasPrevious = Boolean(activeId);
    activeId = template.id;
    copy = { title: nextTitle, sender: nextSender };
    const color = profileFor(template);
    stage.dataset.envelopeTemplate = activeId;
    stage.dataset.envelopeShape = color.shape;
    for (const key of ['base', 'lid', 'fold', 'wax']) stage.style.setProperty('--envelope-' + key, color[key]);
    setText(title, nextTitle);
    setText(sender, nextSender);
    setText(addressTitle, nextTitle);
    if (changed) {
      if (gesture) {
        const { id } = gesture;
        gesture = undefined;
        if (surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
      }
      view.cancelAnimationFrame(frame);
      if (opened) setOpen(false);
      setAngle(initialAngle);
      stage.dataset.envelopeFace = 'seal';
      stage.removeAttribute('data-envelope-engaged');
      refreshLabel();
    }
    design = {
      kind: 'wedding',
      envelopeOnly: true,
      envelopeStyle: color,
      address: { ...copy, label: t('common.roles.sender') },
      settings: { palette: 'evergreen', finish: 'paper', angle, sparkles: false },
    };
    model?.setDesign(design);
    if (hasPrevious && (changed ? !desktop.matches || stage.contains(doc.activeElement) : true)) announceFace();
    schedule();
  }

  flip.addEventListener('click', () => {
    if (stage.hasAttribute('data-envelope-engaged')) return;
    if (opened) setOpen(false);
    turnTo(angle + 180);
    if (desktop.matches) void loadModel();
  }, { signal });

  surface.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || opened || stage.hasAttribute('data-envelope-engaged')) return;
    view.cancelAnimationFrame(frame);
    gesture = { id: event.pointerId, start: event.clientX, angle };
    dragged = false;
    surface.setPointerCapture(event.pointerId);
    stage.setAttribute('data-envelope-engaged', '');
    signalState();
  }, { signal });
  surface.addEventListener('pointermove', event => {
    if (event.pointerId !== gesture?.id) return;
    const distance = event.clientX - gesture.start;
    if (Math.abs(distance) > 5) dragged = true;
    if (dragged) {
      if (!reduced.matches) setAngle(gesture.angle + distance * 2);
      // Trên thiết bị cảm ứng, tải Three.js khi người dùng thực sự kéo phong bì.
      void loadModel();
    }
  }, { signal });
  function finishPointer(event) {
    if (event.pointerId !== gesture?.id) return;
    const origin = gesture.angle;
    gesture = undefined;
    if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
    if (!dragged) {
      stage.removeAttribute('data-envelope-engaged');
      signalState();
      return;
    }
    const target = reduced.matches ? origin + 180 : angle;
    turnTo(180 * Math.round(target / 180));
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface.addEventListener(event, finishPointer, { signal });
  }
  surface.addEventListener('click', event => {
    if (!dragged || event.detail === 0) toggleEnvelope();
    dragged = false;
  }, { signal });

  const observer = new view.IntersectionObserver(entries => {
    near = entries[0]?.isIntersecting === true;
    schedule();
  }, { rootMargin: '100px' });
  observer.observe(stage);
  doc.addEventListener('visibilitychange', schedule, { signal });
  reduced.addEventListener('change', refreshLabel, { signal });
  for (const preference of [desktop, reduced, reducedData, connection]) {
    preference?.addEventListener?.('change', schedule, { signal });
  }
  signal.addEventListener('abort', () => {
    view.cancelAnimationFrame(frame);
    cancelIdle?.();
    observer.disconnect();
    discardModel();
  }, { once: true });
  return { setTemplate };
}
