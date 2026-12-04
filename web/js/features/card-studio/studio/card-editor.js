import { CARD_SIZE } from '../../../shared/card-studio/index.js';
import { transformEngine } from '../../../engines/index.js';
import { CardView } from '../render/card.js';
import { html } from '../render/paint.js';

const round = value => Math.round(value * 10) / 10;

/**
 * Thiệp chính phóng lớn để chỉnh chi tiết: chọn element, kéo/đổi cỡ/xoay bằng Transform Engine (Moveable),
 * nhích bằng phím mũi tên. Vẽ ngay khi kéo, chỉ ghi vào lịch sử một lần khi thả tay.
 */
export class CardEditor {
  #options;
  #view;
  #surround;
  #outline;
  #controls = null;
  #design = null;
  #selection = null;
  #clipboard = null;
  #gesture = null;
  #scale = 1;
  element;

  /**
   * @param {{ signal: AbortSignal, assetUrl: Function, text: Function, placeholder: Function, labels: object,
   *   onSelect: (id: string|null) => void, onChange: (id: string, box: object, label: string) => void,
   *   onDelete: (id: string, reason?: string) => void, onDuplicate: (id: string) => void,
   *   onPaste: (source: object) => void, onEditText: (id: string) => void }} options
   */
  constructor(options) {
    this.#options = options;
    this.#view = new CardView({ assetUrl: options.assetUrl, text: options.text, placeholder: options.placeholder, editing: true, labels: options.labels });
    this.#outline = html('div', 'cs-selection');
    this.#outline.hidden = true;
    this.#surround = html('div', 'cs-editor__surround', this.#view.element);
    this.element = html('div', 'cs-editor', this.#surround);
    this.element.tabIndex = 0;
    this.element.setAttribute('aria-label', options.labels.canvas);
    this.#bind();
    const resize = new ResizeObserver(() => this.fit());
    resize.observe(this.element);
    options.signal.addEventListener('abort', () => resize.disconnect(), { once: true });
    void transformEngine().then(engine => engine.attach({
      container: this.#surround,
      signal: options.signal,
      snap: () => true,
      onStart: mode => this.#start(mode),
      onChange: (mode, box) => this.#paint(box),
      onEnd: changed => this.#end(changed),
    })).then(controls => {
      if (!controls) return;
      if (options.signal.aborted) return controls.dispose();
      this.#controls = controls;
      this.#syncControls();
    }).catch(() => { /* Không tải được tay cầm: vẫn chỉnh được bằng bảng và phím mũi tên. */ });
  }

  get selection() {
    return this.#selection;
  }

  render(design) {
    this.#design = design;
    if (this.#gesture) return;
    this.#view.render(design);
    this.#view.element.querySelector('.cs-card__elements').append(this.#outline);
    if (this.#selection && !design.card.elements.some(element => element.id === this.#selection)) this.#selection = null;
    this.#syncOutline();
    this.fit();
  }

  select(id) {
    this.#selection = id;
    this.#syncOutline();
  }

  handleShortcut(event) {
    if (this.#gesture) return;
    const model = this.#model();
    if (event.ctrlKey || event.metaKey) {
      if (!event.shiftKey) this.#handleCommand(event, model);
      return;
    }
    if (!model) return;
    const step = event.shiftKey ? 10 : 1;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (move && !model.locked) {
      event.preventDefault();
      this.#options.onChange(model.id, { x: round(model.x + move[0]), y: round(model.y + move[1]) }, 'nudge');
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && !model.locked) {
      event.preventDefault();
      this.#options.onDelete(model.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.#options.onSelect(null);
    }
  }

  #handleCommand(event, model) {
    const key = event.key.toLowerCase();
    if (key === 'v' && this.#clipboard) {
      event.preventDefault();
      this.#options.onPaste(this.#clipboard);
    } else if (key === 'd' && model) {
      event.preventDefault();
      this.#options.onDuplicate(model.id);
    } else if (model && (key === 'c' || (key === 'x' && !model.locked))) {
      event.preventDefault();
      this.#clipboard = structuredClone(model);
      if (key === 'x') this.#options.onDelete(model.id, 'cut');
    }
  }

  fit() {
    const box = this.element.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const padding = Math.min(48, box.width * .06);
    this.#scale = Math.max(.1, Math.min((box.width - padding * 2) / CARD_SIZE.width, (box.height - padding * 2) / CARD_SIZE.height));
    this.#view.element.style.transform = `scale(${this.#scale})`;
    this.#surround.style.width = `${CARD_SIZE.width * this.#scale}px`;
    this.#surround.style.height = `${CARD_SIZE.height * this.#scale}px`;
    this.#controls?.update();
    this.#options.onFit?.(this.#scale);
  }

  #model(id = this.#selection) {
    return this.#design?.card.elements.find(element => element.id === id) ?? null;
  }

  #syncOutline() {
    const model = this.#model();
    this.#outline.hidden = !model;
    if (model) {
      this.#view.place(this.#outline, model);
      this.#outline.classList.toggle('is-locked', Boolean(model.locked));
    }
    for (const node of this.#view.element.querySelectorAll('.cs-el'))
      node.classList.toggle('is-selected', node.dataset.elementId === this.#selection);
    this.#syncControls();
  }

  #syncControls() {
    const controls = this.#controls;
    if (!controls || this.#gesture) return;
    const model = this.#model();
    if (!model || model.locked || model.hidden) {
      controls.setTarget(null);
      return;
    }
    const guides = [this.#view.element, ...this.#view.element.querySelectorAll('.cs-el:not(.is-selected):not(.is-hidden)')];
    const keepsShape = model.type === 'sticker' || (model.type === 'image' && ['circle', 'polaroid', 'stamp'].includes(model.props.frame));
    controls.setTarget(this.#outline, {
      resizable: true, rotatable: true, guides,
      box: { x: model.x, y: model.y, width: model.width, height: model.height, rotation: model.rotation },
      ratio: keepsShape ? 'prefer' : 'free',
      min: [16, 12], max: [1600, 1600],
    });
  }

  #start(mode) {
    const model = this.#model();
    if (!model) return false;
    this.#gesture = { id: model.id, mode, box: null, node: this.#view.node(model.id) };
    this.element.classList.add('is-transforming');
    return true;
  }

  #paint(box) {
    const gesture = this.#gesture;
    if (!gesture) return;
    gesture.box = box;
    if (gesture.node) this.#view.place(gesture.node, box);
    this.#view.place(this.#outline, box);
  }

  #end(changed) {
    const gesture = this.#gesture;
    this.#gesture = null;
    this.element.classList.remove('is-transforming');
    if (changed && gesture?.box) {
      const box = gesture.box;
      this.#options.onChange(gesture.id, { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height),
        rotation: Math.round(box.rotation * 10) / 10 }, gesture.mode);
    } else if (this.#design) this.render(this.#design);
  }

  #bind() {
    const signal = this.#options.signal;
    let pending = null;
    this.element.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      if (event.target.closest('button.cs-prize-spin')) { pending = null; return; }
      if (event.target.closest('.moveable-control-box')) return;
      const node = event.target.closest('.cs-el');
      const id = node?.dataset.elementId ?? null;
      if (id !== this.#selection) {
        this.select(id);
        this.#options.onSelect(id);
      }
      pending = id && !this.#model(id)?.locked ? id : null;
    }, { signal });
    // Moveable đọc sự kiện chuột/chạm: chuyển cú nhấn vừa chọn thành thao tác kéo ngay.
    const handOff = event => {
      if (!pending || pending !== this.#selection) return;
      pending = null;
      this.#controls?.dragStart(event);
    };
    this.element.addEventListener('mousedown', handOff, { signal });
    this.element.addEventListener('touchstart', handOff, { signal, passive: true });
    this.element.addEventListener('dblclick', event => {
      const id = event.target.closest('.cs-el--text')?.dataset.elementId;
      if (id) this.#options.onEditText(id);
    }, { signal });
  }
}
