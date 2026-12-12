import { CARD_SIZE } from '../../../shared/card-studio/model.js';
import { INK_LIMITS } from '../../../shared/card-studio/ink.js';
import { inkLayer, inkPath, traceInk } from '../render/ink.js';

function nearStroke(points, x, y, radius) {
  let previousX = points[0];
  let previousY = points[1];
  for (let i = 0; i < points.length; i += 2) {
    const dx = points[i] - previousX;
    const dy = points[i + 1] - previousY;
    const lengthSquared = dx * dx + dy * dy;
    const progress = lengthSquared ? Math.max(0, Math.min(1, ((x - previousX) * dx + (y - previousY) * dy) / lengthSquared)) : 0;
    if (Math.hypot(x - previousX - progress * dx, y - previousY - progress * dy) <= radius) return true;
    previousX = points[i];
    previousY = points[i + 1];
  }
  return false;
}

export class InkEditor {
  #card;
  #surface = inkLayer('cs-card__ink-input');
  #settings;
  #strokes = [];
  #gesture;
  #onChange;
  #onLimit;

  constructor(card, { signal, onChange, onLimit }) {
    this.#card = card;
    this.#onChange = onChange;
    this.#onLimit = onLimit;
    const surface = this.#surface;
    surface.addEventListener('pointerdown', event => this.#start(event), { signal });
    surface.addEventListener('pointermove', event => this.#move(event), { signal });
    surface.addEventListener('pointerup', event => this.#finish(event), { signal });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(type, event => {
        if (event.pointerId === this.#gesture?.pointerId) this.cancel();
      }, { signal });
    }
    signal.addEventListener('abort', () => this.cancel(), { once: true });
  }

  setMode(settings) {
    this.#settings = settings;
    if (settings) this.#card.append(this.#surface);
    else {
      this.cancel();
      this.#surface.remove();
    }
  }

  render(strokes) {
    this.#strokes = strokes;
    if (this.#settings) this.#card.append(this.#surface);
  }

  cancel() {
    if (!this.#gesture) return;
    const { pointerId, paths } = this.#gesture;
    this.#gesture = null;
    for (const path of paths) path.style.removeProperty('visibility');
    this.#surface.replaceChildren();
    if (this.#surface.hasPointerCapture(pointerId)) this.#surface.releasePointerCapture(pointerId);
  }

  #point(event, box) {
    const coordinate = (value, start, size, limit) => Math.round(Math.max(0, Math.min(limit, (value - start) * limit / size)));
    return [coordinate(event.clientX, box.left, box.width, CARD_SIZE.width), coordinate(event.clientY, box.top, box.height, CARD_SIZE.height)];
  }

  #start(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || this.#gesture || !event.isPrimary) return;
    event.preventDefault();
    this.#card.closest('.cs-editor')?.focus({ preventScroll: true });
    const { tool, color, width, opacity } = this.#settings;
    const point = this.#point(event, this.#surface.getBoundingClientRect());
    const remaining = INK_LIMITS.points - this.#strokes.reduce((total, stroke) => total + stroke.points.length / 2, 0);
    const erasing = tool === 'eraser';
    if (!erasing && (remaining < 1 || this.#strokes.length >= INK_LIMITS.strokes)) {
      this.#onLimit();
      return;
    }
    const stroke = erasing ? null : { tool, color, width, opacity, points: [...point] };
    const path = stroke && inkPath(stroke);
    this.#gesture = { pointerId: event.pointerId, paths: [...(this.#card.querySelector('.cs-card__ink')?.children ?? [])],
      erased: new Set(), stroke, path, remaining, point };
    this.#surface.setPointerCapture(event.pointerId);
    if (path) this.#surface.append(path);
    else this.#erase(...point);
  }

  #erase(x, y) {
    const { erased, paths } = this.#gesture;
    for (const [index, stroke] of this.#strokes.entries()) {
      if (erased.has(index) || !nearStroke(stroke.points, x, y, 8 + stroke.width / 2)) continue;
      erased.add(index);
      paths[index].style.visibility = 'hidden';
    }
  }

  #move(event, final = false) {
    const gesture = this.#gesture;
    if (event.pointerId !== gesture?.pointerId) return;
    const events = event.getCoalescedEvents?.();
    const box = this.#surface.getBoundingClientRect();
    const before = gesture.stroke?.points.length;
    for (const sample of events?.length ? events : [event]) {
      const [x, y] = this.#point(sample, box);
      const [previousX, previousY] = gesture.point;
      const distance = Math.hypot(x - previousX, y - previousY);
      if (!distance || (distance < 2 && !final)) continue;
      if (gesture.stroke) {
        if (gesture.stroke.points.length >= gesture.remaining * 2) continue;
        gesture.stroke.points.push(x, y);
      } else {
        const steps = Math.ceil(distance / 8);
        for (let i = 1; i <= steps; i++) this.#erase(previousX + (x - previousX) * i / steps, previousY + (y - previousY) * i / steps);
      }
      gesture.point = [x, y];
    }
    if (gesture.stroke && gesture.stroke.points.length !== before) traceInk(gesture.path, gesture.stroke.points);
  }

  #finish(event) {
    const gesture = this.#gesture;
    if (event.pointerId !== gesture?.pointerId) return;
    this.#move(event, true);
    const { stroke, erased } = gesture;
    this.cancel();
    if (stroke) this.#onChange([...this.#strokes, stroke], 'draw');
    else if (erased.size) this.#onChange(this.#strokes.filter((_, index) => !erased.has(index)), 'erase');
  }
}
