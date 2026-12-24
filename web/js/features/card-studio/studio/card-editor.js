import { CARD_SIZE } from '../../../shared/card-studio/index.js';
import { paperGeometry } from '../render/paper/paper-shape.js';
import { transformEngine } from '../../../engines/index.js';
import { CardView } from '../render/card.js';
import { CARD_TRANSITION_EASING, cardPose, cardTransitionOrigin } from '../render/card-transition.js';
import { html } from '../render/paint.js';
import { elementBounds, overlaps, unionBounds } from './editing/selection-geometry.js';
import { containUtility } from '../../../shared/card-studio/layout/utility-layout.js';
import { selectionActions } from './editing/selection-actions.js';
import { InkEditor } from './editing/ink-editor.js';

const round = value => Math.round(value * 10) / 10;
const DRAG_SLOP = 4;
const DOUBLE_TAP_MS = 450;
const LAYER_CLIPBOARD_TYPE = 'application/x-momevia-layers';

function movableUtilityBounds(models) {
  const utilities = models.filter(el => el.type === 'utility');
  return utilities.length ? unionBounds(utilities) : null;
}

function limitMove(bounds, dx, dy) {
  if (!bounds) return [dx, dy];
  return [
    Math.max(-bounds.x, Math.min(dx, CARD_SIZE.width - bounds.x - bounds.width)),
    Math.max(-bounds.y, Math.min(dy, CARD_SIZE.height - bounds.y - bounds.height)),
  ];
}

/**
 * Thiệp chính phóng lớn để chỉnh chi tiết: chọn element, kéo/đổi cỡ/xoay bằng Transform Engine (Moveable),
 * nhích bằng phím mũi tên. Vẽ ngay khi kéo, chỉ ghi vào lịch sử một lần khi thả tay.
 * Chọn nhiều: giữ Shift/Ctrl (hoặc bật Chọn nhiều trên màn cảm ứng) rồi nhấn từng phần tử, hoặc kéo khung trên nền thiệp.
 * Phần tử cùng nhóm luôn được chọn cùng nhau; nhấn lại (không kéo) vào một phần tử trong vùng chọn để chỉnh riêng nó.
 */
export class CardEditor {
  #options;
  #view;
  #ink;
  #surround;
  #outline;
  #actions;
  #marquee;
  #controls = null;
  #design = null;
  #ids = [];
  #multiMode = false;
  #clipboard = null;
  #gesture = null;
  // Đang gõ chữ ngay trên thiệp: { id, node, abort }.
  #editing = null;
  #scale = 1;
  #zoom = 1;
  #base = 0;
  #fill = 1;
  #entrance = null;
  element;

  /**
   * @param {{ signal: AbortSignal, assetUrl: Function, text: Function, placeholder: Function, labels: object,
   *   onSelect: (id: string|null, ids: string[]) => void, onChange: (id: string, box: object, label: string) => void,
   *   onMove: (changes: {id: string, x: number, y: number}[], label: string) => void,
   *   onDelete: (ids: string[], reason?: string) => void, onDuplicate: (ids: string[]) => void,
   *   onPaste: (sources: object[]) => void, onGroup: (ids: string[]) => void, onUngroup: (ids: string[]) => void,
   *   onEditText: (id: string) => void, onFit?: (scale: number) => void,
   *   onDropFiles?: (id: string, files: File[], type: string) => void,
   *   onClearFrame?: (id: string, assetId: string, type: string) => void,
   *   onPickFrame?: (id: string) => void, onFormat?: (id: string, patch: object, key: string) => void,
   *   inlineText?: (model: object) => ({ value: string, max: number, multiline: boolean, write: (value: string) => void }) | null }} options
   * Khung nhận ảnh gồm phần tử Khung ảnh (type 'image') và sticker khung có ô ảnh (type 'sticker').
   * inlineText cho biết đoạn chữ nào gõ thẳng trên thiệp được (null: chỉ sửa ở bảng, ví dụ chữ uốn cong, ngày giờ sự kiện).
   */
  constructor(options) {
    this.#options = options;
    this.#view = new CardView({ assetUrl: options.assetUrl, text: options.text, placeholder: options.placeholder, editing: true, labels: options.labels });
    this.#ink = new InkEditor(this.#view.element, { signal: options.signal, onChange: options.onInkChange, onLimit: options.onInkLimit });
    this.#outline = html('div', 'cs-selection');
    this.#outline.hidden = true;
    this.#marquee = html('div', 'cs-marquee');
    this.#marquee.hidden = true;
    this.#surround = html('div', 'cs-editor__surround', this.#view.element);
    this.element = html('div', 'cs-editor', this.#surround);
    this.#ink.bindPan(this.element, options.signal);
    this.element.tabIndex = 0;
    this.element.setAttribute('aria-label', options.labels.canvas);
    this.#actions = selectionActions(this.element, this.#outline, options, () => this.#models(), () => this.#design.card.elements,
      id => this.#isFrame(id));
    this.#bind();
    const resize = new ResizeObserver(() => this.fit());
    resize.observe(this.element);
    options.signal.addEventListener('abort', () => {
      resize.disconnect();
      this.cancelEntrance();
    }, { once: true });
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

  /** Phần tử đang chọn khi chỉ chọn một; null khi chưa chọn hoặc đang chọn nhiều. */
  get selection() {
    return this.#ids.length === 1 ? this.#ids[0] : null;
  }

  get selected() {
    return [...this.#ids];
  }

  render(design) {
    this.#design = design;
    // Đang kéo hoặc đang gõ chữ trên thiệp: giữ nguyên khung đang thao tác, vẽ lại khi xong.
    if (this.#gesture || this.#editing) return;
    this.#ink.cancel();
    this.#view.render(design);
    this.#ink.render(design.card.ink ?? []);
    this.#view.element.querySelector('.cs-card__elements').append(this.#outline, this.#marquee);
    const ids = new Set(design.card.elements.map(element => element.id));
    if (this.#ids.some(id => !ids.has(id))) this.#ids = this.#ids.filter(id => ids.has(id));
    this.#syncOutline();
    this.fit();
  }

  setInkMode(settings) {
    this.element.toggleAttribute('data-ink-active', Boolean(settings));
    this.#ink.setMode(settings);
  }

  /** Chọn một phần tử (mã), nhiều phần tử (mảng mã) hoặc bỏ chọn (null). Không báo lại cho Studio. */
  select(ids) {
    this.#actions.dismiss();
    this.#ids = Array.isArray(ids) ? [...new Set(ids)] : ids ? [ids] : [];
    if (this.#editing && !this.#ids.includes(this.#editing.id)) this.#finishText(false);
    this.#syncOutline();
  }

  /** Đang gõ chữ ngay trên thiệp. */
  get editingText() {
    return Boolean(this.#editing);
  }

  /**
   * Gõ chữ ngay trên thiệp (nhấp đúp hoặc Enter khi đang chọn đoạn chữ). Esc, Ctrl/⌘+Enter, Enter ở chữ một dòng
   * hoặc nhấp ra ngoài là xong. Trả về false khi đoạn chữ chỉ sửa được ở bảng (Studio sẽ đưa con trỏ về ô nhập).
   */
  editText(id) {
    if (this.#editing) return this.#editing.id === id;
    const [model] = this.#models([id]);
    const source = model?.type === 'text' && !model.locked && !model.hidden && !model.props.curve ? this.#options.inlineText?.(model) : null;
    if (!source) return false;
    this.#choose([id]);
    const box = this.#view.node(id)?.querySelector('.cs-el__text');
    if (!box) return false;
    const field = html('div', 'cs-el__edit', source.value);
    field.contentEditable = 'plaintext-only';
    if (field.contentEditable !== 'plaintext-only') field.contentEditable = 'true';
    field.spellcheck = false;
    field.setAttribute('role', 'textbox');
    field.setAttribute('aria-multiline', String(source.multiline));
    field.setAttribute('aria-label', this.#options.labels.editText ?? '');
    box.classList.remove('is-placeholder');
    box.replaceChildren(field);
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, this.#options.signal]);
    this.#editing = { id, node: box, abort };
    this.element.classList.add('is-text-editing');
    this.#syncControls();
    this.#actions.refresh();
    const read = () => {
      let value = field.innerText.replace(/\r/g, '');
      // Trình duyệt thêm một dòng trống ảo ở cuối khi vừa xuống dòng.
      if (value.endsWith('\n') && !field.textContent.endsWith('\n')) value = value.slice(0, -1);
      return source.multiline ? value : value.replace(/\n+/g, ' ');
    };
    let last = source.value;
    field.addEventListener('input', () => {
      let value = read();
      if (value.length > source.max) {
        value = value.slice(0, source.max);
        field.textContent = value;
        globalThis.getSelection()?.selectAllChildren(field);
        globalThis.getSelection()?.collapseToEnd();
      }
      if (value === last) return;
      last = value;
      source.write(value);
    }, { signal });
    // Dán chỉ lấy chữ thuần, không mang định dạng từ trang khác vào.
    field.addEventListener('paste', event => {
      const text = event.clipboardData?.getData('text/plain');
      if (text == null) return;
      event.preventDefault();
      document.execCommand('insertText', false, source.multiline ? text : text.replace(/\s*\n\s*/g, ' '));
    }, { signal });
    field.addEventListener('keydown', event => {
      if (event.isComposing) return;
      const done = event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey || !source.multiline));
      if (!done) return;
      event.preventDefault();
      event.stopPropagation();
      this.#finishText(true);
    }, { signal });
    field.addEventListener('blur', () => this.#finishText(false), { signal });
    field.focus({ preventScroll: true });
    globalThis.getSelection()?.selectAllChildren(field);
    return true;
  }

  #finishText(keepFocus) {
    const editing = this.#editing;
    if (!editing) return;
    this.#editing = null;
    editing.abort.abort();
    this.element.classList.remove('is-text-editing');
    if (this.#design) this.render(this.#design);
    if (keepFocus) this.element.focus({ preventScroll: true });
  }

  /** Màn cảm ứng không có phím Shift: bật để mỗi lần chạm thêm/bớt phần tử khỏi vùng chọn. */
  setMultiMode(on) {
    this.#multiMode = Boolean(on);
    this.element.toggleAttribute('data-multi-mode', this.#multiMode);
  }

  handleShortcut(event) {
    if (this.#gesture) return;
    const models = this.#models();
    if (event.ctrlKey || event.metaKey) {
      this.#handleCommand(event, models);
      return;
    }
    if (!models.length) return;
    const step = event.shiftKey ? 10 : 1;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    const locked = models.some(model => model.locked);
    if (move && !locked) {
      event.preventDefault();
      if (models.length === 1) {
        const [model] = models;
        this.#options.onChange(model.id, { x: round(model.x + move[0]), y: round(model.y + move[1]) }, 'nudge');
      } else {
        const [dx, dy] = limitMove(movableUtilityBounds(models), ...move);
        this.#options.onMove(models.map(model => ({ id: model.id, x: round(model.x + dx), y: round(model.y + dy) })), 'nudge');
      }
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && !locked) {
      event.preventDefault();
      // Khung ảnh đang có ảnh/video: lần nhấn đầu chỉ gỡ ảnh để khung trở về ô chờ; nhấn lần nữa mới xoá khung.
      const media = models.length === 1 && this.#frameMedia(models[0]);
      if (media && this.#options.onClearFrame) this.#options.onClearFrame(models[0].id, media, models[0].type);
      else this.#options.onDelete(models.map(model => model.id));
    } else if (event.key === 'Enter' && event.target === this.element && models.length === 1 && models[0].type === 'text' && !locked) {
      // Enter khi đang chọn một đoạn chữ (focus ở canvas, không phải một nút): gõ ngay trên thiệp như nhấp đúp.
      event.preventDefault();
      this.#options.onEditText(models[0].id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.#choose([]);
    }
  }

  handleClipboard(event) {
    const clipboard = event.clipboardData;
    if (!clipboard || this.#gesture) return false;
    if (event.type === 'paste') {
      if (!this.#clipboard || clipboard.getData(LAYER_CLIPBOARD_TYPE) !== this.#clipboard.token) return false;
      event.preventDefault();
      this.#options.onPaste(structuredClone(this.#clipboard.models));
      return true;
    }
    const models = this.#models();
    if (!models.length || (event.type === 'cut' && models.some(model => model.locked))) return false;
    event.preventDefault();
    const token = globalThis.crypto.randomUUID();
    this.#clipboard = { token, models: structuredClone(models) };
    clipboard.setData(LAYER_CLIPBOARD_TYPE, token);
    const words = models.map(model => model.props?.text).filter(text => typeof text === 'string' && text).join('\n');
    if (words) clipboard.setData('text/plain', words);
    if (event.type === 'cut') this.#options.onDelete(models.map(model => model.id), 'cut');
    return true;
  }

  #handleCommand(event, models) {
    const key = event.key.toLowerCase();
    const ids = models.map(model => model.id);
    if (event.shiftKey) {
      if (key === 'g' && models.some(model => model.group)) {
        event.preventDefault();
        this.#options.onUngroup(ids);
      }
      return;
    }
    if (key === 'a' && this.#design) {
      event.preventDefault();
      this.#choose(this.#design.card.elements.filter(model => !model.locked && !model.hidden).map(model => model.id));
    } else if (key === 'g' && models.length > 1) {
      event.preventDefault();
      this.#options.onGroup(ids);
    } else if (key === 'd' && models.length) {
      event.preventDefault();
      this.#options.onDuplicate(ids);
    }
  }

  /** Tỉ lệ thiệp khi vừa khung so với cỡ thật (0 khi chưa đo được). */
  get fitScale() {
    return this.#base;
  }

  /** Mức thu phóng (so với vừa khung) để thiệp phủ kín khung theo cạnh còn lại. */
  get fillZoom() {
    return this.#fill;
  }

  /** Thu phóng so với cỡ vừa khung (1 = vừa khung). Thiệp lớn hơn khung thì khung cuộn được. */
  setZoom(zoom) {
    this.cancelEntrance();
    this.#zoom = zoom;
    this.fit();
  }

  cancelEntrance() {
    this.#entrance?.cancel();
    this.#entrance = null;
  }

  visibleCardPose() { return cardPose(this.#surround); }

  showFrom(source) {
    this.cancelEntrance();
    if (!source || globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = cardTransitionOrigin(source, this.#surround.getBoundingClientRect());
    if (!from) return;
    const animation = this.#surround.animate([{ transform: from }, { transform: 'none' }],
      { duration: 340, easing: CARD_TRANSITION_EASING, fill: 'backwards' });
    this.#entrance = animation;
    animation.onfinish = animation.oncancel = () => {
      if (this.#entrance === animation) this.#entrance = null;
    };
  }

  fit() {
    const box = this.element.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const padding = Math.min(48, box.width * .06);
    const across = (box.width - padding * 2) / CARD_SIZE.width;
    const paper = paperGeometry(this.#design?.card ?? {});
    const down = (box.height - padding * 2) / paper.height;
    const base = Math.max(.1, Math.min(Math.min(across, down) * paper.size,
      (box.width - 12) / CARD_SIZE.width, (box.height - 12) / paper.height));
    this.#base = base;
    this.#fill = Math.max(1, Math.max(across, down) / base);
    this.#scale = base * this.#zoom;
    this.#outline.style.setProperty('--cs-selection-stroke', (1 / this.#scale) + 'px');
    const width = CARD_SIZE.width * this.#scale;
    const height = paper.height * this.#scale;
    this.#view.element.style.top = (paper.height - CARD_SIZE.height) / 2 * this.#scale + 'px';
    this.#view.element.style.transform = `scale(${this.#scale})`;
    this.#surround.style.width = `${width}px`;
    this.#surround.style.height = `${height}px`;
    // Phóng to quá khung: neo về đầu và chừa lề để cuộn tới được cả bốn mép thiệp.
    const wide = width + padding * 2 > box.width;
    const tall = height + padding * 2 > box.height;
    this.#surround.style.justifySelf = wide ? 'start' : '';
    this.#surround.style.alignSelf = tall ? 'start' : '';
    this.#surround.style.marginInline = wide ? `${padding}px` : '';
    this.#surround.style.marginBlock = tall ? `${padding}px` : '';
    this.#controls?.update();
    this.#actions.refresh();
    this.#options.onFit?.(base);
  }

  // Nhận ảnh thả vào: phần tử Khung ảnh, hoặc sticker khung có ô ảnh (đánh dấu data-photo-frame khi vẽ).
  #isFrame(id) {
    const [model] = this.#models([id]);
    if (model?.type === 'image') return true;
    return model?.type === 'sticker' && Boolean(this.#view.node(id)?.querySelector('[data-photo-frame]'));
  }

  // Ảnh/video đang nằm trong khung (null khi khung trống hoặc không phải khung).
  #frameMedia(model) {
    if (!this.#isFrame(model.id)) return null;
    if (model.type === 'image') return model.props.assetId ?? model.props.occasionPhoto ?? null;
    return model.props.videoAssetId ?? model.props.photoAssetIds?.[0] ?? null;
  }

  // Khung nằm dưới con trỏ (bỏ qua khung chọn và tay cầm phủ lên trên), chưa khoá và đang hiện.
  #frameAt(event) {
    for (const node of document.elementsFromPoint(event.clientX, event.clientY)) {
      const element = node.closest?.('.cs-el--sticker, .cs-el--image');
      if (!element || !this.element.contains(element)) continue;
      const [model] = this.#models([element.dataset.elementId]);
      return model && !model.locked && !model.hidden && this.#isFrame(model.id) ? element : null;
    }
    return null;
  }

  #models(ids = this.#ids) {
    const elements = this.#design?.card.elements ?? [];
    return ids.map(id => elements.find(element => element.id === id)).filter(Boolean);
  }

  // Phần tử cùng nhóm với id (kể cả chính nó), theo thứ tự lớp.
  #members(id) {
    const elements = this.#design?.card.elements ?? [];
    const group = elements.find(element => element.id === id)?.group;
    return group ? elements.filter(element => element.group === group).map(element => element.id) : [id];
  }

  // Đổi vùng chọn từ thao tác trên canvas và báo cho Studio.
  #choose(ids) {
    const next = [...new Set(ids)];
    if (next.length === this.#ids.length && next.every((id, index) => id === this.#ids[index])) return;
    this.select(next);
    this.#options.onSelect(this.selection, this.selected);
  }

  #syncOutline() {
    const models = this.#models();
    const multi = models.length > 1;
    this.#outline.hidden = !models.length;
    this.element.toggleAttribute('data-multi', multi);
    if (models.length) {
      this.#view.place(this.#outline, multi ? { ...unionBounds(models), rotation: 0 } : models[0]);
      this.#outline.classList.toggle('is-locked', models.some(model => model.locked));
      this.#outline.classList.toggle('is-multi', multi);
    }
    const selected = new Set(this.#ids);
    for (const node of this.#view.element.querySelectorAll('.cs-el'))
      node.classList.toggle('is-selected', selected.has(node.dataset.elementId));
    this.#syncControls();
    this.#actions.refresh();
  }

  #syncControls() {
    const controls = this.#controls;
    if (!controls || this.#gesture) return;
    const models = this.#models();
    // Đang gõ chữ: ẩn tay cầm để nhấp, kéo trong đoạn chữ chỉ đặt con trỏ và bôi đen chữ.
    if (!models.length || this.#editing || models.some(model => model.locked || model.hidden)) {
      controls.setTarget(null);
      return;
    }
    const guides = [this.#view.element, ...this.#view.element.querySelectorAll('.cs-el:not(.is-selected):not(.is-hidden)')];
    if (models.length > 1) {
      // Nhiều phần tử: kéo cả vùng chọn; đổi cỡ và xoay làm riêng từng phần tử.
      controls.setTarget(this.#outline, { guides, box: { ...unionBounds(models), rotation: 0 }, ratio: 'free' });
      return;
    }
    const [model] = models;
    const keepsShape = model.type === 'sticker' || (model.type === 'image' && ['circle', 'polaroid', 'stamp'].includes(model.props.frame));
    controls.setTarget(this.#outline, {
      resizable: true, rotatable: true, guides,
      box: { x: model.x, y: model.y, width: model.width, height: model.height, rotation: model.rotation },
      ratio: keepsShape ? 'prefer' : 'free',
      min: [16, 12], max: [1600, 1600],
    });
  }

  #start(mode) {
    const models = this.#models();
    if (!models.length) return false;
    this.#gesture = {
      mode, box: null,
      start: models.length > 1 ? unionBounds(models) : null,
      utilityBounds: models.length > 1 ? movableUtilityBounds(models) : null,
      models: models.map(model => ({ ...model, node: this.#view.node(model.id) })),
    };
    this.element.classList.add('is-transforming');
    this.#actions.refresh();
    return true;
  }

  #paint(box) {
    const gesture = this.#gesture;
    if (!gesture) return;
    if (gesture.utilityBounds) {
      const [dx, dy] = limitMove(gesture.utilityBounds, box.x - gesture.start.x, box.y - gesture.start.y);
      box = { ...box, x: gesture.start.x + dx, y: gesture.start.y + dy };
    } else if (!gesture.start && gesture.models[0].type === 'utility') {
      box = containUtility({ ...box, type: 'utility' });
    }
    gesture.box = box;
    if (gesture.start) {
      const dx = box.x - gesture.start.x;
      const dy = box.y - gesture.start.y;
      for (const model of gesture.models) if (model.node) this.#view.place(model.node, { ...model, x: model.x + dx, y: model.y + dy });
    } else if (gesture.models[0].node) this.#view.place(gesture.models[0].node, box);
    this.#view.place(this.#outline, box);
  }

  #end(changed) {
    const gesture = this.#gesture;
    this.#gesture = null;
    this.element.classList.remove('is-transforming');
    this.#actions.refresh();
    if (changed && gesture?.box) {
      const box = gesture.box;
      if (gesture.start) {
        const dx = box.x - gesture.start.x;
        const dy = box.y - gesture.start.y;
        this.#options.onMove(gesture.models.map(model => ({ id: model.id, x: round(model.x + dx), y: round(model.y + dy) })), gesture.mode);
      } else {
        this.#options.onChange(gesture.models[0].id, { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height),
          rotation: Math.round(box.rotation * 10) / 10 }, gesture.mode);
      }
    } else if (this.#design) this.render(this.#design);
  }

  // Toạ độ trên thiệp (600 × 840) của một điểm trên màn hình.
  #cardPoint(event) {
    const box = this.#view.element.querySelector('.cs-card__elements').getBoundingClientRect();
    return { x: (event.clientX - box.left) * CARD_SIZE.width / box.width, y: (event.clientY - box.top) * CARD_SIZE.height / box.height };
  }

  // Kéo khung trên nền thiệp (chuột) để chọn mọi phần tử chạm khung; giữ Shift để thêm vào vùng chọn sẵn có.
  #startMarquee(event, additive) {
    const signal = this.#options.signal;
    const origin = this.#cardPoint(event);
    const start = { x: event.clientX, y: event.clientY };
    const base = additive ? [...this.#ids] : [];
    let hits = null;
    const area = point => ({ x: Math.min(origin.x, point.x), y: Math.min(origin.y, point.y),
      width: Math.abs(point.x - origin.x), height: Math.abs(point.y - origin.y) });
    const move = moveEvent => {
      if (!hits && Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < DRAG_SLOP) return;
      const rect = area(this.#cardPoint(moveEvent));
      this.#marquee.hidden = false;
      this.#view.place(this.#marquee, { ...rect, rotation: 0 });
      const touched = (this.#design?.card.elements ?? []).filter(model => !model.locked && !model.hidden && overlaps(rect, elementBounds(model)));
      hits = touched.flatMap(model => this.#members(model.id));
      this.select([...base, ...hits]);
    };
    const finish = () => {
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', finish);
      globalThis.removeEventListener('pointercancel', finish);
      this.#marquee.hidden = true;
      if (!hits) return;
      // Báo lại vùng chọn cuối cùng (đã vẽ trong lúc kéo nhưng chưa báo Studio).
      const ids = this.selected;
      this.#ids = [];
      this.#choose(ids);
    };
    globalThis.addEventListener('pointermove', move, { signal });
    globalThis.addEventListener('pointerup', finish, { signal });
    globalThis.addEventListener('pointercancel', finish, { signal });
  }

  #bind() {
    const signal = this.#options.signal;
    let pending = false;
    let press = null;
    this.element.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      pending = false;
      press = null;
      if (event.target.closest('.cs-card__ink-input, .cs-el__edit')) return;
      if (event.target.closest('button.cs-prize-spin, .cs-selection-bar, .cs-selection-menu')) return;
      if (event.target.closest('.moveable-control-box')) return;
      const id = event.target.closest('.cs-el')?.dataset.elementId ?? null;
      const additive = event.shiftKey || event.ctrlKey || event.metaKey || this.#multiMode;
      if (!id) {
        if (!additive) this.#choose([]);
        if (event.pointerType === 'mouse') this.#startMarquee(event, additive);
        return;
      }
      const models = this.#models();
      // Đang chỉnh riêng một phần tử trong nhóm: nhấn phần tử khác cùng nhóm thì chuyển sang nó, không chọn lại cả nhóm.
      const inside = models.length === 1 && models[0].group && this.#models([id])[0]?.group === models[0].group;
      const members = inside ? [id] : this.#members(id);
      if (additive) {
        const all = members.every(member => this.#ids.includes(member));
        this.#choose(all ? this.#ids.filter(member => !members.includes(member)) : [...this.#ids, ...members]);
        return;
      }
      const wasSelected = this.#ids.includes(id);
      if (!wasSelected) this.#choose(members);
      press = { id, x: event.clientX, y: event.clientY, drill: wasSelected && this.#ids.length > 1 };
      pending = this.#models().every(model => !model.locked && !model.hidden);
    }, { signal });
    // Moveable đọc sự kiện chuột/chạm: chuyển cú nhấn vừa chọn thành thao tác kéo ngay.
    const handOff = event => {
      if (!pending) return;
      pending = false;
      this.#controls?.dragStart(event);
    };
    this.element.addEventListener('mousedown', handOff, { signal });
    this.element.addEventListener('touchstart', handOff, { signal, passive: true });
    // Nhấn (không kéo) vào một phần tử trong vùng chọn nhiều: chỉ chọn riêng phần tử đó để chỉnh.
    // Nhấn hai lần liền (không kéo) vào khung ảnh: mở hộp chọn ảnh; vào đoạn chữ: gõ ngay trên thiệp. Moveable nuốt
    // click/dblclick của phần tử đang chọn nên tự đếm nhịp nhấn ở pointerup (vẫn là thao tác người dùng để mở hộp chọn file).
    let lastTap = null;
    globalThis.addEventListener('pointerup', event => {
      const at = press;
      press = null;
      if (!at || Math.hypot(event.clientX - at.x, event.clientY - at.y) > DRAG_SLOP) return;
      if (at.drill) {
        lastTap = null;
        this.#choose([at.id]);
        return;
      }
      const text = this.#models([at.id])[0]?.type === 'text';
      if (!text && this.#frameAt(event)?.dataset.elementId !== at.id) return;
      if (lastTap?.id === at.id && event.timeStamp - lastTap.time < DOUBLE_TAP_MS) {
        lastTap = null;
        if (text) this.#options.onEditText(at.id);
        else this.#options.onPickFrame?.(at.id);
      } else lastTap = { id: at.id, time: event.timeStamp };
    }, { signal });
    this.element.addEventListener('dblclick', event => {
      const id = event.target.closest('.cs-el--text')?.dataset.elementId;
      if (id) this.#options.onEditText(id);
    }, { signal });
    // Kéo file ảnh từ máy thả vào khung: tô sáng khung đang trỏ tới, thả ra thì tải ảnh vào đúng khung đó.
    // Luôn chặn mặc định khi kéo file trong khung thiết kế để trình duyệt không mở file và rời trang.
    let target = null;
    const mark = node => {
      if (target === node) return;
      target?.classList.remove('is-frame-drop');
      target = node;
      target?.classList.add('is-frame-drop');
    };
    const carriesFiles = event => [...(event.dataTransfer?.types ?? [])].includes('Files');
    this.element.addEventListener('dragover', event => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      const frame = this.#frameAt(event);
      event.dataTransfer.dropEffect = frame ? 'copy' : 'none';
      mark(frame);
    }, { signal });
    this.element.addEventListener('dragleave', event => {
      if (!this.element.contains(event.relatedTarget)) mark(null);
    }, { signal });
    this.element.addEventListener('drop', event => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      const frame = this.#frameAt(event);
      mark(null);
      if (!frame) return;
      const [model] = this.#models([frame.dataset.elementId]);
      this.#options.onDropFiles?.(frame.dataset.elementId, [...event.dataTransfer.files], model.type);
    }, { signal });
  }
}
