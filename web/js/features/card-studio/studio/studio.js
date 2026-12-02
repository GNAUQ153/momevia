import { message, onLocaleChange, setAttr, setText, t } from '../../../core/i18n.js';
import { assetIds } from '../../../shared/canvas/index.js';
import { displayRecipient } from '../../../shared/recipient-naming.js';
import { CARD_LIMITS, elementId } from '../../../shared/card-studio/index.js';
import { cardInitials, cardText, playerLabels } from '../player.js';
import { CardExperience } from '../render/experience.js';
import { html } from '../render/paint.js';
import { CardEditor } from './card-editor.js';
import { TABS, UPCOMING, buildPanel, elementPanel, newElement, newSticker } from './panels.js';
import { icon } from './icons.js';

// Nhóm công cụ nào hiển thị thiệp phóng lớn; còn lại hiển thị phong thư (cùng bộ render với người nhận).
const CARD_TABS = new Set(['card']);
const OPEN_TABS = new Set(['liner', 'sound', 'photos']);
const ITEM_TABS = { card: 'card', record: 'sound', photo: 'photos', sticker: 'stickers' };
const horizontalRail = '(max-width: 860px)';
const caption = (tag, className, label) => {
  const node = html(tag, className);
  setText(node, label);
  return node;
};

/**
 * Card Studio: thanh biểu tượng mở bảng chỉnh sửa bên cạnh canvas.
 * Designer quản lý tự lưu, hoàn tác, xem trước và xuất bản,
 * còn dữ liệu chỉ đi qua host.commit nên luôn được kiểm tra bởi schema trước khi vào lịch sử.
 */
export class CardStudio {
  #host;
  #signal;
  #tab = 'templates';
  #selection = null;
  #panel = null;
  #panelKey = '';
  #railButtons = [];
  #panelToggle;
  #viewButtons = [];
  #envelopeTools;
  #canvasHint;
  #experience;
  #editor;
  #api;
  #views;
  element;

  /**
   * @param {{ getDocument: () => object, commit: (mutate: Function, label: string, options?: object) => void,
   *   upload: (file: File) => Promise<string>, uploadAudio: (file: File) => Promise<string>, assetUrl: (id: string) => string, onError: (error: Error) => void,
   *   signal: AbortSignal, title: HTMLElement, status: HTMLElement, notices: HTMLElement[],
   *   mountEditorHeader: (brand: HTMLElement, signal: AbortSignal) => void, flushSave: () => Promise<void>,
   *   backLabel: object, publishLabel: object, selectedCardTemplate?: string }} host
   */
  constructor(host) {
    this.#host = host;
    this.#signal = host.signal;
    this.#api = this.#createApi();
    this.element = html('section', 'cs-studio');
    this.element.append(this.#topbar(), ...host.notices, this.#body());
    this.#showTab('templates');
    this.#shortcuts();
    this.#watchLocale();
  }

  // Phím lưu gửi ngay thay đổi đang chờ. Hoàn tác văn bản trong ô nhập do trình duyệt xử lý.
  #shortcuts() {
    globalThis.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.isComposing) return;
      const target = event.target;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const field = target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
      const document = this.element.ownerDocument;
      const elementField = field && this.#selection && this.#panelBody.contains(field);
      // Chọn lớp có thể thay bảng thuộc tính và làm focus rơi về body.
      if (this.#viewName() === 'card' && target instanceof Element &&
          (this.element.contains(target) || (target === document.body && !document.querySelector('dialog[open], [aria-modal="true"]')))) {
        if (elementField && event.key === 'Escape') {
          event.preventDefault();
          this.#editor.element.focus({ preventScroll: true });
          return;
        }
        if (!field || (elementField && command && key === 'd')) {
          this.#editor.handleShortcut(event);
          if (event.defaultPrevented) return;
        }
      }
      if (!command) return;
      if (key === 's') {
        event.preventDefault();
        void this.#host.flushSave();
        return;
      }
      if (field) return;
      const name = key === 'z' ? (event.shiftKey ? 'redo' : 'undo') : key === 'y' ? 'redo' : null;
      if (!name) return;
      const control = this.element.querySelector(`[data-editor-action="${name}"]`);
      if (!control || control.disabled) return;
      event.preventDefault();
      control.click();
    }, { signal: this.#signal });
  }

  #watchLocale() {
    let pending = false;
    const refresh = () => {
      if (!pending || this.#signal.aborted || this.#panelBody.contains(globalThis.document.activeElement)) return;
      pending = false;
      this.#renderPanel(true);
    };
    // Khi đồng bộ ngôn ngữ từ tab khác, giữ ô nhập và phiên gõ hiện tại.
    const stop = onLocaleChange(() => { pending = true; refresh(); });
    this.#panelBody.addEventListener('focusout', () => queueMicrotask(refresh), { signal: this.#signal });
    this.#signal.addEventListener('abort', stop, { once: true });
  }

  #document() {
    return this.#host.getDocument();
  }

  #safe(action) {
    try {
      return action();
    } catch (error) {
      this.#host.onError(error);
      return undefined;
    }
  }

  #createApi() {
    const studio = this;
    const update = (mutate, label, options) => studio.#safe(() =>
      studio.#host.commit(next => mutate(next.document.cardStudio, next.document), label, options));
    const find = (design, id) => design.card.elements.find(item => item.id === id);
    const insertCopy = (source, label) => {
      const offset = value => Math.min(CARD_LIMITS.coordinate, value + 18);
      const copy = { ...structuredClone(source), id: elementId(), x: offset(source.x), y: offset(source.y), locked: false };
      update((design, document) => {
        const elements = design.card.elements;
        const index = elements.findIndex(item => item.id === source.id);
        elements.splice(index < 0 ? elements.length : index + 1, 0, copy);
        declareImages(document, copy.props.photoAssetIds ?? []);
      }, label);
      if (find(studio.#document().cardStudio, copy.id)) studio.#select(copy.id);
    };
    const pendingItems = new Map();
    const printCamera = (design, target, id) => (target === 'card' ? design.card.elements : design.envelope.stickers)
      .find(item => item.id === id && item.props.sticker === 'instant-print');
    function declareImages(document, ids) {
      for (const assetId of ids) {
        if (!document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ kind: 'image', assetId });
      }
    }
    function releasePrints(document, previous) {
      if (!previous.length) return;
      const used = new Set(assetIds(document));
      document.assets = document.assets.filter(asset => !previous.includes(asset.assetId) || used.has(asset.assetId));
    }
    const writeItem = (key, item, mediaKind) => update((design, document) => {
      const previous = design.items[key]?.assetId;
      if (item) design.items[key] = item;
      else delete design.items[key];
      if (mediaKind) {
        if (mediaKind === 'audio' && document.schemaVersion < 3)
          document.schemaVersion = document.registryVersion = 3;
        if (!document.assets.some(asset => asset.assetId === item.assetId))
          document.assets.push({ assetId: item.assetId, kind: mediaKind });
      }
      if (previous && !assetIds(document).includes(previous))
        document.assets = document.assets.filter(asset => asset.assetId !== previous);
    }, t('cardStudio.packet.history'));
    return {
      state: { stickerTheme: 'all', stickerTarget: 'card' },
      setItem(key, item) {
        pendingItems.delete(key);
        writeItem(key, item);
      },
      async attachItem(key, file) {
        if (pendingItems.has(key)) return;
        const token = Symbol();
        const isAudio = key === 'record';
        pendingItems.set(key, token);
        try {
          const assetId = isAudio ? await studio.#host.uploadAudio(file) : await studio.#host.upload(file);
          if (studio.#signal.aborted || pendingItems.get(key) !== token) return;
          const item = { kind: key, assetId };
          if (!isAudio) item.caption = studio.#document().cardStudio.items.photo?.caption ?? '';
          writeItem(key, item, isAudio ? 'audio' : 'image');
        } catch (error) {
          studio.#host.onError(error);
        } finally {
          if (pendingItems.get(key) === token) pendingItems.delete(key);
        }
      },
      assetUrl: this.#host.assetUrl,
      async uploadPrints(target, id, files) {
        if (!files.length) return;
        if (files.length > CARD_LIMITS.printPhotos) return studio.#host.onError(new Error(t('cardStudio.print.limit')));
        const key = `prints:${target}:${id}`;
        const token = Symbol();
        pendingItems.set(key, token);
        try {
          const ids = [];
          for (const file of files) {
            if (studio.#signal.aborted || pendingItems.get(key) !== token) return;
            ids.push(await studio.#host.upload(file));
          }
          if (studio.#signal.aborted || pendingItems.get(key) !== token || !printCamera(studio.#document().cardStudio, target, id)) return;
          update((design, document) => {
            const camera = printCamera(design, target, id);
            const previous = camera.props.photoAssetIds ?? [];
            camera.props.photoAssetIds = [...new Set(ids)];
            declareImages(document, camera.props.photoAssetIds);
            releasePrints(document, previous);
          }, t('cardStudio.history.photo'));
        } catch (error) {
          if (!studio.#signal.aborted && pendingItems.get(key) === token) studio.#host.onError(error);
        } finally {
          if (pendingItems.get(key) === token) pendingItems.delete(key);
        }
      },
      editPrint(target, id, assetId, earlier) {
        pendingItems.delete(`prints:${target}:${id}`);
        update((design, document) => {
          const camera = printCamera(design, target, id);
          const ids = camera?.props.photoAssetIds ?? [];
          const index = ids.indexOf(assetId);
          if (index < 0) return;
          if (!earlier) releasePrints(document, ids.splice(index, 1));
          else if (index > 0) [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
        }, t('cardStudio.history.photo'));
      },
      selectedCardTemplate: this.#host.selectedCardTemplate,
      design: () => studio.#document().cardStudio,
      document: () => studio.#document(),
      text: element => cardText(studio.#document(), element),
      placeholder: element => t(`cardStudio.placeholder.${element.props.binding && element.props.binding !== 'none' ? element.props.binding : 'text'}`),
      selection: () => studio.#selection,
      update,
      updateBinding: (key, value) => studio.#safe(() => studio.#host.commit(next => { next.document.bindings[key].value = value; },
        t('cardStudio.history.text'), { merge: `binding.${key}` })),
      updateElement: (id, mutate, key, merge = true) => update(design => { const item = find(design, id); if (item) mutate(item); },
        t('cardStudio.history.element'), merge ? { merge: `element.${id}.${key}` } : undefined),
      addElement(kind) {
        const model = newElement(kind, studio.#document().cardStudio);
        update(design => { design.card.elements.push(model); }, t('cardStudio.history.add'));
        studio.#select(model.id);
        studio.#showTab('card');
      },
      addSticker(id, target) {
        const model = newSticker(id, target);
        update(design => { (target === 'envelope' ? design.envelope.stickers : design.card.elements).push(model); }, t('cardStudio.history.sticker'));
        if (target === 'card') {
          studio.#select(model.id);
          studio.#showTab('card');
        }
      },
      removeElement(id, reason) {
        update(design => { design.card.elements = design.card.elements.filter(item => item.id !== id); },
          t(reason === 'cut' ? 'cardStudio.history.cut' : 'cardStudio.history.delete'));
        if (studio.#selection === id) studio.#select(null);
      },
      duplicate(id) {
        const source = find(studio.#document().cardStudio, id);
        if (source) insertCopy(source, t('cardStudio.history.duplicate'));
      },
      paste: source => insertCopy(source, t('cardStudio.history.paste')),
      reorder(id, direction) {
        update(design => {
          const list = design.card.elements;
          const index = list.findIndex(item => item.id === id);
          const target = index + direction;
          if (index < 0 || target < 0 || target >= list.length) return;
          [list[index], list[target]] = [list[target], list[index]];
        }, t('cardStudio.history.order'));
      },
      async replacePhoto(id, file) {
        try {
          const assetId = await studio.#host.upload(file);
          update((design, document) => {
            const item = find(design, id);
            if (!item) return;
            if (!document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ assetId, kind: 'image' });
            Object.assign(item.props, { assetId, focusX: .5, focusY: .5, zoom: 1 });
          }, t('cardStudio.history.photo'));
        } catch (error) {
          studio.#host.onError(error);
        }
      },
      select: id => { studio.#select(id); studio.#showTab('card'); },
      showTab: tab => studio.#showTab(tab),
      refreshPanel: () => studio.#renderPanel(true),
      syncView: () => studio.#syncView(),
      playOpen: () => studio.#playOpen(),
    };
  }

  #topbar() {
    const action = (name, label, options = {}) => {
      const node = html('button', `cs-top-button ${options.className ?? ''}`.trim());
      node.type = 'button';
      node.dataset.editorAction = name;
      if (options.icon) node.append(icon(options.icon, 18));
      if (options.iconOnly || options.compact) {
        setAttr(node, 'aria-label', label);
        setAttr(node, 'title', label);
      }
      if (options.iconOnly) node.classList.add('is-icon-only');
      else node.append(caption('span', '', label));
      return node;
    };
    this.#modeButtons = ['greeting', 'invitation'].map(mode => {
      const node = caption('button', 'cs-mode__option', message(`cardStudio.mode.${mode}`));
      node.type = 'button';
      node.dataset.mode = mode;
      node.addEventListener('click', () => this.#api.update(design => { design.mode = mode; }, t('cardStudio.history.mode')), { signal: this.#signal });
      return node;
    });
    const mode = html('div', 'cs-mode', ...this.#modeButtons);
    mode.setAttribute('role', 'group');
    setAttr(mode, 'aria-label', message('cardStudio.mode.label'));
    const brand = html('div', 'cs-topbar__brand');
    this.#host.mountEditorHeader(brand, this.#signal);
    return html('header', 'cs-topbar',
      brand,
      html('div', 'cs-topbar__start', action('studio', this.#host.backLabel, { icon: 'back', iconOnly: true, className: 'is-ghost' }),
        html('div', 'cs-topbar__doc', this.#host.title, this.#host.status)),
      mode,
      html('div', 'cs-topbar__end',
        html('div', 'cs-topbar__history',
          action('undo', message('editor.actions.undo'), { icon: 'undo', iconOnly: true }),
          action('redo', message('editor.actions.redo'), { icon: 'redo', iconOnly: true })),
        html('div', 'cs-topbar__actions',
          action('preview', message('cardStudio.top.preview'), { icon: 'eye', compact: true, className: 'is-preview' }),
          action('publish', this.#host.publishLabel, { icon: 'send', className: 'is-primary editor-primary' }))));
  }

  #modeButtons = [];
  #rail;
  #panelTitle;
  #panelBody;
  #canvasView;

  #body() {
    this.#rail = html('nav', 'cs-rail');
    setAttr(this.#rail, 'aria-label', message('cardStudio.rail.label'));
    const creation = new Set(['templates', 'envelope', 'liner', 'card']);
    const groups = {
      creation: TABS.filter(tab => creation.has(tab)),
      details: TABS.filter(tab => !creation.has(tab) && !UPCOMING.includes(tab)),
      upcoming: UPCOMING,
    };
    for (const [key, tabs] of Object.entries(groups)) {
      const label = message(`cardStudio.rail.${key}`);
      const group = html('div', 'cs-rail__group');
      group.setAttribute('role', 'group');
      setAttr(group, 'aria-label', label);
      for (const tab of tabs) {
        const label = message(`cardStudio.tab.${tab}`);
        const button = html('button', 'cs-rail__item', icon(tab, 22), caption('span', 'cs-rail__label', label));
        button.type = 'button';
        button.dataset.tab = tab;
        button.setAttribute('aria-controls', 'card-studio-settings');
        setAttr(button, 'aria-label', label);
        setAttr(button, 'title', label);
        if (key === 'upcoming') button.classList.add('is-upcoming');
        button.addEventListener('click', () => {
          if (tab === this.#tab) {
            this.#setPanelCollapsed(!this.element.hasAttribute('data-panel-collapsed'));
            return;
          }
          if (tab !== 'card') this.#select(null);
          this.#showTab(tab);
        }, { signal: this.#signal });
        this.#railButtons.push(button);
        group.append(button);
      }
      this.#rail.append(group);
    }
    this.#panelTitle = html('h2', 'cs-panel__title');
    this.#panelBody = html('div', 'cs-panel__body');
    this.#panelBody.id = 'card-studio-settings';
    this.#panelToggle = html('button', 'cs-panel__toggle', icon('collapse', 18));
    this.#panelToggle.type = 'button';
    this.#panelToggle.setAttribute('aria-controls', this.#panelBody.id);
    this.#panelToggle.addEventListener('click', () => {
      const collapsed = !this.element.hasAttribute('data-panel-collapsed');
      this.#setPanelCollapsed(collapsed);
      if (collapsed && !globalThis.matchMedia(horizontalRail).matches) {
        this.#rail.querySelector('[aria-current="true"]')?.focus();
      }
    }, { signal: this.#signal });
    const panel = html('aside', 'cs-panel', html('div', 'cs-panel__head', this.#panelTitle, this.#panelToggle), this.#panelBody);
    setAttr(panel, 'aria-label', message('cardStudio.panel.label'));
    this.#canvasView = html('div', 'cs-canvas__view');
    const canvas = html('section', 'cs-canvas', this.#buildCanvasTools(), this.#canvasView);
    setAttr(canvas, 'aria-label', message('cardStudio.canvas.label'));
    this.#createViews();
    const tools = html('div', 'cs-studio__tools', this.#rail, panel);
    return html('div', 'cs-studio__body', tools, canvas);
  }

  #createViews() {
    const holder = html('div', 'cs-canvas__envelope');
    this.#experience = new CardExperience(holder, {
      assetUrl: this.#host.assetUrl, labels: playerLabels(), signal: this.#signal,
      text: cardText, initials: cardInitials,
      recipient: document => (document.bindings?.recipientName ? displayRecipient(document) : ''),
      onItem: kind => this.#showTab(ITEM_TABS[kind]),
    });
    this.#editor = new CardEditor({
      signal: this.#signal, assetUrl: this.#host.assetUrl,
      text: element => cardText(this.#document(), element),
      placeholder: element => this.#api.placeholder(element),
      labels: { canvas: t('cardStudio.canvas.card'), addPhoto: t('cardStudio.photo.empty') },
      onSelect: id => this.#select(id, { fromCanvas: true }),
      onChange: (id, box, mode) => this.#api.updateElement(id, item => Object.assign(item, box), mode, mode === 'nudge'),
      onDelete: (id, reason) => this.#api.removeElement(id, reason),
      onDuplicate: id => this.#api.duplicate(id),
      onPaste: source => this.#api.paste(source),
      onEditText: id => {
        this.#select(id);
        this.#setPanelCollapsed(false);
        this.#panelBody.querySelector('textarea')?.focus();
      },
    });
    this.#views = { envelope: holder, card: this.#editor.element };
  }

  #select(id, { fromCanvas = false } = {}) {
    if (this.#selection === id) return;
    this.#selection = id;
    this.#editor.select(id);
    if (fromCanvas && id && this.#tab !== 'card') this.#tab = 'card';
    this.#renderPanel(true);
    this.#syncRail();
  }

  #showTab(tab, { keepPanel = false } = {}) {
    this.#tab = tab;
    if (keepPanel) this.#syncRail();
    else this.#setPanelCollapsed(false);
    this.#renderPanel(true);
    this.#syncView();
  }

  #setPanelCollapsed(collapsed) {
    this.element.toggleAttribute('data-panel-collapsed', collapsed);
    this.#panelToggle.setAttribute('aria-expanded', String(!collapsed));
    const label = message(collapsed ? 'cardStudio.panel.expand' : 'cardStudio.panel.collapse');
    setAttr(this.#panelToggle, 'aria-label', label);
    setAttr(this.#panelToggle, 'title', label);
    this.#syncRail();
  }

  #syncRail() {
    const collapsed = this.element.hasAttribute('data-panel-collapsed');
    const active = this.#railButtons.find(node => node.dataset.tab === this.#tab);
    for (const node of this.#railButtons) {
      node.setAttribute('aria-current', String(node === active));
      node.setAttribute('aria-expanded', String(node === active && !collapsed));
    }
    this.element.dataset.tab = this.#tab;
    if (!active || !globalThis.matchMedia(horizontalRail).matches || !this.#rail.clientWidth) return;
    const control = active.getBoundingClientRect();
    const rail = this.#rail.getBoundingClientRect();
    // Chỉ cuộn thanh công cụ để mục đang chỉnh vẫn thấy trên màn hình nhỏ.
    if (control.left < rail.left) this.#rail.scrollLeft += control.left - rail.left - 8;
    else if (control.right > rail.right) this.#rail.scrollLeft += control.right - rail.right + 8;
  }

  #viewName() {
    if (CARD_TABS.has(this.#tab)) return 'card';
    if (this.#tab === 'stickers' && this.#api.state.stickerTarget === 'card') return 'card';
    return 'envelope';
  }

  #syncView() {
    const name = this.#viewName();
    const view = this.#views[name];
    if (this.#canvasView.firstElementChild !== view) this.#canvasView.replaceChildren(view);
    this.element.dataset.view = name;
    for (const button of this.#viewButtons) button.setAttribute('aria-pressed', String(button.dataset.canvasView === name));
    this.#envelopeTools.hidden = name !== 'envelope';
    setText(this.#canvasHint, message(name === 'card' ? 'cardStudio.canvas.cardHint' : 'cardStudio.canvas.envelopeHint'));
    const document = this.#document();
    if (name === 'card') {
      this.#editor.render(document.cardStudio);
      requestAnimationFrame(() => this.#editor.fit());
    } else {
      this.#experience.render(document);
      if (OPEN_TABS.has(this.#tab) && !this.#experience.opened) void this.#openQuietly();
    }
  }

  #openQuietly() {
    this.#experience.envelope.rotateTo(0, 0);
    void this.#experience.open({ quiet: true });
  }

  #playOpen() {
    if (this.#viewName() !== 'envelope') this.#showTab('effects');
    this.#experience.reset();
    this.#experience.envelope.rotateTo(0, 0);
    void this.#experience.open();
  }

  #buildCanvasTools() {
    const tool = (label, iconName, onClick, className = '', iconOnly = false) => {
      const button = html('button', `cs-tool ${className}`.trim(), icon(iconName, 17), iconOnly ? null : caption('span', '', label));
      button.type = 'button';
      setAttr(button, 'aria-label', label);
      setAttr(button, 'title', label);
      if (iconOnly) button.classList.add('is-icon-only');
      button.addEventListener('click', onClick, { signal: this.#signal });
      return button;
    };
    this.#viewButtons = ['envelope', 'card'].map(name => {
      const button = tool(message(`cardStudio.tab.${name}`), name, () => {
        if (this.#viewName() === name) return;
        if (name === 'envelope') this.#select(null);
        this.#showTab(name, { keepPanel: true });
      }, 'cs-view-button');
      button.dataset.canvasView = name;
      return button;
    });
    const switcher = html('div', 'cs-view-switch', ...this.#viewButtons);
    switcher.setAttribute('role', 'group');
    setAttr(switcher, 'aria-label', message('cardStudio.canvas.view'));
    this.#envelopeTools = html('div', 'cs-envelope-tools',
      tool(message('cardStudio.canvas.open'), 'play', () => this.#playOpen(), 'is-primary'),
      tool(message('cardStudio.canvas.flip'), 'flip', () => {
        const envelope = this.#experience.envelope;
        const side = envelope.element.dataset.side;
        envelope.rotateTo(0, side === 'back' ? 0 : 180);
      }, '', true),
      tool(message('cardStudio.canvas.close'), 'close', () => this.#experience.reset(), '', true),
      tool(message('cardStudio.canvas.front'), 'rotate', () => this.#experience.envelope.rotateTo(0, 0), '', true));
    this.#envelopeTools.setAttribute('role', 'group');
    setAttr(this.#envelopeTools, 'aria-label', message('cardStudio.tab.envelope'));
    this.#canvasHint = html('p', 'cs-canvas__hint');
    return html('div', 'cs-canvas__tools', switcher, this.#envelopeTools, this.#canvasHint);
  }

  // Bảng trái: nhóm công cụ hiện tại, hoặc thuộc tính element đang chọn khi chỉnh thiệp chính.
  #renderPanel(force = false) {
    const design = this.#document().cardStudio;
    const model = this.#tab === 'card' && this.#selection ? design.card.elements.find(item => item.id === this.#selection) : null;
    const key = model ? `element:${model.id}:${model.type}:${model.props.binding ?? ''}:${Boolean(model.props.assetId)}`
      : `${this.#tab}:${this.#tab === 'stickers' ? `${this.#api.state.stickerTarget}:${this.#api.state.stickerTheme}` : ''}`;
    if (!force && key === this.#panelKey) {
      this.#panel?.set.update(design);
      return;
    }
    this.#panelKey = key;
    if (model) {
      const built = elementPanel(model, this.#api);
      const back = html('button', 'cs-panel__back', icon('back', 16), html('span', '', t('cardStudio.panel.backToCard')));
      back.type = 'button';
      back.addEventListener('click', () => this.#select(null), { signal: this.#signal });
      this.#panelTitle.replaceChildren(back, html('span', 'cs-panel__name', built.title));
      this.#panel = built;
    } else {
      this.#panelTitle.replaceChildren(html('span', 'cs-panel__name', t(`cardStudio.tab.${this.#tab}`)));
      this.#panel = buildPanel(this.#tab, this.#api);
    }
    this.#panelBody.replaceChildren(...this.#panel.nodes);
    this.#panelBody.scrollTop = 0;
    this.#panel.set.update(design);
  }

  focusBinding(key) {
    this.#select(null);
    this.#showTab('card');
    this.#panelBody.querySelector(`[data-card-binding="${key}"]`)?.focus();
  }

  /** Dữ liệu đổi (sửa, hoàn tác, khôi phục): cập nhật bảng và canvas, giữ nguyên ô đang gõ. */
  render() {
    const document = this.#document();
    const design = document.cardStudio;
    for (const node of this.#modeButtons) node.setAttribute('aria-pressed', String(node.dataset.mode === design.mode));
    this.element.dataset.mode = design.mode;
    if (this.#selection && !design.card.elements.some(item => item.id === this.#selection)) {
      this.#selection = null;
      this.#editor.select(null);
    }
    this.#renderPanel();
    if (this.#viewName() === 'card') this.#editor.render(design);
    else this.#experience.render(document);
  }
}
