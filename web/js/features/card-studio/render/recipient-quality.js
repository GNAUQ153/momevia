import { cardBackgroundEffect, pageViewCard } from '../../../shared/card-studio/model.js';
import { effectiveOpeningEffect, openingCardPage } from '../../../shared/card-studio/opening-effects.js';

const levels = [
  { name: 'safe', particles: 0, stickers: 0, pixels: 0, dpr: 0, photos: 0, opening: 'instant' },
  { name: 'light', particles: 10, stickers: 1, pixels: 600_000, dpr: 1, photos: 0, opening: 'short' },
  { name: 'balanced', particles: 30, stickers: 3, pixels: 1_200_000, dpr: 1.5, photos: 2, opening: 'compact' },
  { name: 'full', particles: 60, stickers: 6, pixels: 2_200_000, dpr: 2, photos: 3, opening: 'full' },
].map(Object.freeze);
const WINDOW = 2000;

export function recipientRenderCost(design, text) {
  const background = cardBackgroundEffect(design);
  const card = pageViewCard(design, openingCardPage(design));
  const elements = [...card.elements.filter(item => !item.hidden), ...design.envelope.stickers];
  let score = background.kinds.length * 3 + (background.assetId ? 4 : 0);
  for (const element of elements) {
    score += element.type === 'image' ? 3 : element.type === 'sticker' ? 2 : 1;
    if (element.props.curve || element.props.videoAssetId || element.props.photoAssetIds?.length) score += 2;
  }
  for (const surface of [design.envelope, card, design.items.paper?.card]) {
    if (surface?.texture && surface.texture !== 'none') score += 3;
    if (surface?.assetId || surface?.border === 'deckle') score += 2;
  }
  if (effectiveOpeningEffect(design, text) !== 'none') score += 4;
  return score;
}

export function frameWindow(intervals) {
  if (!intervals.length) return { overloaded: false, stable: false, stalled: false };
  const sorted = [...intervals].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(sorted.length * .95) - 1];
  const median = sorted[Math.ceil(sorted.length * .5) - 1];
  const stable30Hz = median >= 32 && median <= 35 && p95 <= median * 1.10;
  return {
    overloaded: p95 > 50 || intervals.filter(interval => interval > 50).length > intervals.length * .2,
    stable: intervals.length >= 24 && (p95 < 25 || stable30Hz),
    stalled: sorted.at(-1) > 500,
  };
}

/** Per public player. A quality change updates decoration in place through onChange. */
export class RecipientQuality {
  #document;
  #window;
  #motion;
  #reduceMotion;
  #beforeReduce = null;
  #connection;
  #forceSafe;
  #failed = false;
  #level = 1;
  #cost = 0;
  #artwork = 0;
  #sceneLoad = 0;
  #frames = [];
  #frame = 0;
  #timer = 0;
  #atBoundary;
  #continuous;
  #until = 0;
  #start = null;
  #last = null;
  #healthy = 0;
  #poor = 0;
  #stalls = 0;
  #promoted = -Infinity;
  #onChange;

  constructor(document, { safe, signal, onChange }) {
    this.#document = document;
    this.#window = document.defaultView;
    this.#motion = this.#window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.#reduceMotion = Boolean(this.#motion?.matches);
    this.#connection = this.#window.navigator.connection;
    this.#forceSafe = safe;
    this.#onChange = onChange;
    if (this.#reduceMotion) this.#beforeReduce = this.#level;
    this.#level = Math.min(this.#level, this.#ceiling());
    const preferences = () => {
      this.#healthy = 0;
      this.#set(Math.min(this.#level, this.#ceiling()));
      this.observe(10_000);
    };
    this.#motion?.addEventListener('change', () => {
      const reduce = this.#motion.matches;
      if (reduce === this.#reduceMotion) return;
      if (reduce) this.#beforeReduce = this.#level;
      this.#reduceMotion = reduce;
      this.#healthy = 0;
      this.#set(Math.min(this.#beforeReduce ?? this.#level, this.#ceiling()));
      if (!reduce) this.#beforeReduce = null;
      this.observe(10_000);
    }, { signal });
    this.#connection?.addEventListener('change', preferences, { signal });
    document.addEventListener('visibilitychange', () => {
      this.#stop();
      this.#onChange(this.budget);
      if (this.visible) this.observe(10_000, this.#atBoundary, this.#continuous);
    }, { signal });
    signal.addEventListener('abort', () => this.#stop(), { once: true });
  }

  get budget() { return levels[this.#level]; }
  // A motion preference alone need not prevent preloading a single still photo.
  get pagePhotos() {
    if (this.#reduceMotion && !this.#forceSafe && !this.#failed && !this.#connection?.saveData
      && this.#beforeReduce > 0 && this.#artwork <= 10_000_000) return 1;
    return this.budget.photos;
  }
  get visible() { return this.#document.visibilityState !== 'hidden'; }

  #ceiling() {
    if (this.#forceSafe || this.#failed || this.#reduceMotion) return 0;
    if (this.#connection?.saveData || this.#artwork > 16_000_000) return 1;
    return this.#artwork > 10_000_000 ? 2 : levels.length - 1;
  }

  #set(level) {
    if (this.#level === level) return;
    this.#level = level;
    this.#onChange(this.budget);
  }

  setCost(cost) { this.#cost = cost; }

  setSceneLoad(pixels, elements, animations) {
    this.#artwork = pixels;
    this.#sceneLoad = elements + animations * 2;
    this.#set(Math.min(this.#level, this.#ceiling()));
  }

  fail() {
    this.#failed = true;
    this.#stop();
    this.#set(0);
  }

  boundary() {
    const now = this.#window.performance.now();
    const required = this.#cost >= 32 || this.#sceneLoad >= 60 ? 10_000 : 8000;
    if (this.#healthy >= required && now - this.#promoted >= 10_000 && this.#level < this.#ceiling()) {
      this.#healthy = 0;
      this.#promoted = now;
      this.#set(this.#level + 1);
    }
  }

  observe(duration, atBoundary, continuous) {
    if (!this.visible || this.#ceiling() === 0) return;
    if (atBoundary) this.#atBoundary = atBoundary;
    if (continuous) this.#continuous = continuous;
    this.#window.clearTimeout(this.#timer);
    this.#timer = 0;
    this.#until = Math.max(this.#until, this.#window.performance.now() + duration);
    if (!this.#frame) this.#frame = this.#window.requestAnimationFrame(this.#sample);
  }

  #sample = now => {
    this.#frame = 0;
    this.#start ??= now;
    if (this.#last !== null) {
      const interval = now - this.#last;
      if (interval > 500) {
        this.#healthy = 0;
        this.#stalls++;
        // A single late startup frame can come from page loading rather than the active scene.
        if (this.#stalls >= 2 || this.#frames.length >= 24) this.#set(0);
      }
      this.#frames.push(interval);
    }
    this.#last = now;
    if (now - this.#start >= WINDOW) {
      const result = frameWindow(this.#frames);
      this.#poor = result.overloaded ? this.#poor + 1 : 0;
      this.#healthy = result.stable ? this.#healthy + now - this.#start : 0;
      if (this.#poor >= 2) {
        this.#set(Math.max(0, this.#level - 1));
        this.#poor = 0;
      }
      if (this.#atBoundary?.()) this.boundary();
      this.#start = now;
      this.#frames = [];
      this.#stalls = 0;
    }
    if (now < this.#until && this.visible && this.#ceiling() > 0 && !this.#frame) {
      this.#frame = this.#window.requestAnimationFrame(this.#sample);
    } else if (!this.#frame) {
      this.#stop(false);
      if (this.visible && this.#ceiling() > 0 && this.#continuous?.()) {
        this.#timer = this.#window.setTimeout(() => {
          if (this.#continuous?.()) this.observe(4400);
        }, 4000);
      }
    }
  };

  #stop(resetHealth = true) {
    if (this.#frame) this.#window.cancelAnimationFrame(this.#frame);
    this.#window.clearTimeout(this.#timer);
    this.#timer = 0;
    this.#frame = 0;
    this.#until = 0;
    this.#start = this.#last = null;
    this.#frames = [];
    this.#poor = 0;
    this.#stalls = 0;
    if (resetHealth) this.#healthy = 0;
  }
}

/** Optional motion must release the opening flow on timeout or route disposal. */
export async function waitForOpeningMotion(motion, timeout, signal) {
  let timer;
  let abort;
  try {
    return await Promise.race([motion, new Promise((resolve, reject) => {
      abort = () => reject(new DOMException('Opening cancelled', 'AbortError'));
      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true });
      timer = globalThis.setTimeout(() => reject(new Error('Opening motion timed out')), timeout);
    })]);
  } finally {
    globalThis.clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
