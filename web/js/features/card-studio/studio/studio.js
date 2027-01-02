import { createMediaActions } from './media-actions.js';
import { freePhotoSlot } from '../render/paper/card-layout.js';
import { editablePaper } from '../render/paper/paper-shape.js';
import { changePaperShape, expandedTextFrame, placeNewLayers } from './editing/paper-bounds.js';
import { mountRsvp } from '../../replies/rsvp.js';
import { editDetailElement } from '../../../shared/card-studio/layout/detail-pages.js';
import { addBlankCardText } from './sending.js';
import { mountCardReply } from '../../replies/card-reply.js';
import { currentLocale, message, onLocaleChange, setAttr, setText, t } from '../../../core/i18n.js';
import { assetIds } from '../../../shared/canvas/index.js';
import { messageBindingLimit } from '../../../shared/canvas/schema.js';
import { displayRecipient } from '../../../shared/delivery/recipient-naming.js';
import { clearSurfaceImage, CARD_CHOICES, CARD_LIMITS, CARD_MUSIC_LIMITS, CARD_RECORD_TRACKS, CARD_SIZE, DETAIL_LIMITS, cardBackgroundEffect, cardPages, cardRsvpEnabled, catalogTemplateRef, createCardDesign, createCatalogCard, createDetailBlock, createDetails, detailPageElements, elementId, pageCard, pageViewCard } from '../../../shared/card-studio/index.js';
import { effectiveOpeningEffect } from '../../../shared/card-studio/opening-effects.js';
import { cardInitials, cardText, playerLabels } from '../player.js';
import { isFreeText } from '../card-text.js';
import { customPageId, customPageTitle, detailCustomPages, detailsMode, renderDetails } from '../render/details.js';
import { CardExperience, applyBackground } from '../render/experience.js';
import { bindCardBackgroundTap, cardPose } from '../render/card-transition.js';
import { html } from '../render/paint.js';
import { resourceChoices } from '../../../shared/card-studio/managed-resources.js';
import { CardEditor } from './card-editor.js';
import { INK_LIMITS } from '../../../shared/card-studio/ink.js';
import { inkPanel, inkSettings } from './panels/ink-panel.js';
import { createLayerActions } from './layer-actions.js';
import { containUtility, placeNewUtility } from '../../../shared/card-studio/layout/utility-layout.js';
import { buildPanel, elementPanel, newElement, newSticker, selectionPanel, stickerName } from './panels/panels.js';
import { attachDecoration, detachDecoration, nextStickerKey } from './editing/sticker-transfer.js';
import { EnvelopeStickerEditor } from './editing/envelope-stickers.js';
import { bindPinchZoom } from './editing/pinch-zoom.js';
import { keepFieldVisible } from './editing/field-viewport.js';
import { ZOOM_MAX, ZOOM_MIN, ZoomControl, nextZoomPreset } from './editing/zoom-control.js';
import { bindPanelDrag, railPager } from './mobile-tools.js';
import { icon } from './icons.js';
import { enclosedStickerKeys, isEnclosedSticker, PAPER_ITEM_ID, remapCardMedia } from '../../../shared/card-studio/model.js';
import { catalogSetAssetUrl } from '../../../shared/card-studio/templates.js';
import { itemSections, sectionPicker } from './panels/section-picker.js';
import { chooseGroup, currentGroup, designGroups } from './panels/panel-controls.js';
import { bindDetailStrip, pageOverview, pageStrip } from './page-strip.js';
import { GIFT_BOX_PRIZES } from './panels/random-gift-panel.js';
import { textShortcut } from './editing/text-toolbar.js';
import { saleRibbon } from '../../card-plan/sale.js';

const EDITABLE_FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const OPEN_DIALOG = 'dialog[open], [aria-modal="true"]';

// Vật phẩm tập hợp các món mở riêng. Thành phần dùng để trang trí bì, mặt trong và trang thiệp.
// Phong thư / Thiệp chính chỉ chọn ở thanh phía trên canvas; Thiết kế, Thành phần và Các lớp đổi theo phần đang chọn.
// Nhóm 'card' là Nội dung (giữ mã cũ để đường dẫn và bài kiểm thử không đổi).
const GROUPS = {
  card: ['card', 'details'],
  design: ['envelope', 'seal', 'background', 'cover', 'card-paper'],
  components: ['shapes', 'card-stickers', 'draw', 'envelope-stickers'],
  enclosures: ['card-item', 'loose-paper', 'photos', 'stickers', 'gift', 'countdown', 'sound', 'video'],
  effects: ['effects'],
  music: ['music'],
  utilities: ['card-utilities', 'reply'],
  // Đang kèm vừa liệt kê vừa sắp thứ tự đồ kèm trong phong thư.
  layers: ['layers', 'items', 'decor'],
};
const LEGACY = { design: ['liner'] };
const INVITATION_TABS = new Set(['cover', 'details']);
// Mở phong thư khi soạn đồ kèm.
const ENCLOSURE_TABS = new Set([...Object.values(itemSections), 'items', 'decor']);
// Trang trí đã gộp vào mục Sticker: chỉ còn hiện trong Các lớp khi thiệp cũ đang dùng, để người gửi vẫn sửa hoặc gỡ được.
const RETIRED_TABS = {
  decor: design => Boolean(design.items.decor?.stickers?.length),
};
// Biểu tượng riêng cho mục thanh bên khi khác tên nhóm.
const RAIL_ICONS = { card: 'content', design: 'palette', components: 'shapes', enclosures: 'items', utilities: 'utilities' };
const OPEN_TABS = new Set([...ENCLOSURE_TABS, 'liner']);
const groupOf = tab => Object.keys(GROUPS).find(group => GROUPS[group].includes(tab) || LEGACY[group]?.includes(tab));
// Thiệp mời và thiệp chúc đều có hai phần: Phong thư và Thiệp chính (nội dung chi tiết nằm ngay dưới thiệp chính).
// Mỗi mục soạn trên phần nào thì canvas hiện phần đó: sticker trên thiệp ở thiệp, sticker phong thư ở phong thư.
const CARD_TABS = new Set(['card-paper', 'card', 'draw', 'details', 'card-stickers', 'shapes', 'card-utilities', 'layers']);
const stageOf = tab => (CARD_TABS.has(tab) ? 'card' : tab === 'reply' ? null : 'envelope');
// Nhóm có mục riêng cho từng phần: chỉ hiện mục của phần đang chọn ở thanh phía trên canvas.
const STAGED_GROUPS = new Set(['design', 'components', 'layers']);
// Đổi Phong thư/Thiệp chính khi đang ở một mục: sang mục tương ứng của phần kia.
const STAGE_TWINS = { 'card-stickers': 'envelope-stickers', 'envelope-stickers': 'card-stickers', layers: 'items', items: 'layers' };
// Mục soạn phần tử trên thiệp: chọn phần tử thì bảng hiện thuộc tính ngay tại mục đó.
const EDIT_TABS = new Set(['card', 'shapes', 'card-utilities', 'layers']);
const tabAllowed = (tab, design) => (design.mode === 'invitation' || !INVITATION_TABS.has(tab))
  && (!RETIRED_TABS[tab] || RETIRED_TABS[tab](design));
const horizontalRail = '(max-width: 860px)';
// Các mức thu phóng của khung thiết kế, tính theo cỡ vừa khung (1).
// Phong thư rộng 540px khi ở cỡ thật (mức 100%).
const ENVELOPE_NATURAL_WIDTH = 540;
// Giới hạn phóng so với vừa khung, để khung cuộn không quá lớn trên màn hình nhỏ.
const ZOOM_RELATIVE_MAX = 8;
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
  #tab;
  #selection = null;
  // Chọn nhiều phần tử trên thiệp (từ 2 trở lên); khi chỉ chọn một thì dùng #selection.
  #selectedIds = [];
  #multiButton = null;
  // Thông báo Gói thiệp khi người gửi chọn sticker, hiệu ứng hoặc nhạc thuộc gói.
  #nudgeRegion = null;
  #nudgeTimer = 0;
  #nudgeMuted = new Set();
  #nudgeShown = new Map();
  #pageId = 'main';
  #panel = null;
  #panelKey = '';
  /** @type {{ key: string, scrollTop: number, folds: Map<string, boolean> } | null} */
  #panelBackState = null;
  // Tiện ích: lưới các mục chỉ mở khi vào nhóm từ thanh bên; chọn một mục thì thu lại thành một dòng.
  #utilityListOpen = true;
  #railButtons = [];
  #horizontalRail = globalThis.matchMedia(horizontalRail);
  #railToggle;
  #panelToggle;
  // Ba tab của khung thiết kế và dải trang của Nội dung chi tiết (Mục lục, trang có sẵn của mẫu, trang tự tạo).
  #stageButtons = [];
  #pageStrip = null;
  // Dải ảnh thu nhỏ các trang dưới canvas (thiệp chúc nhiều trang).
  #cardPages = null;
  #pageAdd = null;
  #pageTurn;
  #pageOverview;
  #pageShape = '';
  #detailsPage = 'hub';
  #envelopeTools;
  #envStickers = null;
  #canvasHint;
  #zoom = 1;
  #zoomPending = null;
  #zoomFrame = 0;
  #revealFrame = 0;
  #zoomControl = null;
  #experience;
  #effectPreviewFrame = null;
  #effectPreviewSelection = null;
  #renderedEnvelope = null;
  #cardOpenedFromEnvelope = false;
  #closeTool;
  #openTool;
  #editCardTool;
  #editor;
  #inkSettings = inkSettings();
  #inkCount;
  #clearInk;
  #api;
  #views;
  element;

  /**
   * @param {{ getDocument: () => object, commit: (mutate: Function, label: string, options?: object) => void,
   *   upload: (file: File) => Promise<string>, uploadAudio: (file: File) => Promise<string>, assetUrl: (id: string) => string, onError: (error: Error) => void,
   *   signal: AbortSignal, title: HTMLElement, status: HTMLElement, notices: HTMLElement[],
   *   mountEditorHeader: (brand: HTMLElement, signal: AbortSignal) => void, flushSave: () => Promise<void>, endMerge?: () => void,
   *   backLabel: object, publishLabel: object | null, catalogEditor?: boolean, publishedReply?: boolean }} host
   */
  constructor(host) {
    this.#host = host;
    this.#signal = host.signal;
    this.#api = this.#createApi();
    this.element = html('section', 'cs-studio');
    this.element.append(this.#topbar(), ...host.notices, this.#body());
    this.#showTab('envelope');
    this.#shortcuts();
    this.#clipboardShortcuts();
    this.#watchLocale();
  }

  // Phím lưu gửi ngay thay đổi đang chờ. Hoàn tác văn bản trong ô nhập do trình duyệt xử lý.
  #shortcuts() {
    globalThis.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.isComposing) return;
      const target = event.target;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const field = target.closest?.(EDITABLE_FIELD);
      const document = this.element.ownerDocument;
      const elementField = field && this.#selection && this.#panelBody.contains(field);
      // Chọn lớp có thể thay bảng thuộc tính và làm focus rơi về body.
      if (!(target instanceof Element) || (!this.element.contains(target) && target !== document.body)) return;
      const editingCard = this.#viewName() !== 'envelope';
      if (!command && !editingCard) return;
      if ([...document.querySelectorAll(OPEN_DIALOG)].some(dialog => dialog.getClientRects().length)) return;
      if (this.#tab === 'draw' && !field && event.key === 'Escape') {
        event.preventDefault();
        this.#showTab(this.#editTab());
        return;
      }
      if (editingCard && this.#tab !== 'draw') {
        // Ctrl/⌘+B/I/U… định dạng đoạn chữ đang chọn, kể cả khi đang gõ trong ô của bảng thuộc tính.
        if (command && (!field || elementField) && this.#formatText(event)) return;
        if (elementField && event.key === 'Escape') {
          if (field.matches(':is(select:open)')) return;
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

  // Studio nhận sao chép/cắt/dán khi focus nằm trong Studio (hoặc trang), không ở ô nhập và không có hộp thoại.
  #ownsClipboard(event) {
    const { target } = event;
    const { ownerDocument } = this.element;
    return !event.defaultPrevented && target instanceof Element
      && (this.element.contains(target) || target === ownerDocument.body)
      && this.#editor.element.isConnected && this.#viewName() !== 'envelope' && this.#tab !== 'draw'
      && !target.closest(EDITABLE_FIELD)
      && ![...ownerDocument.querySelectorAll(OPEN_DIALOG)].some(dialog => dialog.getClientRects().length);
  }

  #clipboardShortcuts() {
    // Safari chỉ bật lệnh Sao chép/Cắt/Dán (Cmd+C/X/V) khi có chữ được chọn, hoặc khi trang chặn mặc định
    // ở beforecopy/beforecut/beforepaste. Chọn lớp trên thiệp không tạo vùng chọn chữ nên phải báo trước ở đây.
    for (const type of ['beforecopy', 'beforecut', 'beforepaste']) {
      globalThis.addEventListener(type, event => {
        if (!this.#ownsClipboard(event)) return;
        if (type !== 'beforepaste' && !this.#selectedIds.length) return;
        event.preventDefault();
      }, { signal: this.#signal });
    }
    for (const type of ['copy', 'cut', 'paste']) {
      globalThis.addEventListener(type, event => {
        const { clipboardData } = event;
        if (!clipboardData || !this.#ownsClipboard(event)) return;
        if (this.#editor.handleClipboard(event) || type !== 'paste') return;
        const image = [...clipboardData.files].find(file => file.type.startsWith('image/'));
        if (image) {
          event.preventDefault();
          void this.#pastePhoto(image);
          return;
        }
        const text = clipboardData.getData('text/plain')
          .replace(/\r\n?/g, '\n')
          // eslint-disable-next-line no-control-regex -- keep only controls that the card text schema accepts
          .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
        if (!text.trim()) return;
        event.preventDefault();
        if (text.length > CARD_LIMITS.text) {
          this.#host.onError(new Error(t('cardStudio.clipboard.textLimit', { count: CARD_LIMITS.text })));
          return;
        }
        this.#api.addElement('text', null, text);
        if (this.#horizontalRail.matches) this.#setPanelCollapsed(false);
        this.#editor.element.focus({ preventScroll: true });
      }, { signal: this.#signal });
    }
  }

  async #pastePhoto(file) {
    const model = this.#selection && this.#pageDesign(this.#document().cardStudio).card.elements.find(item => item.id === this.#selection);
    if (model?.type === 'image' && !model.locked && this.#selectedIds.length <= 1) return this.#api.replacePhoto(model.id, file);
    const target = this.#api.pageKey();
    try {
      const assetId = await this.#host.upload(file);
      if (this.#signal.aborted || target !== this.#api.pageKey()) return;
      this.#api.addElement('image', assetId);
      if (this.#horizontalRail.matches) this.#setPanelCollapsed(false);
      this.#editor.element.focus({ preventScroll: true });
    } catch (error) {
      if (!this.#signal.aborted) this.#host.onError(error);
    }
  }

  // Phím tắt định dạng chữ (xem text-toolbar.js). Trả về true nếu đã xử lý.
  // Đoạn chữ gõ thẳng trên thiệp: chữ tự do, hoặc tên người nhận/người gửi, lời nhắn (ghi vào thông tin gửi thiệp).
  #inlineText(model) {
    if (model.locked) return null;
    const binding = model.props.binding && model.props.binding !== 'none' ? model.props.binding : null;
    if (!binding) return { value: model.props.text ?? '', max: 600, multiline: true,
      write: value => this.#api.updateElement(model.id, item => { item.props.text = value; }, 'text', true) };
    const document = this.#document();
    if (!['recipientName', 'senderName', 'message'].includes(binding) || !document.bindings?.[binding]) return null;
    // Người nhận lấy từ danh sách hoặc tự điền: tên không sửa tay được.
    if (binding === 'recipientName' && this.#host.publishedEdit && (document.personalization?.mode ?? 'manual') !== 'manual') return null;
    // Cùng giới hạn với ô Lời nhắn trong bảng Nội dung (Card Studio cho tới 5000 ký tự).
    return { value: document.bindings[binding].value ?? '', max: binding === 'message' ? messageBindingLimit(document) : 60,
      multiline: binding === 'message',
      write: value => this.#api.updateBinding(binding, value) };
  }

  #formatText(event) {
    const model = this.#selection && this.#pageDesign(this.#document().cardStudio).card.elements.find(item => item.id === this.#selection);
    if (model?.type !== 'text') return false;
    const format = textShortcut(event, model.props);
    if (!format) return false;
    event.preventDefault();
    if (model.locked) return true;
    this.#api.updateElement(model.id, item => Object.assign(item.props, format.patch), format.key, format.key === 'size');
    return true;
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

  #page(design) {
    return pageCard(design, this.#pageId);
  }

  #pageDesign(design) {
    const card = editablePaper(pageViewCard(design, this.#pageId));
    return { ...design, card: { ...card, elements: card.elements.map(containUtility) } };
  }

  // Chỉ ghi tọa độ mới khi sửa bố cục, trong cùng bước Hoàn tác với thao tác đầu tiên.
  #prepareLayers(design) {
    const page = this.#page(design);
    const shape = pageViewCard(design, this.#pageId).paperShape;
    if (!shape || shape === 'rectangle' || page.paperLayout) return;
    const placed = editablePaper({ ...page, paperShape: shape });
    page.elements = placed.elements;
    if (placed.ink) page.ink = placed.ink;
    page.paperLayout = placed.paperLayout;
  }

  #selectPage(id) {
    this.#pageId = id;
    this.#select(null);
    // Đổi trang từ dải trang: giữ mục đang soạn trên thiệp chính (Giấy thiệp, Thành phần…); còn lại về Nội dung.
    this.#showTab(CARD_TABS.has(this.#tab) && this.#tab !== 'details' ? this.#tab : 'card');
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
    const resourceOptions = (kind, options) => resourceChoices(studio.#host.catalogResources, kind, options, currentLocale());
    const preferredResource = (kind, values, preferred) => {
      const options = resourceOptions(kind, values.map(value => [value, value]));
      return options.some(([value]) => value === preferred) ? preferred : options[0]?.[0] ?? null;
    };
    const update = (mutate, label, options) => studio.#safe(() =>
      studio.#host.commit(next => {
        const design = next.document.cardStudio;
        const page = studio.#page(design);
        page.elements = page.elements.map(containUtility);
        mutate(design, next.document);
        page.elements = page.elements.map(containUtility);
      }, label, options));
    const updateLayers = (mutate, label, options) => update((design, document) => {
      studio.#prepareLayers(design);
      mutate(design, document);
    }, label, options);
    const find = (design, id) => cardPages(design).flatMap(page => pageCard(design, page.id).elements).find(item => item.id === id)
      ?? design.items.paper?.card.elements.find(item => item.id === id);
    // Nơi chứa danh sách quà: phần tử Random Gift trên thiệp, hoặc Hộp quà trong phong thư.
    const prizeHost = (design, id) => (id === GIFT_BOX_PRIZES ? design.items.gift ?? null : find(design, id)?.props ?? null);
    const pageUpdate = (mutate, options) => update((design, document) => {
      design.pages ??= cardPages(design);
      mutate(design, document);
    }, t('cardStudio.tf.pages'), options);
    // Bản sao lệch 18px, đặt ngay trên bản gốc cuối cùng. Sao cả một nhóm thì bản sao thành nhóm mới,
    // sao một phần tử lẻ trong nhóm thì bản sao vẫn ở trong nhóm đó.
    const insertCopy = (sources, label) => {
      const list = (Array.isArray(sources) ? sources : [sources]).filter(Boolean);
      if (!list.length) return;
      const offset = value => Math.min(CARD_LIMITS.coordinate, value + 18);
      const groups = new Map();
      const copies = list.map(source => {
        const copy = { ...structuredClone(source), id: elementId(), x: offset(source.x), y: offset(source.y), locked: false };
        delete copy.node;
        if (source.group && list.filter(item => item.group === source.group).length > 1) {
          if (!groups.has(source.group)) groups.set(source.group, elementId());
          copy.group = groups.get(source.group);
        }
        return copy;
      });
      updateLayers((design, document) => {
        const elements = studio.#page(design).elements;
        const index = Math.max(-1, ...list.map(source => elements.findIndex(item => item.id === source.id)));
        const placed = placeNewLayers(pageViewCard(design, studio.#pageId), copies);
        elements.splice(index < 0 ? elements.length : index + 1, 0, ...placed);
        declareImages(document, copies.flatMap(copy => [copy.props.assetId, ...(copy.props.photoAssetIds ?? []),
          ...(copy.props.prizes ?? []).map(prize => prize.assetId)]).filter(Boolean));
      }, label);
      const design = studio.#document().cardStudio;
      const added = copies.map(copy => copy.id).filter(id => find(design, id));
      if (added.length) studio.#selectMany(added);
    };
    const pendingItems = new Map();
    function declareImages(document, ids) {
      for (const assetId of ids) {
        if (!document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ kind: 'image', assetId });
      }
    }
    function releaseUnusedAssets(document, previous) {
      if (!previous.length) return;
      const used = new Set(assetIds(document));
      document.assets = document.assets.filter(asset => !previous.includes(asset.assetId) || used.has(asset.assetId));
    }
    const state = { stickerTheme: 'browse', detailBlock: null };
    let selectedSticker = null;
    const detailLabel = t('cardStudio.details.history');
    const findBlock = (design, id) => design.details?.blocks.find(block => block.id === id);
    const declareMedia = (document, assetId, kind) => {
      if (document.schemaVersion < 3) document.schemaVersion = document.registryVersion = 3;
      if (!document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ assetId, kind });
    };
    const decorLabel = t('cardStudio.packet.history');
    return {
      state,
      reportError: error => studio.#host.onError(error),
      onTextLimit: count => studio.#host.onError(new Error(t('cardStudio.clipboard.textLimit', { count }))),
      expandText(id) {
        const card = this.design().card;
        const model = card.elements.find(item => item.id === id);
        const box = studio.#editor.element.querySelector('.cs-el.is-selected .cs-el__text:is([data-fitted], [data-extended])');
        if (!box || model?.type !== 'text' || model.locked || studio.#selection !== id) return;
        const line = box.firstElementChild;
        const styles = line.style.cssText;
        line.style.fontSize = box.style.fontSize;
        line.style.letterSpacing = box.style.letterSpacing;
        const height = line.offsetHeight + 2;
        line.style.cssText = styles;
        const frame = expandedTextFrame(card, model, height, {
          automatic: box.hasAttribute('data-extended') && !box.hasAttribute('data-fitted'),
        });
        if (!frame) return studio.#host.onError(new Error(t('cardStudio.text.noSpace')));
        this.updateElement(id, item => Object.assign(item, frame), 'height', false);
      },
      enclosedStickerKey() {
        const items = studio.#document().cardStudio.items;
        return selectedSticker && items[selectedSticker] ? selectedSticker : enclosedStickerKeys(items)[0] ?? null;
      },
      selectEnclosedSticker(key) {
        if (!isEnclosedSticker(key) || !studio.#document().cardStudio.items[key]) return;
        selectedSticker = key;
        studio.#renderPanel();
      },
      addEnclosedSticker(stickerId, assetId) {
        update((design, document) => {
          const key = nextStickerKey(design);
          if (assetId) declareImages(document, [assetId]);
          design.items[key] = { kind: 'sticker', stickerId, ...(assetId ? { assetId } : {}) };
          selectedSticker = key;
        }, t('cardStudio.packet.history'));
      },
      detachDecoration(id) {
        const source = studio.#document().cardStudio.envelope.stickers.find(item => item.id === id);
        if (source?.props.loopCount != null && !globalThis.confirm(t('cardStudio.sticker.resetLoops'))) return;
        let key;
        update(design => { key = detachDecoration(design, id, newSticker, this.catalogStickers); }, t('cardStudio.sticker.toItem'));
        if (!key || !studio.#document().cardStudio.items[key]) return;
        selectedSticker = key;
        studio.#envStickers.select(null);
        studio.#showTab('stickers', { keepPanel: false });
      },
      attachDecoration(inside) {
        const key = this.enclosedStickerKey();
        const item = studio.#document().cardStudio.items[key];
        if (!item || (item.note?.trim() && !globalThis.confirm(t('cardStudio.sticker.removeNote')))) return;
        let id;
        update(design => { id = attachDecoration(design, key, inside, newSticker, this.catalogStickers); }, t('cardStudio.history.sticker'));
        if (!id || !studio.#document().cardStudio.envelope.stickers.some(entry => entry.id === id)) return;
        selectedSticker = null;
        if (!inside && studio.#experience.opened) studio.#experience.reset({ restoreFocus: false });
        studio.#experience.envelope.rotateTo(0, 0);
        studio.#showTab('envelope-stickers', { keepPanel: false });
        if (inside && !studio.#experience.opened) studio.#openQuietly();
        studio.#envStickers.select(id);
      },
      customPage: () => studio.#customPage(),
      openDetailPage: id => studio.#openDetailPage(id),
      showDetailPages: () => studio.focusEventDetails(),
      // Cách soạn phần thông tin dưới thiệp chính; nội dung của cách kia vẫn giữ nguyên để quay lại.
      setDetailsMode(mode) {
        update(design => {
          if (design.mode !== 'invitation') return;
          design.details ??= createDetails();
          design.details.layout = mode === 'pages' ? 'pages' : 'scroll';
        }, t('cardStudio.details.mode.history'));
        state.detailBlock = null;
        studio.#detailsPage = 'hub';
        studio.#renderPanel(true);
        studio.#syncView();
      },
      // Trang trí trong phong thư: thêm hình (xếp so le để không chồng lên nhau), đổi hiệu ứng, kéo vị trí, xoá.
      addDecor(stickerId, assetId) {
        update((design, document) => {
          const stickers = design.items.decor?.stickers ?? [];
          if (stickers.length >= CARD_LIMITS.decor) throw new Error(t('cardStudio.decor.limit', { count: CARD_LIMITS.decor }));
          const spot = stickers.length % 8;
          const x = [-26, 26, -16, 16, -30, 30, 0, 0][spot];
          const y = [-20, -20, 18, 18, 0, 0, -28, 24][spot];
          design.items.decor = { kind: 'decor', stickers: [...stickers, { id: elementId(), stickerId, effect: 'shake', x, y, ...(assetId ? { assetId } : {}) }] };
          if (assetId) declareImages(document, [assetId]);
        }, decorLabel);
      },
      patchDecor(id, fields, options) {
        update(design => {
          const entry = design.items.decor?.stickers.find(item => item.id === id);
          if (entry) Object.assign(entry, fields);
        }, decorLabel, options);
      },
      removeDecor(id) {
        update((design, document) => {
          const decor = design.items.decor;
          if (!decor) return;
          const assetId = decor.stickers.find(item => item.id === id)?.assetId;
          decor.stickers = decor.stickers.filter(item => item.id !== id);
          if (!decor.stickers.length) delete design.items.decor;
          if (assetId) releaseUnusedAssets(document, [assetId]);
        }, decorLabel);
      },
      // Trang A4 của phần Chi tiết (thiệp mời): trang trắng hoặc trang mẫu dựng sẵn, giấy theo thiệp chính.
      addDetailPage(templateId = 'blank') {
        const id = elementId();
        pageUpdate(design => {
          if (design.mode !== 'invitation') return;
          if (design.pages.length >= CARD_LIMITS.pages) throw new Error(t('cardStudio.page.limit', { count: CARD_LIMITS.pages }));
          const gift = templateId === 'randomGift';
          const card = { ...design.card, elements: gift ? [newElement('randomGift', design)] : detailPageElements(templateId, { design, copy: t }) };
          delete card.ink;
          if (card.paperLayout) card.elements = placeNewLayers(card, card.elements);
          clearSurfaceImage(card);
          for (const item of card.elements) {
            if (item.type === 'text') item.props.font = preferredResource('font', CARD_CHOICES.font, item.props.font);
          }
          design.details ??= createDetails();
          design.details.layout = 'pages';
          const title = gift ? t('cardStudio.element.randomGift') : templateId === 'blank' ? '' : t(`cardStudio.pageTemplate.${templateId}.name`);
          design.pages.push({ id, title: title.slice(0, 80), card, detailTheme: 'main' });
        });
        const added = cardPages(studio.#document().cardStudio).find(page => page.id === id);
        if (added) {
          studio.#openDetailPage(id);
          if (templateId === 'randomGift') studio.#select(added.card.elements[0].id);
        }
      },
      duplicateDetailPage(id) {
        const copyId = elementId();
        pageUpdate(design => {
          const index = design.pages.findIndex(page => page.id === id);
          if (index < 0 || id === 'main') return;
          if (design.pages.length >= CARD_LIMITS.pages) throw new Error(t('cardStudio.page.limit', { count: CARD_LIMITS.pages }));
          const copy = structuredClone(pageCard(design, id));
          for (const element of copy.elements) element.id = elementId();
          design.pages.splice(index + 1, 0, { ...design.pages[index], id: copyId, card: copy });
        });
        if (cardPages(studio.#document().cardStudio).some(page => page.id === copyId)) studio.#openDetailPage(copyId);
      },
      // Chèn tại vị trí thả, không đổi chỗ hai đầu của đoạn kéo.
      moveDetailPage(id, direction) {
        pageUpdate(design => {
          const custom = design.pages.filter(page => page.id !== 'main');
          const index = custom.findIndex(page => page.id === id);
          const other = custom[index + direction];
          if (index < 0 || !other) return;
          const from = design.pages.indexOf(custom[index]);
          const to = design.pages.indexOf(other);
          design.pages.splice(to, 0, ...design.pages.splice(from, 1));
        });
      },
      removeDetailPage(id) {
        if (id === 'main') return;
        pageUpdate((design, document) => {
          const before = assetIds(document);
          design.pages = design.pages.filter(page => page.id !== id);
          if (design.items.card.pageId === id) delete design.items.card.pageId;
          releaseUnusedAssets(document, before);
        });
        studio.#select(null);
        studio.#detailsPage = 'hub';
        studio.#showTab('details');
      },
      // Trường chung của vùng nội dung chi tiết: bìa, lời ký tên.
      updateDetails(mutate, options) {
        update(design => {
          if (design.mode !== 'invitation') return;
          design.details ??= { blocks: [] };
          mutate(design.details);
        }, detailLabel, options);
      },
      // Nội dung chi tiết (chỉ thiệp mời): khối nằm ngay dưới thiệp chính, không phải vật phẩm trong phong thư.
      detailBlocks: () => studio.#document().cardStudio.details?.blocks ?? [],
      addDetailBlock(type) {
        if (type === 'music') void studio.#planNudge('music');
        const block = createDetailBlock(type);
        if (block.trackId) block.trackId = preferredResource('music', CARD_RECORD_TRACKS, block.trackId);
        update(design => {
          if (design.mode !== 'invitation') return;
          design.details ??= { blocks: [] };
          if (design.details.blocks.length >= DETAIL_LIMITS.blocks) throw new Error(t('cardStudio.details.limit', { count: DETAIL_LIMITS.blocks }));
          design.details.blocks.push(block);
        }, detailLabel);
        if (findBlock(studio.#document().cardStudio, block.id)) state.detailBlock = block.id;
        studio.#renderPanel(true);
        studio.#syncView();
      },
      patchDetailBlock(id, fields, options) {
        update(design => { const block = findBlock(design, id); if (block) Object.assign(block, fields); }, detailLabel, options);
      },
      moveDetailBlock(id, delta) {
        update(design => {
          const blocks = design.details?.blocks;
          const index = blocks?.findIndex(block => block.id === id) ?? -1;
          if (index < 0) return;
          const target = index + delta;
          if (target < 0 || target >= blocks.length) return;
          const [moved] = blocks.splice(index, 1);
          blocks.splice(target, 0, moved);
        }, detailLabel);
      },
      removeDetailBlock(id) {
        update((design, document) => {
          const blocks = design.details?.blocks;
          const index = blocks?.findIndex(block => block.id === id) ?? -1;
          if (index < 0) return;
          const [removed] = blocks.splice(index, 1);
          releaseUnusedAssets(document, [removed.assetId, ...(removed.assetIds ?? [])].filter(Boolean));
        }, detailLabel);
        if (state.detailBlock === id) state.detailBlock = null;
      },
      ...createMediaActions({
        mediaHost: studio.#host, signal: studio.#signal, currentDesign: () => studio.#document().cardStudio,
        planNudge: kind => studio.#planNudge(kind),
        positionAtAngle: (kind, rotation) => studio.#experience.positionAtAngle(kind, rotation),
        find, update, pendingItems, findBlock, declareImages, declareMedia, releaseUnusedAssets, detailLabel, prizeHost,
      }),
      design: () => studio.#pageDesign(studio.#document().cardStudio),
      catalogSets: studio.#host.catalogSets,
      get catalogStickers() { return studio.#host.catalogStickers; },
      uploadPhoto: file => studio.#host.upload(file),
      canUploadDesignMedia: Boolean(studio.#host.canUploadDesignMedia),
      openStickerLibraryUpload: studio.#host.openStickerLibraryUpload,
      creatorLibrary: studio.#host.creatorLibrary,
      exportAsset: studio.#host.exportAsset,
      resourceIntent: studio.#host.resourceIntent,
      replaceSticker(id, previous, assetId) {
        update((design, document) => {
          const item = find(design, id);
          if (!item || item.type !== 'sticker' || item.props.assetId !== previous) return;
          declareImages(document, [assetId]);
          item.props.assetId = assetId;
          releaseUnusedAssets(document, [previous]);
        }, t('cardStudio.history.sticker'));
      },
      editSurface(target, edit, options) {
        update((design, document) => {
          if (target === 'backgroundEffect') design.backgroundEffect ??= cardBackgroundEffect(design);
          const surface = target === 'card' ? studio.#page(design) : design[target];
          const previous = surface.assetId;
          edit(surface);
          if (surface.assetId) declareImages(document, [surface.assetId]);
          if (previous && surface.assetId !== previous) releaseUnusedAssets(document, [previous]);
        }, t('creator.surface.' + target), options);
      },
      showPacketTitle: () => {
        if (studio.#experience.opened) studio.#experience.reset({ restoreFocus: false });
        studio.#experience.envelope.rotateTo(0, 180);
      },
      insideEnvelope: () => studio.#experience.opened && studio.#experience.envelope.element.dataset.side !== 'back',
      pageKey: () => [studio.#pageId, studio.#detailsPage, studio.#tab,
        studio.#tab === 'envelope-stickers' && studio.#api.insideEnvelope()].join(':'),
      signal: studio.#signal,
      catalogTopics: studio.#host.catalogTopics,
      publishedEdit: studio.#host.publishedEdit,
      publishedReply: studio.#host.publishedReply,
      resourceOptions,
      pageId: () => studio.#pageId,
      selectPage: id => studio.#selectPage(id),
      setSelfRecipient(enabled) {
        update((design, document) => {
          if (document.personalization?.mode !== 'list') document.personalization = { version: 1, mode: enabled ? 'self' : 'manual' };
        }, t('cardStudio.history.event'));
      },
      // Chế độ người nhận: điền tên trước, người nhận tự điền, hoặc danh sách đã nhập (thuộc Gói thiệp).
      setRecipientMode(mode, names) {
        update((design, document) => {
          document.personalization = mode === 'list' ? { version: 1, mode, names } : { version: 1, mode };
        }, t('cardStudio.history.event'));
      },
      // Gói thiệp: Admin chọn sticker/hiệu ứng bị khóa và khóa nhạc; người gửi vẫn thử được, chỉ trả phí khi gửi.
      cardPlan: () => studio.#host.cardPlan?.active ? studio.#host.cardPlan : null,
      // Người gửi vừa chọn một mục: nếu thuộc Gói thiệp thì báo nhẹ ngay trên khung thiết kế.
      planNudge: (kind, id, name) => void studio.#planNudge(kind, id, name),
      planLocked(kind, id) {
        const plan = studio.#host.cardPlan;
        if (!plan?.active) return false;
        if (kind === 'music') return plan.settings.lockMusic;
        const list = kind === 'sticker' ? plan.settings.lockedStickers : plan.settings.lockedEffects;
        return list.includes(id);
      },
      updatePaper(key, value) {
        update(design => {
          const sharedColor = design.mode === 'invitation' && ['paper', 'gradient'].includes(key);
          const card = sharedColor ? design.card : studio.#page(design);
          if (key === 'paperShape') {
            studio.#prepareLayers(design);
            const next = changePaperShape(card, value);
            if (!next.paperLayout) delete card.paperLayout;
            Object.assign(card, next);
            return;
          }
          card[key] = value;
        }, t('cardStudio.history.card'), { merge: 'page.' + studio.#pageId + '.' + key });
      },
      async addPage(kind, templateId) {
        const id = elementId();
        const entry = studio.#host.catalogSets?.find(item => item.id === templateId);
        const authored = entry?.definition.authored && kind !== 'blank' ? createCatalogCard(entry).card : null;
        const images = new Map();
        if (authored) {
          try {
            for (const element of authored.elements) {
              element.id = elementId();
              const { assetId, photoAssetIds = [], prizes = [] } = element.props;
              for (const ref of [assetId, ...photoAssetIds, ...prizes.map(prize => prize.assetId)].filter(Boolean)) {
                if (images.has(ref)) continue;
                const response = await fetch(catalogSetAssetUrl(entry, ref), { signal: studio.#signal });
                if (!response.ok) throw new Error(t('editor.upload.notReady'));
                images.set(ref, await studio.#host.upload(await response.blob()));
              }
            }
            remapCardMedia(authored, images);
          } catch (error) {
            if (!studio.#signal.aborted) studio.#host.onError(error);
            return;
          }
        }
        pageUpdate((design, document) => {
          const legacyId = catalogTemplateRef(design.templateId) ? null : design.templateId;
          const card = authored ?? (kind === 'blank' && !legacyId && catalogTemplateRef(design.templateId)
            ? { ...design.card, elements: [] }
            : entry ? createCatalogCard(entry, { copy: t }).card
              : createCardDesign({ templateId: templateId ?? legacyId, copy: t }).card);
          declareImages(document, [...images.values()]);
          if (kind === 'blank') {
            card.elements = [];
            delete card.ink;
            clearSurfaceImage(card);
          }
          else for (const { props } of card.elements) {
            if (props.binding !== 'message') continue;
            props.text = document.bindings.message.value.slice(0, CARD_LIMITS.text);
            props.binding = 'none';
          }
          design.pages.push({ id, title: '', card });
        });
        if (cardPages(studio.#document().cardStudio).some(page => page.id === id)) studio.#selectPage(id);
      },
      renamePage(id, title) {
        pageUpdate(design => {
          const page = design.pages.find(page => page.id === id);
          if (page) page.title = title;
        }, { merge: 'page.title.' + id });
      },
      duplicatePage(id) {
        const copyId = elementId();
        pageUpdate(design => {
          const index = design.pages.findIndex(page => page.id === id);
          if (index < 0) return;
          if (design.pages.length >= CARD_LIMITS.pages) throw new Error(t('cardStudio.page.limit', { count: CARD_LIMITS.pages }));
          const copy = structuredClone(pageCard(design, id));
          for (const element of copy.elements) element.id = elementId();
          design.pages.splice(index + 1, 0, { ...design.pages[index], id: copyId, card: copy });
        });
        if (cardPages(studio.#document().cardStudio).some(page => page.id === copyId)) studio.#selectPage(copyId);
      },
      changePageOrder(id, direction) {
        pageUpdate(design => {
          const from = design.pages.findIndex(page => page.id === id);
          const to = from + direction;
          if (from >= 0 && Number.isInteger(to) && to >= 0 && to < design.pages.length) {
            design.pages.splice(to, 0, ...design.pages.splice(from, 1));
          }
        });
      },
      removePage(id) {
        if (cardPages(studio.#document().cardStudio).length < 2) return;
        let nextId;
        pageUpdate((design, document) => {
          const before = assetIds(document);
          const index = design.pages.findIndex(page => page.id === id);
          if (index < 0) return;
          design.pages.splice(index, 1);
          const neighbor = design.pages[Math.min(index, design.pages.length - 1)];
          nextId = neighbor.id;
          if (id === 'main') {
            design.card = neighbor.card;
            if (design.items.card.pageId === nextId) design.items.card.pageId = 'main';
            neighbor.id = nextId = 'main';
            delete neighbor.card;
          }
          if (design.items.card.pageId === id) design.items.card.pageId = nextId;
          releaseUnusedAssets(document, before);
        });
        if (nextId) studio.#selectPage(nextId);
      },
      document: () => studio.#document(),
      text: element => cardText(studio.#document(), element),
      placeholder: element => t(`cardStudio.placeholder.${element.props.binding && element.props.binding !== 'none' ? element.props.binding : 'text'}`),
      selection: () => studio.#selection,
      selected: () => [...studio.#selectedIds],
      selectElements: ids => studio.#selectMany(ids),
      clearSelection: () => studio.#select(null),
      update,
      updateBinding: (key, value) => studio.#safe(() => studio.#host.commit(next => {
        next.document.bindings[key].value = value;
        if (value.trim() && !studio.#host.catalogEditor && studio.#pageId === 'main')
          addBlankCardText(next.document.cardStudio, font => preferredResource('font', CARD_CHOICES.font, font));
      }, t('cardStudio.history.text'), { merge: `binding.${key}` })),
      updateElement: (id, mutate, key, merge = true) => updateLayers((design, document) => {
        const item = find(design, id);
        if (!item || (item.locked && !['lock', 'visibility', 'layerName'].includes(key))) return;
        const previous = item.props.assetId;
        const prizePhotos = item.props.prizes?.map(prize => prize.assetId).filter(Boolean);
        const previousWidth = item.width, previousHeight = item.height, previousSize = item.props.size;
        const reflow = isFreeText(item) && !item.hidden && !item.locked;
        editDetailElement(item, mutate, key);
        // Only a side drag reflows lines. Corner drags already scale both axes and the font.
        const widthOnly = key === 'resize' && item.width !== previousWidth && item.height === previousHeight;
        // A smaller font must preserve the box, even when the text still overflows.
        const largerFont = key === 'size' && item.props.size > previousSize;
        if (reflow && item.props.text && (widthOnly || largerFont ||
            ['text', 'font', 'lineHeight', 'letterSpacing', 'weight', 'italic', 'uppercase', 'emphasis'].includes(key))) {
          const card = pageViewCard(design, studio.#pageId);
          const model = card.elements.find(layer => layer.id === id);
          if (model) {
            const height = studio.#editor.naturalTextHeight(model);
            if (height > item.height) Object.assign(item, expandedTextFrame(card, model, height + 2, { automatic: true }));
          }
        }
        if (prizePhotos?.length) releaseUnusedAssets(document, prizePhotos);
        if (previous && previous !== item.props.assetId) releaseUnusedAssets(document, [previous]);
      },
        t('cardStudio.history.element'), merge ? { merge: `element.${id}.${key}` } : undefined),
      addElement(kind, assetId, pastedText, binding) {
        const current = studio.#document().cardStudio;
        const model = newElement(kind, current);
        if (kind === 'text' && binding) {
          model.props.binding = binding;
          model.props.text = '';
        }
        if (pastedText !== undefined) {
          model.props.text = pastedText;
          const lines = pastedText.split('\n').reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 24)), 0);
          model.height = Math.min(460, Math.max(model.height, lines * 40));
          model.y = (CARD_SIZE.height - model.height) / 2;
        }
        if (kind === 'image' && !studio.#customPage()) {
          Object.assign(model, freePhotoSlot(studio.#editor.element.querySelector('.cs-card')));
        }
        let extraPage;
        if (model.type === 'utility') {
          const elements = studio.#pageDesign(current).card.elements;
          if (studio.#customPage()) model.y = Math.max(24, ...elements.map(el => el.y + el.height + 16));
          const position = placeNewUtility(model, elements);
          if (position) Object.assign(model, position);
          else if (current.mode === 'invitation' && detailsMode(current) === 'pages' && cardPages(current).length < CARD_LIMITS.pages) {
            extraPage = elementId();
            model.y = 24;
          } else return studio.#host.onError(new Error(t('cardStudio.utility.pageFull')));
        }
        if (model.type === 'text') model.props.font = preferredResource('font', CARD_CHOICES.font, model.props.font);
        if (model.type === 'image') model.props.frame = preferredResource('frame', CARD_CHOICES.frame, model.props.frame);
        if ((model.type === 'text' && !model.props.font) || (model.type === 'image' && !model.props.frame)) {
          studio.#host.onError(new Error(t('errors.unavailable')));
          return;
        }
        updateLayers((design, document) => {
          if (extraPage) {
            design.pages ??= cardPages(design);
            const card = { ...design.card, elements: [model] };
            delete card.ink;
            if (card.paperLayout) card.elements = placeNewLayers(card, card.elements);
            clearSurfaceImage(card);
            design.pages.push({ id: extraPage, title: t('cardStudio.tf.utility.' + kind), card, detailTheme: 'main' });
            return;
          }
          const list = studio.#page(design).elements;
          if (assetId) {
            model.props.assetId = assetId;
            declareImages(document, [assetId]);
          }
          if (studio.#customPage() && model.type !== 'utility') {
            // Trang tự tạo: xếp phần tử mới ngay dưới nội dung đã có để không chồng lên nhau.
            const bottom = list.reduce((lowest, item) => Math.max(lowest, item.y + item.height), 24);
            model.y = Math.max(24, Math.min(bottom + 16, CARD_SIZE.height - 24 - model.height));
          }
          list.push(...placeNewLayers(pageViewCard(design, studio.#pageId), [model]));
        }, t(pastedText === undefined ? 'cardStudio.history.add' : 'cardStudio.history.paste'));
        if (extraPage) {
          if (!cardPages(studio.#document().cardStudio).some(page => page.id === extraPage)) return;
          studio.#openDetailPage(extraPage);
        }
        if (!studio.#page(studio.#document().cardStudio).elements.some(el => el.id === model.id)) return;
        studio.#select(model.id);
        studio.#showTab(studio.#editTab());
        return model.id;
      },
      addSticker(id, target, assetId) {
        const model = newSticker(id, target);
        if (target === 'envelope' && studio.#api.insideEnvelope()) {
          const book = studio.#experience.envelope.body.dataset.packaging === 'book';
          model.surface = 'inside';
          model.x = (book ? 135 : 300) - model.width / 2;
          model.y = 200 - model.height / 2;
        }
        update((design, document) => {
          if (target === 'card') studio.#prepareLayers(design);
          if (assetId) {
            model.props.assetId = assetId;
            declareImages(document, [assetId]);
          }
          if (target === 'envelope') design.envelope.stickers.push(model);
          else studio.#page(design).elements.push(...placeNewLayers(pageViewCard(design, studio.#pageId), [model]));
        }, t('cardStudio.history.sticker'));
        if (target === 'card') {
          studio.#select(model.id);
          studio.#showTab(studio.#editTab());
        } else studio.#envStickers?.select(model.id);
      },
      patchEnvelopeSticker(id, patch, mode) {
        update(design => {
          const item = design.envelope.stickers.find(entry => entry.id === id);
          if (!item) return;
          Object.assign(item, patch);
          if (patch.surface === null) delete item.surface;
        }, t('cardStudio.history.sticker'), mode === 'nudge' ? { merge: `envelope.sticker.${id}.nudge` } : undefined);
      },
      removeEnvelopeSticker(id) {
        update((design, document) => {
          const previous = assetIds(document);
          design.envelope.stickers = design.envelope.stickers.filter(item => item.id !== id);
          releaseUnusedAssets(document, previous);
        }, t('cardStudio.history.sticker'));
      },
      removeElement(id, reason) {
        this.removeElements([id], reason);
      },
      removeElements(ids, reason) {
        if (studio.#page(studio.#document().cardStudio).elements.some(item => ids.includes(item.id) && item.locked)) return;
        updateLayers((design, document) => {
          const previous = assetIds(document);
          const page = studio.#page(design);
          page.elements = page.elements.filter(item => !ids.includes(item.id));
          releaseUnusedAssets(document, previous);
        },
          t(reason === 'cut' ? 'cardStudio.history.cut' : 'cardStudio.history.delete'));
        if (ids.includes(studio.#selection) || studio.#selectedIds.some(id => ids.includes(id))) studio.#select(null);
      },
      duplicate(id) {
        this.duplicateElements([id]);
      },
      duplicateElements(ids) {
        const design = studio.#document().cardStudio;
        const sources = studio.#pageDesign(design).card.elements.filter(item => ids.includes(item.id));
        if (sources.length) insertCopy(sources, t('cardStudio.history.duplicate'));
      },
      paste: sources => insertCopy(sources, t('cardStudio.history.paste')),
      ...createLayerActions({
        update: updateLayers, find, page: design => studio.#page(design), selectMany: ids => studio.#selectMany(ids),
      }),
      async replacePhoto(id, file) {
        try {
          if (find(studio.#document().cardStudio, id)?.locked) return;
          const assetId = await studio.#host.upload(file);
          update((design, document) => {
            const item = find(design, id);
            if (!item || item.locked) return;
            const previous = item.props.assetId;
            if (!document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ assetId, kind: 'image' });
            Object.assign(item.props, { assetId, focusX: .5, focusY: .5, zoom: 1 });
            if (previous) releaseUnusedAssets(document, [previous]);
          }, t('cardStudio.history.photo'));
        } catch (error) {
          studio.#host.onError(error);
        }
      },
      select: id => {
        studio.#select(id);
        studio.#showTab(studio.#editTab());
        studio.#editor.element.focus({ preventScroll: true });
      },
      showTab(tab, key) {
        if (tab === 'stickers' && isEnclosedSticker(key)) selectedSticker = key;
        if (groupOf(tab) === 'utilities') studio.#utilityListOpen = false;
        studio.#showTab(tab);
      },
      // Nhạc nền: một bài trong thư viện hoặc tệp người gửi tải từ máy; đổi nguồn thì bỏ khai báo tệp cũ.
      setMusicTrack(trackId) {
        void studio.#planNudge('music');
        update((design, document) => {
          const previous = design.music?.assetId;
          design.music = { trackId };
          if (previous) releaseUnusedAssets(document, [previous]);
        }, t('cardStudio.music.history'));
      },
      async uploadMusic(file) {
        if (pendingItems.has('music')) return;
        void studio.#planNudge('music');
        const token = Symbol();
        pendingItems.set('music', token);
        studio.#renderPanel(true);
        try {
          const assetId = await studio.#host.uploadMusic(file);
          if (studio.#signal.aborted || pendingItems.get('music') !== token) return;
          const title = file.name.replace(/\.[^.]+$/, '').trim().slice(0, CARD_MUSIC_LIMITS.title);
          update((design, document) => {
            const previous = design.music?.assetId;
            design.music = { assetId, ...(title ? { title } : {}) };
            declareMedia(document, assetId, 'music');
            if (previous && previous !== assetId) releaseUnusedAssets(document, [previous]);
          }, t('cardStudio.music.history'));
        } catch (error) {
          if (!studio.#signal.aborted) studio.#host.onError(error);
        } finally {
          if (pendingItems.get('music') === token) pendingItems.delete('music');
          if (!studio.#signal.aborted) studio.#renderPanel(true);
        }
      },
      musicPending: () => pendingItems.has('music'),
      renameMusic(title) {
        update(design => { if (design.music?.assetId) design.music.title = title; }, t('cardStudio.music.history'), { merge: 'music.title' });
      },
      removeMusic() {
        update((design, document) => {
          const previous = design.music?.assetId;
          delete design.music;
          if (previous) releaseUnusedAssets(document, [previous]);
        }, t('cardStudio.music.history'));
      },
      refreshPanel: () => studio.#renderPanel(true),
      syncView: () => studio.#syncView(),
      playOpen: () => studio.#playOpen(),
      previewOpening: () => studio.#playOpen({ previewEffect: true, silent: true, focus: false }),
    };
  }

  #templateTools(fields) {
    const mode = fields.querySelector('[data-set-mode]');
    const cover = fields.querySelector('[data-editor-action="set-cover"]');
    if (!mode || !cover) return;
    const toggle = html('button', 'cs-top-button is-icon-only cs-template-tools', icon('sliders', 18));
    toggle.type = 'button';
    const label = message('admin.studioCatalog.templateTools');
    setAttr(toggle, 'title', label);
    setAttr(toggle, 'aria-label', label);
    const menu = html('div', 'cs-set-options', mode, cover);
    menu.setAttribute('role', 'group');
    setAttr(menu, 'aria-label', label);
    fields.append(toggle, menu);
    const compact = globalThis.matchMedia('(max-width: 1000px)');
    const layout = () => {
      if (menu.matches(':popover-open')) menu.hidePopover();
      toggle.hidden = !compact.matches;
      menu.popover = compact.matches ? 'auto' : null;
      toggle.popoverTargetElement = compact.matches ? menu : null;
    };
    const place = () => {
      const box = toggle.getBoundingClientRect();
      menu.style.top = box.bottom + 6 + 'px';
      menu.style.left = Math.max(6, Math.min(box.left, globalThis.innerWidth - 260)) + 'px';
    };
    menu.addEventListener('beforetoggle', event => {
      if (event.newState === 'open') place();
    });
    cover.addEventListener('click', () => {
      if (menu.matches(':popover-open')) menu.hidePopover();
    });
    compact.addEventListener('change', layout, { signal: this.#signal });
    globalThis.addEventListener('resize', () => {
      if (menu.matches(':popover-open')) place();
    }, { signal: this.#signal });
    layout();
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
    const brand = html('div', 'cs-topbar__brand');
    this.#host.mountEditorHeader(brand, this.#signal);
    if (this.#host.catalogEditor) this.#templateTools(this.#host.title);
    const secondary = [];
    if (this.#host.publishTemplate) {
      const more = html('button', 'cs-top-button is-icon-only cs-top-more', icon('more', 20));
      more.type = 'button';
      setAttr(more, 'aria-label', message('cardStudio.canvas.more'));
      setAttr(more, 'title', message('cardStudio.canvas.more'));
      const publish = action('publish-template', message('creator.publishTemplate'), { icon: 'upload' });
      const menu = html('div', 'cs-top-options', publish);
      menu.popover = 'auto';
      more.popoverTargetElement = menu;
      menu.addEventListener('beforetoggle', event => {
        if (event.newState !== 'open') return;
        const rect = more.getBoundingClientRect();
        menu.style.top = rect.bottom + 6 + 'px';
        menu.style.right = Math.max(8, globalThis.innerWidth - rect.right) + 'px';
      });
      publish.addEventListener('click', () => {
        if (menu.matches(':popover-open')) {
          menu.hidePopover();
          more.focus({ preventScroll: true });
        }
      });
      secondary.push(more, menu);
    }
    return html('header', 'cs-topbar',
      brand,
      html('div', 'cs-topbar__start', action('studio', this.#host.backLabel, { icon: 'back', iconOnly: true, className: 'is-ghost' }),
        html('div', 'cs-topbar__doc', this.#host.title, this.#host.status)),
      html('div', 'cs-topbar__end',
        html('div', 'cs-topbar__history',
          action('undo', message('editor.actions.undo'), { icon: 'undo', iconOnly: true }),
          action('redo', message('editor.actions.redo'), { icon: 'redo', iconOnly: true })),
        html('div', 'cs-topbar__actions',
          this.#host.saveLabel ? action('save-draft', this.#host.saveLabel, { icon: 'save', compact: true, className: 'is-preview' }) : null,
          action('preview', message('cardStudio.top.preview'), { icon: 'eye', compact: true, className: 'is-preview' }),
          ...secondary,
          this.#host.publishLabel ? action('publish', this.#host.publishLabel, { icon: 'send', className: 'is-primary editor-primary' }) : null)));
  }

  #rail;
  #panelTitle;
  #effectPreview;
  #panelBody;
  #canvasView;

  // Các mục của một nhóm theo loại thiệp; nhóm đổi theo phần (Thiết kế, Thành phần, Các lớp) chỉ giữ mục của phần
  // đang chọn ở thanh phía trên canvas, trừ khi phần đó không có mục nào (ví dụ Các lớp của phong thư thiệp mời).
  #groupTabs(group) {
    const design = this.#document().cardStudio;
    const tabs = GROUPS[group].filter(tab => tabAllowed(tab, design) &&
      !(tab === 'seal' && (design.envelope.packaging || design.envelope.delivery === 'red-packet')));
    if (!STAGED_GROUPS.has(group)) return tabs;
    const stage = stageOf(this.#tab) ?? 'card';
    const staged = tabs.filter(tab => stageOf(tab) === stage);
    return staged.length ? staged : tabs;
  }

  #railItem(tab) {
    const label = message(`cardStudio.tf.group.${tab}`);
    const button = html('button', 'cs-rail__item', icon(RAIL_ICONS[tab] ?? tab, 18), caption('span', 'cs-rail__label', label));
    button.type = 'button';
    button.dataset.tab = tab;
    button.setAttribute('aria-controls', 'card-studio-settings');
    setAttr(button, 'aria-label', label);
    setAttr(button, 'title', label);
    button.addEventListener('click', () => {
      if (groupOf(this.#tab) === tab) {
        if (this.#horizontalRail.matches) this.#setPanelCollapsed(!this.element.hasAttribute('data-panel-collapsed'));
        return;
      }
      const next = this.#groupTabs(tab)[0];
      if (tab === 'utilities') this.#utilityListOpen = true;
      // Đổi nhóm trên thanh bên thì bỏ chọn phần tử để hiện danh sách của nhóm; riêng Nội dung giữ phần tử đang sửa.
      if (next !== 'card') this.#select(null);
      if (next === 'draw' && !this.#customPage()) this.#detailsPage = 'hub';
      this.#showTab(next);
    }, { signal: this.#signal });
    this.#railButtons.push(button);
    return button;
  }

  #body() {
    this.#rail = html('nav', 'cs-rail');
    setAttr(this.#rail, 'aria-label', message('cardStudio.rail.label'));
    const groups = Object.keys(GROUPS).filter(group => this.#groupTabs(group).length);
    this.#rail.append(...groups.map(group => this.#railItem(group)));
    // A rotation or DevTools resize changes how many tools fit without
    // selecting another tab. Keep the selected tool in view on that change.
    const railResize = new ResizeObserver(() => {
      this.#keepRailItemVisible(this.#rail.querySelector('[aria-current="true"]'));
    });
    railResize.observe(this.#rail);
    this.#signal.addEventListener('abort', () => railResize.disconnect(), { once: true });
    this.#rail.style.setProperty('--rail-count', this.#railButtons.length);
    this.#panelTitle = html('h2', 'cs-panel__title');
    this.#panelBody = html('div', 'cs-panel__body');
    this.#panelBody.id = 'card-studio-settings';
    keepFieldVisible(this.element, this.#panelBody, this.#signal);
    this.#effectPreview = html('button', 'cs-tool is-primary', icon('play', 16), caption('span', '', message('cardStudio.effects.try')));
    this.#effectPreview.type = 'button';
    setAttr(this.#effectPreview, 'aria-label', message('cardStudio.effects.try'));
    setAttr(this.#effectPreview, 'title', message('cardStudio.effects.try'));
    this.#effectPreview.hidden = true;
    this.#effectPreview.addEventListener('click', () => {
      if (this.#horizontalRail.matches) this.#setPanelCollapsed(true);
      this.#playOpen({ previewEffect: true, focus: false });
    }, { signal: this.#signal });
    this.#panelToggle = html('button', 'cs-panel__toggle', icon('collapse', 18));
    this.#railToggle = html('button', 'cs-rail__expand', icon('chevrons', 18), html('span', 'cs-rail__label'));
    for (const button of [this.#panelToggle, this.#railToggle]) {
      button.type = 'button';
      button.setAttribute('aria-controls', this.#panelBody.id);
      button.addEventListener('click', () => {
        const collapsed = !this.element.hasAttribute('data-panel-collapsed');
        this.#setPanelCollapsed(collapsed);
        if (collapsed && button === this.#panelToggle && this.#tab === 'draw') {
          this.#rail.querySelector('[aria-current="true"]')?.focus();
        }
      }, { signal: this.#signal });
    }
    const guide = this.#host.catalogEditor ? null : html('button', 'cs-guide-button',
      icon('question', 16), caption('span', '', message('editor.guide.open')));
    if (guide) {
      guide.type = 'button';
      guide.dataset.editorAction = 'guide';
      setAttr(guide, 'aria-label', message('editor.guide.open'));
    }
    const actions = html('div', 'cs-panel__actions', guide, this.#effectPreview, this.#panelToggle);
    const head = html('div', 'cs-panel__head', this.#panelTitle, actions);
    bindPanelDrag(head, this.element, collapsed => this.#setPanelCollapsed(collapsed), this.#signal);
    const panel = html('aside', 'cs-panel', head, this.#panelBody);
    setAttr(panel, 'aria-label', message('cardStudio.panel.label'));
    this.#canvasView = html('div', 'cs-canvas__view');
    // Khung thiết kế đổi cỡ (xoay máy, thu gọn bảng): phong thư đang phóng to đo lại theo khung mới.
    const resize = new ResizeObserver(() => {
      this.#sizeEnvelope();
      this.#zoomControl?.refresh();
      this.#syncPan();
    });
    resize.observe(this.#canvasView);
    this.#signal.addEventListener('abort', () => resize.disconnect(), { once: true });
    // Vùng thông báo luôn có sẵn (aria-live) để trình đọc màn hình đọc ngay khi thông báo Gói thiệp hiện ra.
    this.#nudgeRegion = html('div', 'cs-plan-nudge-region');
    this.#nudgeRegion.setAttribute('role', 'status');
    this.#nudgeRegion.setAttribute('aria-live', 'polite');
    this.#inkCount = html('span', 'cs-ink-count');
    this.#clearInk = html('button', 'cs-ink-clear', icon('trash', 16), caption('span', '', message('cardStudio.ink.clear')));
    this.#clearInk.type = 'button';
    this.#clearInk.addEventListener('click', () => {
      if (globalThis.confirm(t('cardStudio.ink.confirmClear'))) this.#changeInk([], 'erase');
    }, { signal: this.#signal });
    const inkInfo = html('div', 'cs-ink-info', this.#inkCount, this.#clearInk);
    this.#cardPages = pageStrip({ api: this.#api, signal: this.#signal, assetUrl: this.#host.assetUrl,
      text: element => cardText(this.#document(), element), onSelect: id => this.#selectPage(id) });
    const canvas = html('section', 'cs-canvas', this.#buildCanvasTools(), this.#canvasView, inkInfo, this.#cardPages.element,
      this.#buildZoom(), this.#nudgeRegion);
    setAttr(canvas, 'aria-label', message('cardStudio.canvas.label'));
    canvas.addEventListener('keydown', event => this.#zoomShortcut(event), { signal: this.#signal });
    this.#createViews();
    bindCardBackgroundTap(this.#canvasView, event => this.#cardOpenedFromEnvelope && this.#tab === 'card'
      && !this.#editor.selected.length && !this.#editor.element.hasAttribute('data-multi-mode')
      && !(event.shiftKey || event.ctrlKey || event.metaKey || event.altKey)
      && [this.#canvasView, this.#editor.element, this.#views.flow].includes(event.target), () => {
      const source = this.#editor.visibleCardPose();
      this.#goToStage('envelope', { keepEnvelopeOpen: true });
      this.#experience.returnCardFrom(source);
    }, this.#signal);
    const size = new ResizeObserver(() => this.#zoomControl.refresh());
    size.observe(this.#experience.envelope.body);
    this.#signal.addEventListener('abort', () => size.disconnect(), { once: true });
    const railStack = html('div', 'cs-rail-stack', this.#rail, this.#railToggle);
    const tools = html('div', 'cs-studio__tools', railStack, railPager(this.#rail, this.#signal), panel);
    return html('div', 'cs-studio__body', tools, canvas);
  }

  #changeInk(ink, action) {
    this.#safe(() => this.#host.commit(next => {
      this.#prepareLayers(next.document.cardStudio);
      const page = this.#page(next.document.cardStudio);
      if (ink.length) page.ink = ink;
      else delete page.ink;
    }, t(`cardStudio.ink.history.${action}`)));
  }

  #createViews() {
    const holder = html('div', 'cs-canvas__envelope');
    this.#experience = new CardExperience(holder, {
      assetUrl: this.#host.assetUrl, labels: playerLabels(), signal: this.#signal,
      closeOnEdge: true,
      // Phông nền vẽ ở khung thiết kế (phủ kín khung ở mọi mức thu phóng), không vẽ lại trong cảnh phong thư.
      paintBackground: false,
      // Ô ảnh trống trên thiệp trong phong thư cũng hiện cảnh trời mây như ở khung Thiệp chính.
      photoPlaceholder: true,
      text: cardText, initials: cardInitials,
      recipient: document => (document.bindings?.recipientName ? displayRecipient(document) : ''),
      selectCard: origin => {
        this.#envStickers?.select(null);
        origin.classList.add('is-card-selected');
        this.#editCardTool.hidden = false;
      },
      editItem: (kind, { reveal, origin } = {}) => {
        if (kind === 'card' && !reveal) {
          this.#editInsert(origin);
          return true;
        }
        if (reveal) return false;
        if (kind !== 'decor' && !ENCLOSURE_TABS.has(this.#tab)) return false;
        if (isEnclosedSticker(kind)) this.#api.showTab('stickers', kind);
        else this.#showTab(kind === 'decor' ? kind : itemSections[kind]);
        return true;
      },
      onItemMove: (kind, position) => (kind.startsWith('decor:')
        ? this.#api.patchDecor(kind.slice('decor:'.length), position) : this.#api.patchItem(kind, position)),
      onItemRemove: kind => (kind.startsWith('decor:')
        ? this.#api.removeDecor(kind.slice('decor:'.length)) : this.#api.setItem(kind, null)),
    });
    this.#editCardTool = html('button', 'cs-tool cs-edit-insert', icon('pencil', 16), caption('span', '', message('cardStudio.canvas.editInsert')));
    this.#editCardTool.type = 'button';
    this.#editCardTool.hidden = true;
    this.#editCardTool.addEventListener('click', () => {
      const origin = holder.querySelector('.cs-insert--card.is-card-selected');
      if (origin) this.#editInsert(origin);
    }, { signal: this.#signal });
    this.#experience.element.append(this.#editCardTool);
    holder.addEventListener('pointerdown', event => {
      if (!event.target.closest('.cs-edit-insert, .cs-insert--card')) this.#clearInsert();
    }, { capture: true, signal: this.#signal });
    holder.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !this.#editCardTool.hidden) {
        event.preventDefault();
        holder.querySelector('.cs-insert--card.is-card-selected')?.focus({ preventScroll: true });
        this.#clearInsert();
      }
    }, { signal: this.#signal });
    // Sticker dán trên phong thư: kéo để đổi chỗ, kéo góc để đổi cỡ, kéo nút tròn để xoay.
    // Chọn và kéo sticker được ở mọi bảng khi đang soạn phong thư.
    this.#envStickers = new EnvelopeStickerEditor({
      holder, signal: this.#signal, envelope: () => this.#experience.envelope,
      models: () => this.#document().cardStudio.envelope.stickers.filter(model => !model.hidden),
      enabled: () => this.#viewName() === 'envelope' && !ENCLOSURE_TABS.has(this.#tab),
      onOpen: event => void this.#experience.open({ activation: event }),
      flatten: () => {
        const envelope = this.#experience.envelope;
        const packetBack = envelope.body.hasAttribute('data-red-packet') && envelope.element.dataset.side === 'back';
        envelope.rotateTo(0, packetBack ? 180 : 0);
      },
      label: model => t('cardStudio.envelope.stickerLabel', { name: stickerName(this.#api, model.props.sticker) }),
      onSelect: () => {
        if (this.#viewName() === 'envelope') this.#syncEnvelopeTools();
      },
      onChange: (id, patch, mode) => this.#api.patchEnvelopeSticker(id, patch, mode),
      onRemove: id => this.#api.removeEnvelopeSticker(id),
      texts: { resize: t('cardStudio.envelope.stickerResize'), rotate: t('cardStudio.envelope.stickerRotate') },
    });
    // Cả thao tác kéo nắp và nút mở/đóng đều có thể đổi mặt dán mà không đổi tài liệu.
    let inside = this.#api.insideEnvelope();
    const surface = new MutationObserver(() => {
      this.#envStickers.sync();
      if (this.#viewName() === 'envelope') this.#syncEnvelopeTools();
      const next = this.#api.insideEnvelope();
      if (inside === next) return;
      inside = next;
      this.#envStickers.select(null);
      if (this.#tab === 'envelope-stickers') {
        this.#panel.set.update(this.#pageDesign(this.#document().cardStudio));
      }
    });
    surface.observe(this.#experience.envelope.body, { attributes: true, attributeFilter: ['class'] });
    surface.observe(this.#experience.envelope.element, { attributes: true, attributeFilter: ['data-side'] });
    this.#signal.addEventListener('abort', () => surface.disconnect(), { once: true });
    this.#editor = new CardEditor({
      signal: this.#signal, assetUrl: this.#host.assetUrl,
      text: element => cardText(this.#document(), element),
      placeholder: element => this.#api.placeholder(element),
      labels: { canvas: t('cardStudio.canvas.card'), editText: t('cardStudio.text.inlineLabel') },
      inlineText: model => this.#inlineText(model),
      onTextLimit: this.#api.onTextLimit,
      onTextEnd: () => this.#host.endMerge?.(),
      onFormat: (id, patch, key) => this.#api.updateElement(id, item => Object.assign(item.props, patch), key, key === 'size'),
      onInkChange: (ink, action) => this.#changeInk(ink, action),
      onInkLimit: reason => this.#host.onError(new Error(t(reason === 'split' ? 'cardStudio.ink.splitLimit' : 'cardStudio.ink.limit'))),
      onSelect: (id, ids) => (ids.length > 1 ? this.#selectMany(ids, { fromCanvas: true }) : this.#select(id, { fromCanvas: true })),
      // Thiệp mời: nội dung chi tiết bên dưới rộng đúng bằng thiệp chính đang hiển thị, như người nhận thấy.
      onFit: scale => {
        this.#views?.flow.style.setProperty('--detail-column', Math.round(CARD_SIZE.width * scale) + 'px');
        this.#zoomControl?.refresh();
      },
      onChange: (id, box, mode, format) => this.#api.updateElement(id, item => {
        Object.assign(item, box);
        if (format) Object.assign(item.props, format);
      }, mode, mode === 'nudge'),
      onMove: (changes, mode) => this.#api.moveElements(changes, mode),
      onDelete: (ids, reason) => this.#api.removeElements(ids, reason),
      onDuplicate: ids => this.#api.duplicateElements(ids),
      onReorder: (ids, direction) => this.#api.reorderLayers(ids, direction),
      onAlign: (ids, edge) => this.#api.alignElements(ids, edge),
      onDistribute: (ids, axis) => this.#api.distributeElements(ids, axis),
      onLayerFlag: (ids, key, value) => this.#api.setLayerFlag(ids, key, value),
      onPaste: sources => this.#api.paste(sources),
      onGroup: ids => this.#api.groupElements(ids),
      onUngroup: ids => this.#api.ungroupElements(ids),
      // Nhấp đúp/Enter: gõ ngay trên thiệp; chữ chỉ sửa được ở bảng (uốn cong, ngày giờ sự kiện) thì đưa con trỏ về ô nhập.
      onEditText: id => {
        if (this.#page(this.#document().cardStudio).elements.find(item => item.id === id)?.locked) return;
        if (this.#editor.editText(id)) return;
        this.#select(id);
        this.#setPanelCollapsed(false);
        this.#panelBody.querySelector('textarea, .cs-field input[data-card-binding], .cs-field input')?.focus();
      },
      // Khung ảnh (phần tử Khung ảnh và sticker khung): thả file vào khung, nhấp đúp để chọn ảnh,
      // Backspace/Delete gỡ ảnh để khung trở về ô chờ. Chỉ sticker khung nhận thêm video WebM.
      onDropFiles: (id, files, type) => {
        if (this.#page(this.#document().cardStudio).elements.find(item => item.id === id)?.locked) return;
        const photo = type === 'image';
        const video = file => !photo && Boolean(this.#host.uploadVideo) && (file.type === 'video/webm' || /\.webm$/i.test(file.name));
        const file = files.find(item => /^image\/(png|jpeg|webp)$/.test(item.type) || video(item));
        if (!file) return this.#host.onError(new Error(t('cardStudio.frame.dropUnsupported')));
        this.#select(id);
        void (photo ? this.#api.replacePhoto(id, file) : this.#api.uploadPrints('card', id, [file]));
      },
      onClearFrame: (id, assetId, type) => (type === 'image'
        ? this.#api.updateElement(id, item => {
          item.props.assetId = null;
          delete item.props.occasionPhoto;
        }, 'photo', false)
        : this.#api.editPrint('card', id, assetId, false)),
      onPickFrame: id => {
        if (this.#page(this.#document().cardStudio).elements.find(item => item.id === id)?.locked) return;
        this.#select(id);
        if (globalThis.matchMedia(horizontalRail).matches) this.#setPanelCollapsed(false);
        // Chờ bảng bên vẽ lại xong mới mở hộp chọn ảnh (cú nhấn của người dùng vẫn còn hiệu lực vài giây).
        requestAnimationFrame(() => this.#panelBody.querySelector('[data-frame-upload="card"], [data-photo-upload]')?.click());
      },
    });
    // The font may finish loading after the properties panel was rendered.
    const textFit = new MutationObserver(changes => {
      this.#syncTextHint();
      if (changes.some(change => change.attributeName === 'data-extended' && change.target.closest('.cs-el.is-selected'))) {
        this.#editor.refreshSelectionTools();
      }
    });
    textFit.observe(this.#editor.element, { subtree: true, attributes: true, attributeFilter: ['data-fitted', 'data-extended'] });
    this.#signal.addEventListener('abort', () => textFit.disconnect(), { once: true });
    // Thiệp mời: nội dung chi tiết dựng bằng cùng hàm với trang người nhận, nằm ngay dưới thiệp chính trong khung cuộn.
    const details = html('div', 'cs-canvas__details');
    details.addEventListener('click', event => {
      if (event.target.closest('a, button, video, iframe, input, select, textarea')) return;
      // Nhấn vào trang tự tạo: mở trang đó để soạn như một tấm thiệp.
      const page = event.target.closest('[data-page-id]');
      if (page) {
        const id = event.target.closest('[data-element-id]')?.dataset.elementId;
        this.#openDetailPage(page.dataset.pageId);
        if (id) this.#select(id);
        return;
      }
      const section = event.target.closest('[data-block-id]');
      if (!section) return;
      this.#api.state.detailBlock = section.dataset.blockId;
      this.#showTab('details');
    }, { signal: this.#signal });
    const flow = html('div', 'cs-canvas__flow');
    this.#views = { envelope: holder, card: this.#editor.element, details, flow };
  }

  #clearInsert() {
    if (this.#editCardTool.hidden) return;
    this.#editCardTool.hidden = true;
    this.#experience.element.querySelector('.is-card-selected')?.classList.remove('is-card-selected');
  }

  #editInsert(origin) {
    const source = cardPose(origin);
    this.#goToStage('card', { fromEnvelope: true });
    this.#editor.showFrom(source);
  }

  #select(id, { fromCanvas = false } = {}) {
    if (this.#selection === id && this.#selectedIds.length < 2) return;
    this.#selection = id;
    this.#selectedIds = id ? [id] : [];
    this.#editor.select(id);
    // Keep the canvas still between pointerup and the browser's touch click.
    if (fromCanvas && id && !this.#customPage() && !EDIT_TABS.has(this.#tab)) this.#tab = 'card';
    this.#renderPanel(true);
    this.#syncRail();
  }

  // Chọn nhiều phần tử: bảng trái chuyển sang Gom nhóm, Căn chỉnh và thao tác chung cho cả vùng chọn.
  #selectMany(ids, { fromCanvas = false } = {}) {
    if (ids.length < 2) return this.#select(ids[0] ?? null, { fromCanvas });
    this.#selection = null;
    this.#selectedIds = [...ids];
    this.#editor.select(ids);
    if (fromCanvas && !this.#customPage() && !EDIT_TABS.has(this.#tab)) this.#tab = 'card';
    this.#renderPanel(true);
    this.#syncRail();
  }

  // Trang tự tạo đang mở ở Nội dung chi tiết (mã trang), hoặc null.
  #customPage() {
    if (!['details', 'draw'].includes(this.#tab) || !this.#detailsPage.startsWith('page:')) return null;
    const id = this.#detailsPage.slice('page:'.length);
    return detailCustomPages(this.#document().cardStudio).some(page => page.id === id) ? id : null;
  }

  // Mục hiện thuộc tính khi chọn phần tử: giữ mục soạn đang mở (Ảnh và đường kẻ, Tiện ích, Các lớp), mặc định Nội dung.
  #editTab() {
    if (this.#customPage()) return 'details';
    return EDIT_TABS.has(this.#tab) ? this.#tab : 'card';
  }

  #openDetailPage(id) {
    this.#select(null);
    this.#detailsPage = customPageId(id);
    this.#showTab('details');
  }

  // Thiệp mời: Thiệp chính luôn là trang 'main'; trang tự tạo chỉ soạn trong Nội dung chi tiết.
  #syncPage() {
    if (this.#document().cardStudio.mode !== 'invitation' || this.#pageId === PAPER_ITEM_ID) return;
    const next = this.#customPage() ?? 'main';
    if (next === this.#pageId) return;
    this.#pageId = next;
    this.#selection = null;
    this.#selectedIds = [];
    this.#editor.select(null);
  }

  // Trên máy tính, đổi tab chỉ thay nội dung. Các lệnh cần nhập liệu có thể mở bảng để đặt con trỏ.
  #showTab(tab, { keepPanel = !this.#horizontalRail.matches } = {}) {
    this.#clearInsert();
    const leavingEffects = this.#tab === 'effects' && tab !== 'effects';
    if (leavingEffects) {
      this.#cancelEffectPreview();
      this.#effectPreviewSelection = null;
    }
    this.#experience.closeItem({ restoreFocus: false });
    if (this.#pageId === PAPER_ITEM_ID && !CARD_TABS.has(tab)) this.#pageId = 'main';
    this.#tab = tab;
    this.#syncPage();
    if (keepPanel) this.#syncRail();
    else this.#setPanelCollapsed(false);
    if (tab === 'details' && !this.#customPage() && this.#horizontalRail.matches) {
      this.element.setAttribute('data-panel-tall', '');
    }
    this.#renderPanel(true);
    this.#syncView();
    if (tab === 'draw' && this.#viewName() === 'flow') this.#views.flow.scrollTo({ top: 0 });
  }

  #setPanelCollapsed(collapsed) {
    this.element.removeAttribute('data-panel-tall');
    this.element.toggleAttribute('data-panel-collapsed', collapsed);
    this.#syncRail();
  }

  #syncRail() {
    const collapsed = this.element.hasAttribute('data-panel-collapsed');
    const label = message(collapsed ? 'cardStudio.panel.expand' : 'cardStudio.panel.collapse');
    for (const button of [this.#panelToggle, this.#railToggle]) {
      button.setAttribute('aria-expanded', String(!collapsed));
      setAttr(button, 'aria-label', label);
      setAttr(button, 'title', label);
    }
    setText(this.#railToggle.querySelector('.cs-rail__label'), message(collapsed ? 'cardStudio.rail.expandShort' : 'cardStudio.rail.collapseShort'));
    const active = this.#railButtons.find(node => node.dataset.tab === groupOf(this.#tab));
    for (const node of this.#railButtons) {
      node.setAttribute('aria-current', String(node === active));
      node.setAttribute('aria-expanded', String(node === active && !collapsed));
    }
    this.element.dataset.tab = this.#tab;
    this.#keepRailItemVisible(active);
  }

  #keepRailItemVisible(item) {
    if (!item?.getClientRects().length || !this.#rail.clientWidth) return;
    const control = item.getBoundingClientRect();
    const rail = this.#rail.getBoundingClientRect();
    if (getComputedStyle(this.#rail).flexDirection === 'row') {
      if (control.left < rail.left - 1) this.#rail.scrollLeft += control.left - rail.left;
      else if (control.right > rail.right + 1) this.#rail.scrollLeft += control.right - rail.right;
    } else {
      if (control.top < rail.top) this.#rail.scrollTop += control.top - rail.top - 8;
      else if (control.bottom > rail.bottom) this.#rail.scrollTop += control.bottom - rail.bottom + 8;
    }
  }

  #detailsView = null;
  #detailsSignature = null;

  #renderDetailsView(document) {
    const holder = this.#views.details;
    const flow = this.#views.flow;
    const scroll = flow.scrollTop;
    const design = document.cardStudio;
    const active = this.#api.state.detailBlock;
    // Chỉ vẽ lại khi nội dung chi tiết đổi: sửa phong thư hay thiệp chính không làm bản đồ Google tải lại.
    const signature = JSON.stringify([globalThis.document.documentElement.lang, design.mode, design.details, design.event, design.pages,
      design.card, design.replyCard, document.bindings, document.personalization?.mode]);
    if (signature === this.#detailsSignature && this.#detailsView && holder.isConnected) {
      for (const node of this.#detailsView.element.querySelectorAll('[data-block-id]')) node.classList.toggle('is-selected', node.dataset.blockId === active);
      return;
    }
    this.#detailsSignature = signature;
    const previous = this.#detailsView;
    const invitation = design.mode === 'invitation';
    const mountResponse = this.#replyEnabled(design) ? (host, signal) => {
      const config = design.replyCard;
      if (invitation) mountRsvp(host, { canRespond: true }, { signal, collectName: true, config, preview: true });
      else mountCardReply(host, { gift: { deliveryMode: 'single' }, preview: true, config, signal });
    } : undefined;
    this.#detailsView = renderDetails(document, { assetUrl: this.#host.assetUrl, placeholders: true, mountRsvpSample: mountRsvp,
      responsePage: true, mountResponse, text: element => cardText(document, element) });
    // Bản đồ cùng địa chỉ: đưa khung cũ sang chỗ mới. moveBefore (Chrome 133+) giữ nguyên trang đã tải;
    // trình duyệt chưa hỗ trợ thì dùng khung mới (tải lại một lần).
    if (previous) {
      const frames = new Map([...previous.element.querySelectorAll('iframe.cs-detail__map')].map(frame => [frame.src, frame]));
      for (const frame of this.#detailsView.element.querySelectorAll('iframe.cs-detail__map')) {
        const old = frames.get(frame.src);
        if (!old || typeof frame.parentNode.moveBefore !== 'function' || !old.isConnected) continue;
        frames.delete(frame.src);
        holder.append(this.#detailsView.element);
        frame.parentNode.moveBefore(old, frame);
        frame.remove();
      }
      previous.dispose();
    }
    if (active) this.#detailsView.element.querySelector(`[data-block-id="${active}"]`)?.classList.add('is-selected');
    const mode = detailsMode(document.cardStudio);
    holder.replaceChildren(this.#detailsView.empty
      ? html('p', 'cs-canvas__details-empty', t(mode === 'pages' ? 'cardStudio.page.none' : 'cardStudio.details.emptyView'))
      : this.#detailsView.element);
    flow.scrollTop = scroll;
  }

  // 'flow': thiệp chính của thiệp mời và nội dung chi tiết bên dưới, đúng thứ tự người nhận lướt xem.
  // 'card': thiệp chúc hoặc trang tự tạo đang mở. 'envelope': phong thư và vật phẩm.
  #viewName() {
    if (this.#tab === 'reply') return 'flow';
    if (!CARD_TABS.has(this.#tab)) return 'envelope';
    if (this.#customPage() || this.#pageId === PAPER_ITEM_ID) return 'card';
    return this.#document().cardStudio.mode === 'invitation' ? 'flow' : 'card';
  }

  #syncView() {
    this.#editor.cancelEntrance();
    const name = this.#viewName();
    const view = this.#views[name];
    if (name === 'flow' && this.#editor.element.parentElement !== view) view.replaceChildren(this.#editor.element, this.#views.details);
    if (this.#canvasView.firstElementChild !== view) this.#canvasView.replaceChildren(view);
    this.element.dataset.view = name;
    this.element.toggleAttribute('data-custom-page', Boolean(this.#customPage()));
    const drawing = this.#tab === 'draw';
    this.#editor.setInkMode(drawing ? this.#inkSettings : null);
    // Nhạc nền phát thử khi Mở thử phong thư; sang thiệp chính hay chi tiết thì dừng để soạn trong yên tĩnh.
    if (name !== 'envelope') this.#experience.stopMusic();
    // Thiệp chính và nội dung chi tiết đặt trên cùng phông nền với phong thư, như người nhận thấy.
    applyBackground(this.#canvasView, this.#document().cardStudio.background, this.#host.assetUrl);
    this.#syncStages();
    this.#envelopeTools.hidden = name !== 'envelope';
    if (name === 'envelope') this.#cardOpenedFromEnvelope = false;
    this.#closeTool.hidden = name !== 'envelope' && !this.#cardOpenedFromEnvelope;
    // Chọn nhiều chỉ dành cho phần tử trên thiệp; trang Lời hồi đáp không có phần tử để chọn.
    this.#multiButton.hidden = name === 'envelope' || drawing || this.#tab === 'reply';
    if (this.#multiButton.hidden) this.#setMultiMode(false);
    if (name !== 'envelope') {
      const hint = drawing ? 'cardStudio.ink.hint' : this.#customPage() ? 'cardStudio.canvas.pageHint'
        : name === 'card' ? 'cardStudio.canvas.cardHint' : 'cardStudio.canvas.flowHint';
      // Trang hồi đáp tự co vừa khung (thanh thu phóng ẩn đi), nên dòng gợi ý nói rõ điều đó.
      setText(this.#canvasHint, message(this.#tab === 'reply' ? 'cardStudio.stage.replyHint' : hint));
      setText(this.#closeTool.querySelector('span'), message('cardStudio.canvas.close'));
      setAttr(this.#closeTool, 'aria-label', message('cardStudio.canvas.close'));
      setAttr(this.#closeTool, 'title', message('cardStudio.canvas.close'));
    }
    const document = this.#document();
    if (name === 'card' || name === 'flow') {
      this.#editor.render(this.#pageDesign(document.cardStudio));
      requestAnimationFrame(() => this.#editor.fit());
    }
    if (name === 'flow') {
      this.#renderDetailsView(document);
      // Nhóm Chi tiết: cuộn tới khối đang soạn, hoặc tới đầu vùng chi tiết ngay dưới thiệp chính.
      if (this.#tab === 'reply') this.#revealResponse();
      if (this.#tab === 'details') requestAnimationFrame(() => {
        const active = this.#api.state.detailBlock;
        const target = active ? this.#views.details.querySelector(`[data-block-id="${active}"]`) : null;
        if (target) target.scrollIntoView({ block: 'nearest' });
        else if (this.#views.flow.scrollTop < this.#views.details.offsetTop - this.#views.flow.clientHeight / 2)
          this.#views.flow.scrollTo({ top: this.#views.details.offsetTop - 12 });
      });
    } else if (name === 'envelope') {
      this.#renderEnvelope(document);
      if (OPEN_TABS.has(this.#tab) && !this.#experience.opened) void this.#openQuietly();
    }
    this.#envStickers?.sync();
    // Mỗi phần có cỡ vừa khung riêng: cập nhật số phần trăm khi đổi giữa phong thư và thiệp.
    requestAnimationFrame(() => {
      this.#zoomControl?.refresh();
      this.#syncPan();
    });
  }

  // Tab Lời hồi đáp chỉ hiện khi thiệp đã bật lời hồi đáp (thiệp mời: đã bật xác nhận tham dự).
  #stages() {
    return ['envelope', 'card', 'reply'];
  }

  #replyEnabled(design) {
    return Boolean(this.#host.publishedReply
      ?? (design.mode === 'invitation' ? cardRsvpEnabled(design) : design.event?.reply));
  }

  #goToStage(stage, { fromEnvelope = false, keepEnvelopeOpen = false } = {}) {
    this.#select(null);
    // Lời hồi đáp: mở thẳng mục soạn, danh sách tiện ích thu gọn thành dòng "Tiện ích / Lời hồi đáp".
    if (stage === 'reply') {
      this.#utilityListOpen = false;
      this.#showTab('reply', { keepPanel: true });
      return;
    }
    this.#cardOpenedFromEnvelope = fromEnvelope;
    if (this.#pageId === PAPER_ITEM_ID) this.#pageId = 'main';
    // Bấm Thiệp chính khi đang soạn trang tự tạo: quay về thiệp chính.
    this.#detailsPage = 'hub';
    // Đang ở Thiết kế, Thành phần hay Các lớp: giữ nhóm, sang mục tương ứng của phần kia.
    // Nhóm khác (hoặc nhóm không có mục cho phần đó): Phong thư mở Thiết kế phong thư, Thiệp chính mở Nội dung.
    const group = groupOf(this.#tab);
    const design = this.#document().cardStudio;
    const twin = STAGE_TWINS[this.#tab];
    const target = fromEnvelope || keepEnvelopeOpen || !STAGED_GROUPS.has(group) ? null
      : twin && stageOf(twin) === stage && tabAllowed(twin, design) ? twin
        : GROUPS[group].find(tab => stageOf(tab) === stage && tabAllowed(tab, design));
    this.#showTab(target ?? stage, { keepPanel: true });
    if (this.#viewName() === 'flow') this.#views.flow.scrollTo({ top: 0 });
  }

  // Thiệp chính, rồi đến các trang người gửi tự tạo (nối tiếp sau nội dung chi tiết).
  #detailPages() {
    const design = this.#document().cardStudio;
    return [{ id: 'main', label: message('cardStudio.page.main') },
      ...detailCustomPages(design).map((page, index) => ({ id: customPageId(page.id), label: customPageTitle(page, index) }))];
  }

  // Đánh dấu tab đang mở; dải trang chỉ hiện ở Thiệp chính của thiệp mời và dựng lại khi danh sách trang đổi.
  #syncStages() {
    if (!this.#pageStrip) return;
    const design = this.#document().cardStudio;
    this.#cardPages?.sync({ design, document: this.#document(), current: this.#pageId,
      visible: design.mode !== 'invitation' && this.#viewName() === 'card' && this.#pageId !== PAPER_ITEM_ID && !this.#customPage() });
    const active = this.#tab === 'reply' ? 'reply' : stageOf(this.#tab);
    for (const button of this.#stageButtons) {
      if (button.dataset.stage === active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
      if (button.dataset.stage === 'reply') button.hidden = !this.#replyEnabled(design);
    }
    // Dải trang chỉ có khi tự thiết kế từng trang (hoặc thiệp cũ đã có trang tự tạo).
    const pagesMode = detailsMode(design) === 'pages';
    this.#pageStrip.hidden = this.#pageId === PAPER_ITEM_ID || design.mode !== 'invitation' || !['flow', 'card'].includes(this.#viewName())
      || this.#tab === 'reply' || (!pagesMode && !detailCustomPages(design).length);
    if (this.#pageStrip.hidden) return;
    this.#pageAdd.hidden = !pagesMode;
    const pages = this.#detailPages();
    const shape = JSON.stringify(pages.map(page => [page.id, typeof page.label === 'string' ? page.label : '']));
    if (shape !== this.#pageShape) {
      this.#pageShape = shape;
      this.#pageStrip.replaceChildren(...pages.map(page => {
        const button = html('button', 'cs-page-chip' + (page.id.startsWith('page:') ? ' is-custom' : ''), caption('span', '', page.label));
        button.type = 'button';
        button.dataset.page = page.id;
        button.addEventListener('click', () => {
          const drawing = this.#tab === 'draw';
          if (page.id === 'main' && !drawing) return this.#goToStage('card');
          this.#select(null);
          this.#detailsPage = page.id === 'main' ? 'hub' : page.id;
          this.#showTab(drawing ? 'draw' : 'details', { keepPanel: true });
        }, { signal: this.#signal });
        return button;
      }), this.#pageAdd, this.#pageTurn, this.#pageOverview);
    }
    this.#pageAdd.disabled = cardPages(design).length >= CARD_LIMITS.pages;
    this.#pageTurn.hidden = pages.length < 2;
    this.#pageOverview.hidden = pages.length < 2;
    const current = this.#customPage() ? this.#detailsPage : 'main';
    for (const chip of this.#pageStrip.querySelectorAll('[data-page]')) {
      if (chip.dataset.page === current) chip.setAttribute('aria-current', 'page');
      else chip.removeAttribute('aria-current');
    }
  }

  refreshPlan() {
    if (this.#signal.aborted) return;
    this.#nudgeRegion?.replaceChildren();
    this.#nudgeShown.clear();
    if (EDIT_TABS.has(this.#tab)) this.#renderPanel();
    if (this.#panelBody && ['effects', 'stickers', 'envelope-stickers', 'card-stickers', 'music'].includes(this.#tab)) {
      const top = this.#panelBody.scrollTop;
      this.#renderPanel(true);
      this.#panelBody.scrollTop = top;
    }
  }

  // Thông báo Gói thiệp: hiện ngay trên khung thiết kế khi người gửi chọn mục thuộc gói, không chặn thao tác,
  // không lấy focus. Người gửi vẫn dùng thử thoải mái; "Đã hiểu" thì không nhắc lại loại đó trong phiên này,
  // và cùng một loại không nhắc lại trong 45 giây. Thiệp đã mở gói thì không báo.
  async #planNudge(kind, id = null, name = '') {
    const plan = this.#host.cardPlan;
    if (!plan?.active || this.#nudgeMuted.has(kind) || !this.#api.planLocked(kind, id)) return;
    if (Date.now() - (this.#nudgeShown.get(kind) ?? 0) < 45_000) return;
    this.#nudgeShown.set(kind, Date.now());
    const status = await this.#host.planStatus?.().catch(() => null);
    if (status?.plan?.paid || this.#signal.aborted || plan !== this.#host.cardPlan || plan.purchasePaused) return;
    const settings = plan.settings;
    const close = (mute = false) => {
      clearTimeout(this.#nudgeTimer);
      if (mute) this.#nudgeMuted.add(kind);
      if (!card.isConnected) return;
      card.classList.add('is-leaving');
      const done = () => card.remove();
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) done();
      else card.addEventListener('animationend', done, { once: true });
    };
    const ok = html('button', 'cs-plan-nudge__ok', t('cardStudio.plan.nudge.ok'));
    ok.type = 'button';
    ok.addEventListener('click', () => close(true));
    const dismiss = html('button', 'cs-plan-nudge__close', icon('close', 16));
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', t('cardStudio.plan.nudge.close'));
    dismiss.title = t('cardStudio.plan.nudge.close');
    dismiss.addEventListener('click', () => close());
    const title = name ? t(`cardStudio.plan.nudge.${kind}`, { name }) : t(`cardStudio.plan.nudge.${kind}Generic`);
    const card = html('div', 'cs-plan-nudge',
      html('span', 'cs-plan-nudge__icon', icon('lock', 18)),
      html('div', 'cs-plan-nudge__body',
        html('p', 'cs-plan-nudge__title', title),
        html('p', 'cs-plan-nudge__text', t('cardStudio.plan.nudge.body', {
          price: { format: 'currency', value: settings.basePriceVnd }, people: settings.baseRecipients })),
        // Đợt sale còn hiệu lực: nhắc % giảm và thời gian còn lại.
        plan.sale && Date.parse(plan.sale.endsAt) > Date.now() ? saleRibbon(plan.sale) : null),
      html('div', 'cs-plan-nudge__actions', ok), dismiss);
    card.dataset.kind = kind;
    card.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    });
    // Tự ẩn sau 10 giây; tạm dừng khi người gửi đang rê chuột hoặc focus vào thông báo.
    const schedule = () => {
      clearTimeout(this.#nudgeTimer);
      this.#nudgeTimer = setTimeout(() => close(), 10_000);
    };
    card.addEventListener('pointerenter', () => clearTimeout(this.#nudgeTimer));
    card.addEventListener('pointerleave', schedule);
    card.addEventListener('focusin', () => clearTimeout(this.#nudgeTimer));
    card.addEventListener('focusout', schedule);
    this.#nudgeRegion.replaceChildren(card);
    schedule();
  }

  #setMultiMode(on) {
    this.#multiButton?.setAttribute('aria-pressed', String(on));
    this.#editor.setMultiMode(on);
  }

  // Thanh thu phóng nổi ở góc khung thiết kế. Ctrl + lăn chuột (chụm hai ngón trên touchpad) và Ctrl + / Ctrl − / Ctrl 0 cũng thu phóng.
  #buildZoom() {
    this.#zoomControl = new ZoomControl({
      signal: this.#signal,
      read: () => {
        const fit = this.#fitScale();
        return { scale: fit ? this.#zoom * fit : this.#zoom, fit: Math.abs(this.#zoom - 1) < .002,
          fill: Math.abs(this.#zoom - this.#fillZoom()) < .002 };
      },
      setScale: scale => {
        const fit = this.#fitScale();
        this.#setZoom(fit ? scale / fit : scale);
      },
      fit: () => this.#setZoom(1),
      fill: () => this.#setZoom(this.#fillZoom()),
    });
    this.#canvasView.addEventListener('wheel', event => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.#canvasView.clientHeight : 1);
      this.#setZoom(this.#zoom * Math.exp(-Math.max(-60, Math.min(60, delta)) * .01), event);
    }, { signal: this.#signal, passive: false });
    bindPinchZoom(this.#canvasView, {
      signal: this.#signal,
      read: at => ({ zoom: this.#zoom, anchor: this.#zoomAnchor(at) }),
      change: (scale, point, anchor) => this.#setZoom(scale, point, anchor),
      cancel: () => this.#editor.cancelGesture(),
    });
    this.#signal.addEventListener('abort', () => {
      cancelAnimationFrame(this.#zoomFrame);
      cancelAnimationFrame(this.#revealFrame);
    }, { once: true });
    this.#bindPan();
    return this.#zoomControl.element;
  }

  // Khung đang cuộn được (phóng to quá cỡ khung): mới có chỗ để kéo.
  #pannable() {
    const scroller = this.#zoomScroller();
    return scroller.scrollWidth > scroller.clientWidth + 1 || scroller.scrollHeight > scroller.clientHeight + 1;
  }

  // Về Vừa khung khi vẫn giữ Ctrl: bỏ con trỏ bàn tay vì không còn chỗ để kéo.
  #syncPan() {
    if (this.#canvasView && !this.#pannable()) this.#canvasView.removeAttribute('data-pan-ready');
  }

  // Kéo khung khi đang phóng to: giữ Ctrl (⌘ trên Mac) rồi kéo chuột trái, hoặc kéo bằng chuột giữa.
  // Lúc kéo khung không xoay phong thư, không chọn hay di chuyển phần tử trên thiệp.
  #bindPan() {
    const view = this.#canvasView;
    const signal = this.#signal;
    let space = false;
    const ready = event => view.toggleAttribute('data-pan-ready',
      Boolean(space || event.ctrlKey || event.metaKey) && !view.hasAttribute('data-panning') && this.#pannable());
    view.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse') ready(event);
    }, { signal });
    view.addEventListener('pointerleave', () => view.removeAttribute('data-pan-ready'), { signal });
    // Nhấn hoặc nhả Ctrl khi chuột đang đứng yên trên khung: đổi con trỏ ngay.
    for (const type of ['keydown', 'keyup']) globalThis.addEventListener(type, event => {
      if (event.code === 'Space') {
        if (type === 'keydown') {
          if (event.isComposing || event.target.closest?.(EDITABLE_FIELD + ',button,a,[role="button"]') ||
              !view.matches(':hover') || !this.#pannable()) return;
          event.preventDefault();
        }
        space = type === 'keydown';
      } else if (event.key !== 'Control' && event.key !== 'Meta') return;
      if (view.matches(':hover')) ready(event);
      else view.removeAttribute('data-pan-ready');
    }, { signal });
    globalThis.addEventListener('blur', () => {
      space = false;
      view.removeAttribute('data-pan-ready');
    }, { signal });
    // Thả chuột sau khi kéo: không để cú bấm đó mở phong thư hay chọn phần tử.
    let swallowClick = false;
    view.addEventListener('click', event => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, { signal, capture: true });
    view.addEventListener('pointerdown', event => {
      swallowClick = false;
      const start = event.button === 1 || (event.button === 0 && (space || event.ctrlKey || event.metaKey));
      if (!start || event.pointerType === 'touch' || !this.#pannable()) return;
      // Chặn ở pha bắt sự kiện: phong thư, sticker và trình chỉnh thiệp không nhận cú nhấn này.
      event.preventDefault();
      event.stopPropagation();
      const scroller = this.#zoomScroller();
      const origin = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
      const pointer = event.pointerId;
      view.setPointerCapture(pointer);
      view.setAttribute('data-panning', '');
      view.removeAttribute('data-pan-ready');
      const moves = new AbortController();
      const move = next => {
        if (next.pointerId !== pointer) return;
        next.preventDefault();
        scroller.scrollLeft = origin.left - (next.clientX - origin.x);
        scroller.scrollTop = origin.top - (next.clientY - origin.y);
      };
      const end = last => {
        if (last.pointerId !== pointer) return;
        moves.abort();
        if (view.hasPointerCapture(pointer)) view.releasePointerCapture(pointer);
        view.removeAttribute('data-panning');
        swallowClick = true;
        ready(last);
      };
      const options = { signal: AbortSignal.any([signal, moves.signal]), capture: true };
      view.addEventListener('pointermove', move, options);
      view.addEventListener('pointerup', end, options);
      view.addEventListener('pointercancel', end, options);
      view.addEventListener('lostpointercapture', end, options);
    }, { signal, capture: true });
  }

  // Phím tắt thu phóng khi đang ở khung thiết kế (không áp dụng lúc gõ chữ).
  #zoomShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.isComposing) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const fit = this.#fitScale();
    const scale = fit ? this.#zoom * fit : this.#zoom;
    const action = { '=': 1, '+': 1, '-': -1, '_': -1, '0': 0 }[event.key];
    if (action === undefined) return;
    event.preventDefault();
    if (action === 0) this.#setZoom(1);
    else this.#setZoom(fit ? nextZoomPreset(scale, action) / fit : this.#zoom * (action > 0 ? 1.25 : .8));
  }

  // Tỉ lệ khi vừa khung so với cỡ thật: thiệp theo trình chỉnh thiệp, phong thư theo bề rộng phong thư đang hiển thị.
  #fitScale() {
    if (this.#viewName() !== 'envelope') return this.#editor?.fitScale ?? 0;
    const width = this.#experience?.envelope.body.offsetWidth;
    return width ? width / this.#zoom / ENVELOPE_NATURAL_WIDTH : 0;
  }

  // Đầy khung: thiệp phủ kín khung theo cạnh còn lại; phong thư rộng gần hết bề ngang khung.
  #fillZoom() {
    if (this.#viewName() !== 'envelope') return this.#editor?.fillZoom ?? 1;
    const width = this.#experience?.envelope.body.offsetWidth / this.#zoom;
    return width ? Math.max(1, this.#canvasView.clientWidth * .86 / width) : 1;
  }

  // Chỉ phong thư thu phóng; hiệu ứng nền và nút Nhạc/Hiệu ứng luôn phủ đúng khung đang thấy.
  // Thu nhỏ: khung phong thư giữ cỡ khung thiết kế, phong thư nhỏ lại theo --cs-shrink.
  // Phóng to: khung lớn theo mức phóng để cuộn được (đặt bằng px: Chrome không dựng lại khung chứa container query
  // khi chỉ đổi phần trăm qua biến CSS); --cs-grow cho lớp nền và nút góc biết cỡ khung đang thấy.
  #sizeEnvelope() {
    const holder = this.#views?.envelope;
    if (!holder) return;
    const grow = Math.max(1, this.#zoom);
    holder.style.width = grow > 1 ? `${this.#canvasView.clientWidth * grow}px` : '';
    holder.style.height = grow > 1 ? `${this.#canvasView.clientHeight * grow}px` : '';
    // Phong thư có bề rộng tối đa; nhân theo mức thu phóng để phóng to được cả trên màn hình lớn.
    holder.style.setProperty('--cs-zoom', String(this.#zoom));
    holder.style.setProperty('--cs-shrink', String(Math.min(1, this.#zoom)));
    holder.style.setProperty('--cs-grow', String(grow));
  }

  // Khung đang cuộn khi phóng to: thiệp chính (và trang tự tạo) cuộn trong trình chỉnh thiệp, phong thư cuộn cả khung.
  #zoomScroller() {
    return this.#viewName() === 'envelope' ? this.#canvasView : this.#editor.element;
  }

  // Dùng tọa độ tờ giấy, không dùng tỷ lệ thanh cuộn vì lề thay đổi khi zoom.
  #zoomAnchor(point) {
    const scroller = this.#zoomScroller();
    const paper = scroller.querySelector(this.#viewName() === 'envelope' ? '.cs-env-stage' : '.cs-editor__surround') ?? scroller;
    const box = paper.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    return {
      paper, scroller,
      x: ((point?.clientX ?? frame.left + frame.width / 2) - box.left) / Math.max(1, box.width),
      y: ((point?.clientY ?? frame.top + frame.height / 2) - box.top) / Math.max(1, box.height),
    };
  }

  #setZoom(value, anchor = null, initial = null) {
    const fit = this.#fitScale();
    const min = Math.min(1, fit ? ZOOM_MIN / fit : ZOOM_MIN);
    const max = Math.max(1, Math.min(ZOOM_RELATIVE_MAX, fit ? ZOOM_MAX / fit : ZOOM_MAX));
    const zoom = Math.round(Math.min(max, Math.max(min, value)) * 10000) / 10000;
    const pending = !anchor && this.#zoomPending?.scroller === this.#zoomScroller();
    const ratio = initial ?? (pending ? this.#zoomPending : this.#zoomAnchor(anchor));
    const { paper, scroller } = ratio;
    if (!paper.isConnected || scroller !== this.#zoomScroller()) return;
    cancelAnimationFrame(this.#zoomFrame);
    this.#zoomPending = ratio;
    this.#zoom = zoom;
    this.#canvasView.toggleAttribute('data-zoomed', zoom !== 1);
    this.#sizeEnvelope();
    this.#editor.setZoom(zoom);
    const restore = () => {
      if (!paper.isConnected || this.#zoomScroller() !== scroller) return;
      const box = paper.getBoundingClientRect();
      const frame = scroller.getBoundingClientRect();
      scroller.scrollLeft += box.left + ratio.x * box.width - (anchor?.clientX ?? frame.left + frame.width / 2);
      scroller.scrollTop += box.top + ratio.y * box.height - (anchor?.clientY ?? frame.top + frame.height / 2);
    };
    restore();
    this.#zoomFrame = requestAnimationFrame(() => {
      restore();
      this.#zoomPending = null;
      this.#syncPan();
    });
    this.#zoomControl.refresh();
  }

  #openQuietly() {
    this.#experience.envelope.rotateTo(0, 0);
    void this.#experience.open({ quiet: true });
  }

  #syncEnvelopeTools() {
    const { envelope } = this.#document().cardStudio;
    const packet = envelope.delivery === 'red-packet';
    const wrapped = !packet && Boolean(envelope.packaging);
    const { element, body } = this.#experience.envelope;
    const open = body.matches('.is-opening, .is-open, .is-folding');
    const back = element.dataset.side === 'back';
    if (!open || back) this.#clearInsert();
    const label = (button, key) => {
      setText(button.querySelector('span'), message(key));
      setAttr(button, 'aria-label', message(key));
      setAttr(button, 'title', message(key));
    };
    this.#openTool.hidden = open;
    label(this.#openTool, packet ? 'cardStudio.canvas.openPacket' : wrapped ? 'cardStudio.canvas.openWrap' : 'cardStudio.canvas.open');
    label(this.#closeTool, wrapped ? 'cardStudio.packaging.close' : 'cardStudio.canvas.close');
    const stickers = this.#tab === 'envelope-stickers';
    const both = !wrapped || ['drawer', 'scroll'].includes(body.dataset.packaging);
    const active = stickers && envelope.stickers.find(sticker => sticker.id === this.#envStickers?.selected);
    const hint = back && (!packet || open) ? 'cardStudio.canvas.turnFront'
      : active ? (active.surface === 'inside' ? 'cardStudio.sticker.selectedInside' : 'cardStudio.sticker.selectedOutside')
      : stickers && open ? (both ? 'cardStudio.canvas.insideStickerHint' : 'cardStudio.canvas.placeInside')
      : stickers && packet ? 'cardStudio.delivery.packetStickerHint'
      : stickers ? 'cardStudio.canvas.envelopeStickerHint'
      : open && packet && ENCLOSURE_TABS.has(this.#tab) ? 'cardStudio.delivery.packetItemsHint'
      : open ? (ENCLOSURE_TABS.has(this.#tab) ? 'cardStudio.tf.itemsHint' : 'cardStudio.canvas.selectItem')
      : packet ? 'cardStudio.delivery.studioHint' : wrapped ? 'cardStudio.packaging.studioHint' : 'cardStudio.canvas.envelopeHint';
    setText(this.#canvasHint, message(hint));
  }

  #renderEnvelope(document) {
    const design = document.cardStudio;
    // Chuyển bảng trên cùng bản nháp giữ nguyên các nút đang chạy hiệu ứng mở.
    const locale = currentLocale();
    const redraw = this.#renderedEnvelope?.document !== document || this.#renderedEnvelope.locale !== locale;
    this.#renderedEnvelope = { document, locale };
    const packet = design.envelope.delivery === 'red-packet';
    const stageLabel = this.#stageButtons?.find(button => button.dataset.stage === 'envelope')?.querySelector('span');
    if (stageLabel) setText(stageLabel, message(packet ? 'cardStudio.delivery.red-packet' : 'cardStudio.stage.envelope'));
    if (redraw) this.#clearInsert();
    this.#syncEnvelopeTools();
    if (this.#tab !== 'effects') {
      if (redraw) this.#experience.render(document);
      return;
    }
    const opening = effectiveOpeningEffect(design, element => cardText(document, element));
    const background = cardBackgroundEffect(design);
    const previous = this.#effectPreviewSelection;
    // Undo and remote edits may change the artwork and the opening in the same update.
    const { openEffect, backgroundEffect, ...artwork } = design;
    const content = JSON.stringify([artwork, document.bindings, document.personalization, document.assets]);
    const settings = JSON.stringify([openEffect, backgroundEffect]);
    this.#effectPreviewSelection = { kind: opening, content, settings };
    if (!previous && this.#experience.opened) {
      if (redraw) this.#experience.render(document);
      return;
    }
    const changed = !previous || previous.kind !== opening;
    const reuse = previous?.content === content;
    if (reuse) {
      if (previous.settings === settings) return;
      this.#experience.updateEffects(document, { openingChanged: changed });
    } else {
      if (changed) this.#experience.reset({ restoreFocus: false });
      this.#experience.render(document);
    }
    if (!changed) return;
    this.#cancelEffectPreview();
    if (opening === 'none' && !background.kinds.length && !background.assetId) {
      if (reuse) this.#experience.reset({ restoreFocus: false });
      return;
    }
    if (reuse) return this.#api.previewOpening();
    // Newly mounted inserts need their first layout before the preview starts.
    this.#effectPreviewFrame = requestAnimationFrame(() => {
      this.#effectPreviewFrame = null;
      if (this.#tab === 'effects' && !this.#signal.aborted) this.#api.previewOpening();
    });
  }

  #cancelEffectPreview() {
    if (this.#effectPreviewFrame === null) return;
    cancelAnimationFrame(this.#effectPreviewFrame);
    this.#effectPreviewFrame = null;
  }

  #playOpen(options) {
    if (this.#viewName() !== 'envelope') this.#showTab('effects');
    this.#cancelEffectPreview();
    this.#experience.reset({ restoreFocus: false, keepAmbience: options?.previewEffect });
    this.#experience.envelope.rotateTo(0, 0);
    void this.#experience.open(options);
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
    this.#stageButtons = this.#stages().map(stage => {
      const button = html('button', 'cs-stage-tab', icon(stage, 17), caption('span', '', message(`cardStudio.stage.${stage}`)));
      button.type = 'button';
      button.dataset.stage = stage;
      button.addEventListener('click', () => this.#goToStage(stage), { signal: this.#signal });
      return button;
    });
    const stageBar = html('nav', 'cs-stage-tabs', ...this.#stageButtons);
    setAttr(stageBar, 'aria-label', message('cardStudio.stage.label'));
    this.#pageAdd = html('button', 'cs-page-chip cs-page-chip--add', icon('plus', 15), caption('span', '', message('cardStudio.page.add')));
    this.#pageAdd.type = 'button';
    setAttr(this.#pageAdd, 'aria-label', message('cardStudio.page.add'));
    setAttr(this.#pageAdd, 'title', message('cardStudio.page.add'));
    // Thêm trang: mở bảng Chi tiết ở bộ chọn trang (trang trắng hoặc trang mẫu A4).
    this.#pageAdd.addEventListener('click', () => {
      this.#select(null);
      this.#detailsPage = 'hub';
      this.#showTab('details', { keepPanel: false });
      requestAnimationFrame(() => {
        const picker = this.#panelBody.querySelector('[data-page-templates]');
        picker?.scrollIntoView({ block: 'nearest' });
        picker?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
      });
    }, { signal: this.#signal });
    this.#pageTurn = html('button', 'cs-page-chip', icon('sliders', 15), caption('span', '', message('cardStudio.turn.title')));
    this.#pageTurn.type = 'button';
    this.#pageTurn.addEventListener('click', () => {
      this.#select(null);
      this.#showTab(this.#customPage() ? 'details' : 'card', { keepPanel: false });
      const fold = this.#panelBody.querySelector('[data-page-transition]');
      if (!fold) return;
      fold.open = true;
      fold.querySelector('select')?.focus({ preventScroll: true });
      fold.scrollIntoView({ block: 'nearest' });
    }, { signal: this.#signal });
    this.#pageStrip = html('div', 'cs-page-strip');
    bindDetailStrip(this.#pageStrip, this.#api);
    this.#pageOverview = pageOverview(this.#api, id => {
      const target = id === 'main' ? id : customPageId(id);
      [...this.#pageStrip.querySelectorAll('.cs-page-chip[data-page]')].find(chip => chip.dataset.page === target)?.click();
    });
    this.#pageStrip.setAttribute('role', 'group');
    setAttr(this.#pageStrip, 'aria-label', message('cardStudio.page.strip'));
    this.#pageStrip.hidden = true;
    const flip = tool(message('cardStudio.canvas.flip'), 'flip', () => {
      const envelope = this.#experience.envelope;
      const side = envelope.element.dataset.side;
      envelope.rotateTo(0, side === 'back' ? 0 : 180);
    }, '', true);
    const front = tool(message('cardStudio.canvas.front'), 'rotate', () => {
      const packet = this.#document().cardStudio.envelope.delivery === 'red-packet';
      this.#experience.envelope.rotateTo(0, packet && !this.#experience.opened ? 180 : 0);
    }, '', true);
    flip.append(caption('span', 'cs-tool__mobile-label', message('cardStudio.canvas.turn')));
    front.append(caption('span', 'cs-tool__mobile-label', message('cardStudio.canvas.resetView')));
    this.#openTool = tool(message('cardStudio.canvas.open'), 'play', () => this.#playOpen(), 'is-primary');
    this.#envelopeTools = html('div', 'cs-envelope-tools', this.#openTool, html('div', 'cs-envelope-angle', flip, front));
    this.#envelopeTools.setAttribute('role', 'group');
    setAttr(this.#envelopeTools, 'aria-label', message('cardStudio.tab.envelope'));
    this.#closeTool = tool(message('cardStudio.canvas.close'), 'close', () => {
      this.#cancelEffectPreview();
      if (this.#viewName() === 'envelope') this.#experience.closeFromStudio();
      else {
        this.#experience.reset({ restoreFocus: false, animateSeal: true });
        this.#goToStage('envelope');
      }
    }, 'cs-tool--close');
    this.#canvasHint = html('p', 'cs-canvas__hint');
    // Chọn nhiều bằng chạm (màn cảm ứng không có phím Shift): bật thì mỗi lần chạm thêm/bớt một phần tử.
    this.#multiButton = tool(message('cardStudio.selection.multi'), 'select-multi', () => {
      const on = this.#multiButton.getAttribute('aria-pressed') !== 'true';
      this.#setMultiMode(on);
    }, 'cs-tool--multi');
    this.#multiButton.setAttribute('aria-pressed', 'false');
    const actions = html('div', 'cs-canvas__actions', this.#envelopeTools, this.#closeTool);
    return html('div', 'cs-canvas__tools', stageBar, actions, this.#multiButton, this.#canvasHint, this.#pageStrip);
  }

  #syncTextHint() {
    const hint = this.#panelBody.querySelector('.cs-text-fit-hint .cs-field__hint');
    if (!hint) return;
    const box = this.#editor.element.querySelector('.cs-el.is-selected .cs-el__text');
    if (box?.dataset.fitted) {
      setText(hint, message('cardStudio.text.autoFit', { size: parseFloat(box.style.fontSize), actual: box.dataset.fitted }));
    } else if (box?.hasAttribute('data-extended')) {
      setText(hint, message('cardStudio.text.extended'));
    }
  }

  // Bảng trái: nhóm công cụ hiện tại, hoặc thuộc tính element đang chọn khi chỉnh thiệp chính.
  #renderPanel(force = false) {
    const raw = this.#document().cardStudio;
    const design = this.#tab === 'effects' ? raw : this.#pageDesign(raw);
    if (this.#tab === 'draw') {
      const strokes = design.card.ink ?? [];
      this.#clearInk.disabled = !strokes.length;
      setText(this.#inkCount, message('cardStudio.ink.usage', {
        strokes: strokes.length, maxStrokes: INK_LIMITS.strokes,
        points: strokes.reduce((n, stroke) => n + stroke.points.length / 2, 0), maxPoints: INK_LIMITS.points,
      }));
    }
    const editing = EDIT_TABS.has(this.#tab) || (this.#tab === 'details' && Boolean(this.#customPage()));
    this.#panelBody.classList.toggle('cs-content-panel', editing);
    const model = editing && this.#selection ? design.card.elements.find(item => item.id === this.#selection) : null;
    const many = editing && this.#selectedIds.length > 1
      ? design.card.elements.filter(item => this.#selectedIds.includes(item.id)) : [];
    const grouped = many.length > 1 && Boolean(many[0].group) && many.every(item => item.group === many[0].group);
    const packet = design.envelope.delivery === 'red-packet';
    const wrapped = !packet && Boolean(design.envelope.packaging);
    if ((packet || wrapped) && this.#tab === 'seal') this.#tab = 'envelope';
    if (wrapped && this.#tab === 'envelope') chooseGroup('envelope', 'paper');
    const context = groupOf(this.#tab) === 'design' ? (packet ? ':packet' : wrapped ? ':wrapped' : ':classic') : '';
    const parentKey = `${this.#tab}:${this.#pageId}${this.#tab === 'details' ? `:${this.#detailsPage}` : context}`;
    const key = many.length > 1 ? `selection:${many.map(item => item.id).join(',')}:${grouped}:${many.some(item => item.locked)}`
      : model ? `element:${model.id}:${model.type}:${model.props.binding ?? ''}:${Boolean(model.props.assetId || model.props.occasionPhoto)}:${model.group ?? ''}:${Boolean(model.locked)}`
        : parentKey;
    if (!force && key === this.#panelKey) {
      this.#panel?.set.update(design);
      return;
    }
    const showingProperties = key !== parentKey;
    const pageTools = !showingProperties && this.#tab === 'details' && Boolean(this.#customPage());
    this.#panelBody.classList.toggle('cs-page-controls', pageTools);
    // Chỉ ghi nhớ mục đang mở và vị trí cuộn khi chuyển từ đúng bảng nhóm sang bảng thuộc tính.
    if (showingProperties && this.#panelKey === parentKey) {
      this.#panelBackState = {
        key: parentKey,
        scrollTop: this.#panelBody.scrollTop,
        folds: new Map(Array.from(this.#panelBody.querySelectorAll('details[data-panel-fold]'),
          fold => [fold.dataset.panelFold, fold.open])),
      };
    }
    this.#panelKey = key;
    this.#effectPreview.hidden = this.#tab !== 'effects';
    if (showingProperties) {
      const built = many.length > 1 ? selectionPanel(many, this.#api) : elementPanel(model, this.#api);
      const back = html('button', 'cs-panel__back', icon('back', 16), html('span', '', t(this.#customPage() ? 'cardStudio.panel.backToPage' : 'cardStudio.panel.backToCard')));
      back.type = 'button';
      back.addEventListener('click', () => this.#select(null), { signal: this.#signal });
      this.#panelTitle.replaceChildren(back, html('span', 'cs-panel__name', built.title));
      this.#panel = built;
    } else {
      const panelName = this.#pageId === PAPER_ITEM_ID ? 'cardStudio.tf.section.loose-paper'
        : this.#tab === 'envelope-stickers' ? 'cardStudio.sticker.decorative' : `cardStudio.tf.group.${groupOf(this.#tab)}`;
      this.#panelTitle.replaceChildren(html('span', 'cs-panel__name', t(panelName)));
      // Thiết kế, Thành phần và Các lớp đổi theo phần đang chọn: ghi rõ đang soạn Phong thư hay Thiệp chính.
      const stage = STAGED_GROUPS.has(groupOf(this.#tab)) ? stageOf(this.#tab) : null;
      if (stage) {
        const chip = caption('span', 'cs-panel__stage', message(stage === 'envelope' ? 'cardStudio.stage.envelope' : 'cardStudio.stage.card'));
        chip.dataset.stage = stage;
        // Khoảng trắng để tên đọc được là "Thiết kế Phong thư" (không hiện trong khung flex).
        this.#panelTitle.append(' ', chip);
      }
      this.#panel = this.#tab === 'draw' ? inkPanel(this.#inkSettings) : buildPanel(this.#tab, this.#api);
      if (this.#tab === 'draw' && this.#host.creatorLibrary) {
        const save = html('button', 'btn btn--outline', t('creator.saveInk'));
        const download = html('button', 'btn btn--outline', t('creator.download'));
        save.type = download.type = 'button';
        const share = html('button', 'btn btn--outline', t('creator.shareFreeAsset'));
        const sell = html('button', 'btn btn--outline', t('creator.sellInBundle'));
        share.type = sell.type = 'button';
        const actions = html('div', 'cs-creator-row', save, download, share, sell);
        actions.hidden = true;
        this.#panel.nodes[0].append(actions);
        void this.#host.creatorLibrary.then(client => { if (client?.personal) actions.hidden = false; });
        const selectInk = async useLibrary => {
          try {
            const strokes = structuredClone(this.#page(this.#document().cardStudio).ink ?? []);
            if (!strokes.length) throw new Error(t('creator.noInk'));
            const { inkFile } = await import('../../creator/ink.js');
            if (this.#signal.aborted || !actions.isConnected) return;
            if (useLibrary) {
              const { openLibrary } = await import('../../creator/library.js');
              if (actions.isConnected) openLibrary({ api: await this.#host.creatorLibrary, signal: this.#signal, ink: () => inkFile(strokes) });
            } else {
              const [{ downloadFile }, file] = await Promise.all([import('./panels/surface-control.js'), inkFile(strokes)]);
              if (actions.isConnected) downloadFile(file);
            }
          } catch (error) { this.#host.onError(error); }
        };
        save.addEventListener('click', () => void selectInk(true));
        download.addEventListener('click', () => void selectInk(false));
        share.addEventListener('click', () => void this.#host.resourceIntent?.(share));
        sell.addEventListener('click', () => void this.#host.resourceIntent?.(sell, { sale: true }));
      }
      if (pageTools) {
        const name = html('span', 'cs-panel__page-name');
        this.#panelTitle.append(this.#panel.set.add({ node: name, update: () => {
          const current = this.#detailPages().find(page => page.id === this.#detailsPage);
          name.textContent = name.title = current?.label ?? '';
        } }));
      }
    }
    const group = groupOf(this.#tab);
    const tabs = this.#groupTabs(group);
    if (!tabs.includes(this.#tab)) tabs.push(this.#tab);
    // Thiết kế: các nhóm của Giấy thiệp/Phong thư nằm chung hàng với Niêm phong, Phông nền… nên chỉ còn một tầng chọn.
    const entries = tabs.flatMap(tab => (tab === 'envelope' && wrapped
      ? [['envelope:paper', t('cardStudio.packaging.design')]]
      : designGroups(tab).length
      ? designGroups(tab).map(part => [tab + ':' + part, t('cardStudio.groups.' + part)])
      : [[tab, t('cardStudio.tf.section.' + tab)]]));
    const controls = !showingProperties && entries.length > 1 ? sectionPicker({
      label: t('cardStudio.tf.group.' + group),
      options: entries,
      current: designGroups(this.#tab).length ? this.#tab + ':' + currentGroup(this.#tab) : this.#tab,
      variant: group === 'design' ? 'tabs' : undefined,
      collapsed: group === 'utilities' && !this.#utilityListOpen,
      onExpand: () => {
        this.#utilityListOpen = true;
        this.#renderPanel(true);
        this.#focusSection();
      },
      onSelect: entry => {
        const [tab, part] = entry.split(':');
        if (group === 'utilities') this.#utilityListOpen = false;
        if (part) chooseGroup(tab, part);
        // Đổi nhóm trong cùng bảng: chỉ vẽ lại bảng, không đặt lại phong thư như khi đổi mục.
        if (part && tab === this.#tab) {
          this.#renderPanel(true);
          this.#focusSection();
          return;
        }
        this.#select(null);
        // Mở Chi tiết: về danh sách khối, không mở lại trang tự tạo đang dở.
        if (tab === 'details' || tab === 'draw') this.#detailsPage = 'hub';
        this.#showTab(tab);
        this.#focusSection();
      },
    }) : null;
    this.#panelBody.replaceChildren(...[controls, ...this.#panel.nodes].filter(Boolean));
    this.#panel.set.update(design);
    let scrollTop = 0;
    if (!showingProperties) {
      const backState = this.#panelBackState;
      this.#panelBackState = null;
      if (backState?.key === parentKey) {
        for (const fold of this.#panelBody.querySelectorAll('details[data-panel-fold]')) {
          const open = backState.folds.get(fold.dataset.panelFold);
          if (open !== undefined) fold.open = open;
        }
        scrollTop = backState.scrollTop;
      }
    }
    this.#panelBody.scrollTop = scrollTop;
    if (model?.type === 'text') this.#syncTextHint();
  }

  #focusSection() {
    const selector = this.#horizontalRail.matches ? '.cs-subnav__select'
      : ':is(.cs-subnav__button[aria-pressed="true"], .cs-subnav__trail)';
    this.#panelBody.querySelector(selector)?.focus({ preventScroll: true });
  }

  setCatalogStickers(stickers) {
    this.#host.catalogStickers = stickers;
    this.#api.state.stickerTheme = 'browse';
    this.#api.state.stickerQuery = '';
    this.#renderPanel(true);
  }

  addTemplateField(field) {
    if (!['photo', 'message', 'recipientName', 'senderName'].includes(field)) return false;
    this.#select(null);
    this.#pageId = 'main';
    this.#detailsPage = 'hub';
    this.#showTab('card', { keepPanel: false });
    const id = field === 'photo' ? this.#api.addElement('image') : this.#api.addElement('text', null, undefined, field);
    if (!id) return false;
    const control = this.#panelBody.querySelector(field === 'photo'
      ? '.cs-section:has([data-photo-upload]) .cs-button.is-primary' : '[data-card-binding], textarea');
    control?.focus({ preventScroll: true });
    control?.scrollIntoView({ block: 'nearest' });
    return true;
  }

  previewReturn() {
    const tab = this.#tab, page = this.#pageId, zoom = this.#zoom;
    const ids = [...this.#selectedIds], sticker = this.#envStickers.selected;
    return () => {
      if (this.#signal.aborted || this.#tab !== tab || this.#pageId !== page) return;
      const design = this.#document().cardStudio;
      if (zoom !== this.#zoom) this.#setZoom(zoom);
      if (this.#viewName() === 'envelope') {
        if (this.#envStickers.selected !== sticker && (!sticker || design.envelope.stickers.some(el => el.id === sticker && !el.hidden))) {
          this.#envStickers.select(sticker);
        }
      } else if (ids.length !== this.#selectedIds.length || ids.some((id, i) => this.#selectedIds[i] !== id)) {
        this.#selectMany(ids.filter(id => this.#page(design).elements.some(el => el.id === id)));
      }
    };
  }

  focusEventDetails(expand = false) {
    this.#select(null);
    this.#detailsPage = 'hub';
    this.#showTab('details', { keepPanel: false });
    const fold = this.#panelBody.querySelector('.cs-event-section');
    if (fold) {
      fold.open = expand;
      fold.querySelector('summary')?.focus();
    }
  }

  focusBinding(key) {
    this.#select(null);
    this.#showTab('card', { keepPanel: false });
    const field = this.#panelBody.querySelector(`[data-card-binding="${key}"]`);
    if (field?.closest('details')) field.closest('details').open = true;
    field?.focus();
  }

  /** Dữ liệu đổi (sửa, hoàn tác, khôi phục): cập nhật bảng và canvas, giữ nguyên ô đang gõ. */
  // Nội dung phía trên (thiệp chính, chi tiết) có thể còn cao thêm vài khung hình sau khi dựng:
  // căn lại mỗi khung hình đến khi vị trí đứng yên, và dừng ngay khi người dùng tự cuộn.
  #revealResponse() {
    cancelAnimationFrame(this.#revealFrame);
    const flow = this.#views.flow;
    let expected = null;
    let still = 0;
    const align = (frames) => {
      const response = this.#views.details.querySelector('[data-response-page]');
      if (this.#tab !== 'reply' || !response || (expected !== null && Math.abs(flow.scrollTop - expected) > 1)) return;
      const offset = response.getBoundingClientRect().top - flow.getBoundingClientRect().top;
      if (Math.abs(offset) > 1) {
        flow.scrollTop += offset;
        still = 0;
      } else still += 1;
      expected = flow.scrollTop;
      if (still < 3 && frames < 40) this.#revealFrame = requestAnimationFrame(() => align(frames + 1));
    };
    this.#revealFrame = requestAnimationFrame(() => align(0));
  }

  render() {
    const document = this.#document();
    const design = document.cardStudio;
    this.element.dataset.mode = design.mode;
    if (!(this.#pageId === PAPER_ITEM_ID && design.items.paper) && !cardPages(design).some(page => page.id === this.#pageId))
      this.#pageId = cardPages(design)[0].id;
    // Hoàn tác làm mất trang tự tạo đang mở (hoặc làm nó xuất hiện lại): dựng lại khung theo trang hiện có.
    const before = this.element.dataset.view;
    this.#syncPage();
    if (this.#viewName() !== before) {
      this.#renderPanel(true);
      this.#syncView();
      return;
    }
    this.#syncStages();
    if (this.#selection && !this.#page(design).elements.some(item => item.id === this.#selection)) {
      this.#selection = null;
      this.#selectedIds = [];
      this.#editor.select(null);
    }
    if (this.#selectedIds.length > 1) {
      const kept = this.#selectedIds.filter(id => this.#page(design).elements.some(item => item.id === id));
      if (kept.length !== this.#selectedIds.length) {
        if (kept.length > 1) {
          this.#selectedIds = kept;
          this.#editor.select(kept);
        } else {
          this.#selectedIds = [];
          this.#selection = kept[0] ?? null;
          this.#editor.select(this.#selection);
        }
      }
    }
    this.#renderPanel();
    const view = this.#viewName();
    if (view === 'card' || view === 'flow') this.#editor.render(this.#pageDesign(design));
    if (view === 'flow') {
      const from = this.#views.details.querySelector('[data-response-page]');
      this.#renderDetailsView(document);
      if (!from && this.#tab === 'reply') this.#revealResponse();
    }
    else if (view === 'envelope') {
      this.#renderEnvelope(document);
      this.#envStickers?.sync();
    }
    // Đổi phông nền: khung thiết kế đổi ngay, không giữ màu cũ đến lần đổi tab sau.
    applyBackground(this.#canvasView, design.background, this.#host.assetUrl);
  }
}
