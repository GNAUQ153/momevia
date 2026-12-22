import { CARD_SIZE } from '../../../../shared/card-studio/model.js';
import { INK_LIMITS } from '../../../../shared/card-studio/ink.js';
import { inkData, inkLayer, inkPath, traceInk } from '../../render/paper/ink.js';
import { svg } from '../../render/paint.js';
import { clipToPaper, createEraser } from './ink-geometry.js';

const inside = ([x, y]) => x >= 0 && x <= CARD_SIZE.width && y >= 0 && y <= CARD_SIZE.height;
const pointCount = strokes => strokes.reduce((count, stroke) => count + stroke.points.length / 2, 0);

export class InkEditor {
  #card;
  #surface = inkLayer('cs-card__ink-input');
  #cursor = svg('circle', { class: 'cs-ink-cursor', 'vector-effect': 'non-scaling-stroke' });
  #settings;
  #strokes = [];
  #gesture;
  #onChange;
  #onLimit;
  #touches = new Map();

  constructor(card, { signal, onChange, onLimit }) {
    this.#card = card;
    this.#onChange = onChange;
    this.#onLimit = onLimit;
    const surface = this.#surface;
    surface.addEventListener('pointerdown', event => this.#start(event), { signal });
    surface.addEventListener('pointermove', event => {
      if (this.#settings?.tool === 'eraser' && event.isPrimary && this.#touches.size < 2) this.#showEraser(event);
      this.#move(event);
    }, { signal });
    surface.addEventListener('pointerleave', () => this.#cursor.remove(), { signal });
    surface.addEventListener('pointerup', event => this.#finish(event), { signal });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(type, event => {
        if (event.pointerId === this.#gesture?.pointerId) this.cancel();
      }, { signal });
    }
    signal.addEventListener('abort', () => this.cancel(), { once: true });
  }

  // Hai ngón di chuyển giấy. Hủy cả phần nét tạm của ngón đầu tiên, kể cả
  // khi người dùng nhấc một ngón trước. Không can thiệp chuột hay bút cảm ứng.
  bindPan(editor, signal) {
    const touches = this.#touches;
    const options = { capture: true, signal };
    editor.addEventListener('pointerdown', event => {
      if (!this.#settings || event.pointerType !== 'touch') return;
      touches.set(event.pointerId, [event.clientX, event.clientY]);
      if (touches.size < 2) return;
      if (this.#gesture && touches.has(this.#gesture.pointerId)) this.cancel();
      event.preventDefault();
      event.stopPropagation();
      for (const id of touches.keys()) editor.setPointerCapture(id);
    }, options);
    editor.addEventListener('pointermove', event => {
      const before = touches.get(event.pointerId);
      if (!before) return;
      touches.set(event.pointerId, [event.clientX, event.clientY]);
      if (touches.size < 2) return;
      editor.scrollBy((before[0] - event.clientX) / touches.size, (before[1] - event.clientY) / touches.size);
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      editor.addEventListener(type, event => {
        if (type !== 'lostpointercapture' || event.target === editor) touches.delete(event.pointerId);
      }, options);
    }
  }

  setMode(settings) {
    this.#settings = settings;
    if (settings) this.#card.append(this.#surface);
    else {
      this.#touches.clear();
      this.cancel();
      this.#surface.remove();
    }
  }

  render(strokes) {
    this.#strokes = strokes;
    if (this.#settings) this.#card.append(this.#surface);
  }

  cancel() {
    const gesture = this.#gesture;
    if (!gesture) return;
    this.#gesture = null;
    for (const [index, original] of gesture.originals) gesture.paths[index].setAttribute('d', original);
    this.#surface.replaceChildren();
    if (this.#surface.hasPointerCapture(gesture.pointerId)) this.#surface.releasePointerCapture(gesture.pointerId);
  }

  #point(event, box) {
    return [Math.round((event.clientX - box.left) * CARD_SIZE.width / box.width),
      Math.round((event.clientY - box.top) * CARD_SIZE.height / box.height)];
  }

  #showEraser(event) {
    const [x, y] = this.#point(event, this.#surface.getBoundingClientRect());
    this.#cursor.setAttribute('cx', x);
    this.#cursor.setAttribute('cy', y);
    this.#cursor.setAttribute('r', this.#settings.eraseSize / 2);
    if (!this.#cursor.parentNode) this.#surface.append(this.#cursor);
  }

  #start(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || this.#gesture || !event.isPrimary) return;
    event.preventDefault();
    this.#card.closest('.cs-editor')?.focus({ preventScroll: true });
    const { tool, color, width, opacity, eraseSize, eraseMode } = this.#settings;
    const point = this.#point(event, this.#surface.getBoundingClientRect());
    const remaining = INK_LIMITS.points - pointCount(this.#strokes);
    const erasing = tool === 'eraser';
    if (!erasing && (remaining < 1 || this.#strokes.length >= INK_LIMITS.strokes)) {
      this.#onLimit();
      return;
    }
    const eraser = erasing ? createEraser(this.#strokes, eraseSize / 2, eraseMode === 'stroke') : null;
    const gesture = this.#gesture = { pointerId: event.pointerId, point, eraser, remaining,
      style: { tool, color, width, opacity }, added: [], originals: new Map(),
      paths: [...(this.#card.querySelector('.cs-card__ink')?.children ?? [])] };
    this.#surface.setPointerCapture(event.pointerId);
    if (eraser) {
      this.#showEraser(event);
      this.#previewErasure(gesture, eraser.move(point, point));
    } else {
      this.#cursor.remove();
      this.#beginPart(gesture, point);
    }
  }

  #beginPart(gesture, point) {
    if (!gesture.remaining || this.#strokes.length + gesture.added.length >= INK_LIMITS.strokes) {
      gesture.truncated = true;
      return;
    }
    const stroke = { ...gesture.style, points: [...point] };
    gesture.added.push(stroke);
    gesture.remaining--;
    this.#surface.append(inkPath(stroke));
  }

  #previewErasure(gesture, dirty) {
    for (const index of dirty) {
      const path = gesture.paths[index];
      if (!gesture.originals.has(index)) gesture.originals.set(index, path.getAttribute('d'));
      path.setAttribute('d', gesture.eraser.parts(index).map(inkData).join(''));
    }
  }

  #move(event, final = false) {
    const gesture = this.#gesture;
    if (event.pointerId !== gesture?.pointerId) return;
    const events = event.getCoalescedEvents?.();
    const box = this.#surface.getBoundingClientRect();
    const dirty = new Set();
    for (const sample of events?.length ? events : [event]) {
      const next = this.#point(sample, box);
      const previous = gesture.point;
      const distance = Math.hypot(next[0] - previous[0], next[1] - previous[1]);
      if (!distance || (distance < 2 && !final && inside(next) === inside(previous))) continue;
      gesture.point = next;
      const segment = clipToPaper(previous, next, CARD_SIZE);
      if (!segment) continue;
      const [start, end] = segment;
      if (gesture.eraser) {
        for (const i of gesture.eraser.move(start, end)) dirty.add(i);
        continue;
      }
      if (!inside(previous)) this.#beginPart(gesture, start);
      if (gesture.truncated || (start[0] === end[0] && start[1] === end[1])) continue;
      if (!gesture.remaining) {
        gesture.truncated = true;
        continue;
      }
      const { points } = gesture.added.at(-1);
      points.push(...end);
      gesture.remaining--;
      dirty.add(gesture.added.length - 1);
    }
    if (gesture.eraser) this.#previewErasure(gesture, dirty);
    else for (const index of dirty) {
      traceInk(this.#surface.children[index], gesture.added[index].points);
    }
  }

  #finish(event) {
    const gesture = this.#gesture;
    if (event.pointerId !== gesture?.pointerId) return;
    this.#move(event, true);
    this.cancel();
    if (gesture.eraser) {
      const result = gesture.eraser.result();
      if (!result) return;
      if (result.length > INK_LIMITS.strokes || pointCount(result) > INK_LIMITS.points) {
        this.#onLimit('split');
        return;
      }
      this.#onChange(result, 'erase');
    } else {
      this.#onChange([...this.#strokes, ...gesture.added], 'draw');
      if (gesture.truncated) this.#onLimit();
    }
  }
}
