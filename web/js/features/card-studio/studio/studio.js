import { message, onLocaleChange, setAttr, setText, t } from '../../../core/i18n.js';
import { assetIds } from '../../../shared/canvas/index.js';
import { displayRecipient } from '../../../shared/recipient-naming.js';
import { CARD_LIMITS, DETAIL_LIMITS, cardPages, detailSection, createCardDesign, createDetailBlock, createDetails, elementId, pageCard, stickerById } from '../../../shared/card-studio/index.js';
import { cardInitials, cardText, playerLabels } from '../player.js';
import { detailSectionIds, detailsLayout, renderDetails } from '../render/details.js';
import { CardExperience } from '../render/experience.js';
import { html } from '../render/paint.js';
import { CardEditor } from './card-editor.js';
import { addPrize, prizeGroups } from '../../../shared/card-studio/random-gift.js';
import { buildPanel, elementPanel, newElement, newSticker } from './panels.js';
import { icon } from './icons.js';
import { itemSections, sectionPicker } from './section-picker.js';

// Nhóm công cụ nào hiển thị thiệp phóng lớn; còn lại hiển thị phong thư (cùng bộ render với người nhận).
const CARD_TABS = new Set(['card', 'card-fonts']);
// Nhóm công cụ theo loại thiệp: "Nội dung chi tiết" (khối ở vùng cuộn dưới phong thư) chỉ có ở thiệp mời.
// Vật phẩm tương tác (trong phong thư) và khối nội dung chi tiết là hai nhóm tách biệt.
const GROUPS = {
  envelope: ['envelope', 'liner', 'background', 'envelope-stickers'],
  card: ['card', 'card-fonts', 'card-stickers'],
  items: ['items', ...Object.values(itemSections)],
  details: ['details', 'cover', 'event'],
  effects: ['effects'],
  reply: ['reply'],
};
const INVITATION_GROUPS = new Set(['details']);
const groupsFor = mode => Object.keys(GROUPS).filter(group => mode === 'invitation' || !INVITATION_GROUPS.has(group));
const OPEN_TABS = new Set([...GROUPS.items, 'liner']);
const groupOf = tab => Object.keys(GROUPS).find(group => GROUPS[group].includes(tab));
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
  #tab;
  #selection = null;
  #pageId = 'main';
  #panel = null;
  #panelKey = '';
  #railButtons = [];
  #panelToggle;
  #viewButtons = [];
  // Thiệp mời: thanh các bước Bìa → Phong thư → Thiệp → Nội dung (hoặc Mục lục và từng trang con).
  #stepBar = null;
  #stepShape = '';
  #detailsPage = 'hub';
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
   *   backLabel: object, publishLabel: object }} host
   */
  constructor(host) {
    this.#host = host;
    this.#signal = host.signal;
    this.#api = this.#createApi();
    this.element = html('section', 'cs-studio');
    this.element.append(this.#topbar(), ...host.notices, this.#body());
    this.#showTab('envelope');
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
      if (!(target instanceof Element) || (!this.element.contains(target) && target !== document.body)) return;
      if (!command && this.#viewName() !== 'card') return;
      if ([...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some(dialog => dialog.getClientRects().length)) return;
      if (this.#viewName() === 'card') {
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

  #page(design) {
    return pageCard(design, this.#pageId);
  }

  #pageDesign(design) {
    return { ...design, card: this.#page(design) };
  }

  #selectPage(id) {
    this.#pageId = id;
    this.#select(null);
    this.#showTab('card');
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
    const find = (design, id) => cardPages(design).flatMap(page => pageCard(design, page.id).elements).find(item => item.id === id);
    const pageUpdate = (mutate, options) => update((design, document) => {
      design.pages ??= cardPages(design);
      mutate(design, document);
    }, t('cardStudio.tf.pages'), options);
    const insertCopy = (source, label) => {
      const offset = value => Math.min(CARD_LIMITS.coordinate, value + 18);
      const copy = { ...structuredClone(source), id: elementId(), x: offset(source.x), y: offset(source.y), locked: false };
      update((design, document) => {
        const elements = studio.#page(design).elements;
        const index = elements.findIndex(item => item.id === source.id);
        elements.splice(index < 0 ? elements.length : index + 1, 0, copy);
        declareImages(document, [copy.props.assetId, ...(copy.props.photoAssetIds ?? []),
          ...(copy.props.prizes ?? []).map(prize => prize.assetId)].filter(Boolean));
      }, label);
      if (find(studio.#document().cardStudio, copy.id)) studio.#select(copy.id);
    };
    const pendingItems = new Map();
    const photoCollection = (design, target, id) => {
      const item = target === 'card' ? find(design, id) : design.envelope.stickers.find(candidate => candidate.id === id);
      if (!item) return null;
      return item.props.kind === 'album' || item.props.sticker === 'instant-print' || stickerById(item.props.sticker)?.photoWindow ? item : null;
    };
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
    const writeItem = (key, item, mediaKind) => update((design, document) => {
      const old = design.items[key];
      const previous = [old?.assetId, old?.posterId].filter(Boolean);
      if (item) {
        const { x, y, rotation, color, message, caption, frame, posterId, animate } = old ?? {};
        const style = { record: { color, message }, photo: { caption, frame }, video: { posterId }, sticker: { animate } }[key];
        const settings = Object.fromEntries(Object.entries({ x, y, rotation, ...style }).filter(([, value]) => value !== undefined));
        design.items[key] = { ...settings, ...item };
      } else if (key === 'card') design.items.card.enabled = false;
      else delete design.items[key];
      if (mediaKind) {
        if (mediaKind !== 'image' && document.schemaVersion < 3)
          document.schemaVersion = document.registryVersion = 3;
        if (!document.assets.some(asset => asset.assetId === item.assetId))
          document.assets.push({ assetId: item.assetId, kind: mediaKind });
      }
      releaseUnusedAssets(document, previous);
    }, t('cardStudio.packet.history'));
    const state = { stickerTheme: 'all', detailBlock: null };
    const detailLabel = t('cardStudio.details.history');
    const findBlock = (design, id) => design.details?.blocks.find(block => block.id === id);
    const declareMedia = (document, assetId, kind) => {
      if (document.schemaVersion < 3) document.schemaVersion = document.registryVersion = 3;
      if (!document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ assetId, kind });
    };
    return {
      state,
      detailsPage: () => studio.#detailsPage,
      showDetailsPage(page) {
        studio.#detailsPage = page;
        studio.#showTab('details');
      },
      // Trường chung của vùng nội dung chi tiết: cách trình bày, bìa, tiêu đề các trang con, lời ký tên.
      updateDetails(mutate, options) {
        update(design => {
          if (design.mode !== 'invitation') return;
          design.details ??= { blocks: [] };
          mutate(design.details);
        }, detailLabel, options);
      },
      // Nội dung chi tiết (chỉ thiệp mời): khối ở vùng cuộn dưới phong thư, không phải vật phẩm trong phong thư.
      detailBlocks: () => studio.#document().cardStudio.details?.blocks ?? [],
      seedDetails() {
        update(design => { if (design.mode === 'invitation') design.details = createDetails(); }, detailLabel);
      },
      addDetailBlock(type) {
        const block = createDetailBlock(type);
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
          // Bố cục mục lục: chỉ đổi chỗ với khối liền kề trong cùng trang con.
          const sameSection = block => detailsLayout(design) !== 'hub' || detailSection(block.type) === detailSection(blocks[index].type);
          let target = index + delta;
          while (target >= 0 && target < blocks.length && !sameSection(blocks[target])) target += delta;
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
      async uploadDetailMedia(id, files) {
        const block = findBlock(studio.#document().cardStudio, id);
        if (!block || !files.length) return;
        const kind = { video: 'video', music: 'audio' }[block.type] ?? 'image';
        const upload = { video: studio.#host.uploadVideo, audio: studio.#host.uploadAudio, image: studio.#host.upload }[kind];
        if (!upload) return studio.#host.onError(new Error(t('cardStudio.tf.videoUnavailable')));
        const key = 'detail:' + id;
        if (pendingItems.has(key)) return;
        const token = Symbol();
        pendingItems.set(key, token);
        try {
          const room = block.type === 'photos' ? DETAIL_LIMITS.photos - block.assetIds.length : 1;
          if (room < 1) throw new Error(t('cardStudio.details.photoLimit', { count: DETAIL_LIMITS.photos }));
          const ids = [];
          for (const file of [...files].slice(0, room)) ids.push(await upload(file));
          if (studio.#signal.aborted || pendingItems.get(key) !== token) return;
          update((design, document) => {
            const target = findBlock(design, id);
            if (!target) return;
            if (target.type === 'photos') {
              target.assetIds = [...target.assetIds, ...ids].slice(0, DETAIL_LIMITS.photos);
              declareImages(document, ids);
              return;
            }
            const previous = target.assetId;
            target.assetId = ids[0];
            if (kind === 'image') declareImages(document, [ids[0]]);
            else declareMedia(document, ids[0], kind);
            if (previous) releaseUnusedAssets(document, [previous]);
          }, detailLabel);
        } catch (error) {
          if (!studio.#signal.aborted) studio.#host.onError(error);
        } finally {
          if (pendingItems.get(key) === token) pendingItems.delete(key);
        }
      },
      removeDetailMedia(id, assetId) {
        update((design, document) => {
          const block = findBlock(design, id);
          if (!block) return;
          if (block.type === 'photos') block.assetIds = block.assetIds.filter(item => item !== assetId);
          else if (block.assetId === assetId) block.assetId = null;
          releaseUnusedAssets(document, [assetId]);
        }, detailLabel);
      },
      async addGiftPrize(id, name, file) {
        try {
          const assetId = file ? await studio.#host.upload(file, { prizePhoto: true }) : null;
          if (studio.#signal.aborted) return false;
          const newId = elementId();
          update((design, document) => {
            const prizes = find(design, id)?.props.prizes;
            if (!prizes) return;
            if (assetId) declareImages(document, [assetId]);
            addPrize(prizes, newId, name, assetId);
          }, t('cardStudio.history.element'));
          return Boolean(find(studio.#document().cardStudio, id)?.props.prizes?.some(entry => entry.id === newId));
        } catch (error) {
          if (!studio.#signal.aborted) studio.#host.onError(error);
          return false;
        }
      },
      async setPrizePhoto(id, prizeId, file) {
        const key = 'prize:' + id + ':' + prizeId;
        const token = Symbol();
        pendingItems.set(key, token);
        try {
          const assetId = file ? await studio.#host.upload(file, { prizePhoto: true }) : null;
          if (studio.#signal.aborted || pendingItems.get(key) !== token) return;
          update((design, document) => {
            const prize = prizeGroups(find(design, id)?.props.prizes ?? []).find(item => item.id === prizeId);
            if (!prize) return;
            const previous = prize.assetId;
            if (assetId) declareImages(document, [assetId]);
            for (const entry of prize.entries) {
              if (assetId) entry.assetId = assetId;
              else delete entry.assetId;
            }
            if (previous) releaseUnusedAssets(document, [previous]);
          }, t('cardStudio.history.photo'));
        } catch (error) {
          if (!studio.#signal.aborted && pendingItems.get(key) === token) studio.#host.onError(error);
        } finally {
          if (pendingItems.get(key) === token) pendingItems.delete(key);
        }
      },
      async setGiftPhoto(file) {
        const token = Symbol();
        pendingItems.set('gift-photo', token);
        try {
          const assetId = await studio.#host.upload(file);
          if (studio.#signal.aborted || pendingItems.get('gift-photo') !== token) return;
          update((design, document) => {
            const gift = design.items.gift;
            if (!gift) return;
            const previous = gift.assetId;
            gift.assetId = assetId;
            declareImages(document, [assetId]);
            if (previous) releaseUnusedAssets(document, [previous]);
          }, t('cardStudio.packet.history'));
        } catch (error) {
          if (!studio.#signal.aborted) studio.#host.onError(error);
        } finally {
          if (pendingItems.get('gift-photo') === token) pendingItems.delete('gift-photo');
        }
      },
      clearGiftPhoto() {
        update((design, document) => {
          const gift = design.items.gift;
          if (!gift?.assetId) return;
          const previous = gift.assetId;
          delete gift.assetId;
          releaseUnusedAssets(document, [previous]);
        }, t('cardStudio.packet.history'));
      },
      setItem(key, item) {
        pendingItems.delete(key);
        if (key === 'video' && !item) pendingItems.delete('poster');
        writeItem(key, item);
      },
      patchItem(key, fields, options) {
        update(design => { if (design.items[key]) Object.assign(design.items[key], fields); }, t('cardStudio.packet.history'), options);
      },
      rotateItem(kind, rotation) {
        const position = studio.#experience.positionAtAngle(kind, rotation);
        this.patchItem(kind, { ...position, rotation }, { merge: 'item.rotation.' + kind });
      },
      async attachPoster(file) {
        const token = Symbol();
        pendingItems.set('poster', token);
        try {
          const assetId = await studio.#host.upload(file);
          if (studio.#signal.aborted || pendingItems.get('poster') !== token) return;
          update((design, document) => {
            const video = design.items.video;
            if (!video) return;
            const previous = video.posterId;
            video.posterId = assetId;
            declareImages(document, [assetId]);
            if (previous) releaseUnusedAssets(document, [previous]);
          }, t('cardStudio.packet.history'));
        } catch (error) {
          if (!studio.#signal.aborted) studio.#host.onError(error);
        } finally {
          if (pendingItems.get('poster') === token) pendingItems.delete('poster');
        }
      },
      async attachItem(key, file) {
        if (pendingItems.has(key)) return;
        const token = Symbol();
        const kind = { record: 'audio', video: 'video', photo: 'image' }[key];
        const upload = { audio: studio.#host.uploadAudio, video: studio.#host.uploadVideo, image: studio.#host.upload }[kind];
        pendingItems.set(key, token);
        try {
          const assetId = await upload(file);
          if (studio.#signal.aborted || pendingItems.get(key) !== token) return;
          writeItem(key, { kind: key, assetId }, kind);
        } catch (error) {
          studio.#host.onError(error);
        } finally {
          if (pendingItems.get(key) === token) pendingItems.delete(key);
        }
      },
      assetUrl: this.#host.assetUrl,
      canUploadVideo: Boolean(this.#host.uploadVideo),
      async uploadPrints(target, id, files) {
        if (!files.length) return;
        const sticker = photoCollection(studio.#document().cardStudio, target, id);
        if (!sticker || (stickerById(sticker.props.sticker)?.photoWindow && files.length !== 1)) return;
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
          if (studio.#signal.aborted || pendingItems.get(key) !== token || !photoCollection(studio.#document().cardStudio, target, id)) return;
          update((design, document) => {
            const camera = photoCollection(design, target, id);
            const previous = camera.props.photoAssetIds ?? [];
            camera.props.photoAssetIds = [...new Set(ids)];
            declareImages(document, camera.props.photoAssetIds);
            releaseUnusedAssets(document, previous);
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
          const camera = photoCollection(design, target, id);
          const ids = camera?.props.photoAssetIds ?? [];
          const index = ids.indexOf(assetId);
          if (index < 0) return;
          if (!earlier) releaseUnusedAssets(document, ids.splice(index, 1));
          else if (index > 0) [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
        }, t('cardStudio.history.photo'));
      },
      design: () => studio.#pageDesign(studio.#document().cardStudio),
      pageId: () => studio.#pageId,
      selectPage: id => studio.#selectPage(id),
      setSelfRecipient(enabled) {
        update((design, document) => {
          if (document.personalization?.mode !== 'list') document.personalization = { version: 1, mode: enabled ? 'self' : 'manual' };
        }, t('cardStudio.history.event'));
      },
      updatePaper(key, value) {
        update(design => { studio.#page(design)[key] = value; }, t('cardStudio.history.card'), { merge: 'page.' + studio.#pageId + '.' + key });
      },
      addPage(kind, templateId) {
        const id = elementId();
        pageUpdate((design, document) => {
          const card = createCardDesign({ templateId: templateId ?? design.templateId, copy: t }).card;
          if (kind === 'blank') card.elements = [];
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
          const copy = structuredClone(pageCard(design, id));
          for (const element of copy.elements) element.id = elementId();
          design.pages.splice(index + 1, 0, { id: copyId, title: design.pages[index].title, card: copy });
        });
        if (cardPages(studio.#document().cardStudio).some(page => page.id === copyId)) studio.#selectPage(copyId);
      },
      changePageOrder(id, direction) {
        pageUpdate(design => {
          const from = design.pages.findIndex(page => page.id === id);
          const to = from + direction;
          if (from >= 0 && to >= 0 && to < design.pages.length) [design.pages[from], design.pages[to]] = [design.pages[to], design.pages[from]];
        });
      },
      removePage(id) {
        if (cardPages(studio.#document().cardStudio).length < 2) return;
        let nextId;
        pageUpdate((design, document) => {
          const before = assetIds(document);
          const index = design.pages.findIndex(page => page.id === id);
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
      update,
      updateBinding: (key, value) => studio.#safe(() => studio.#host.commit(next => { next.document.bindings[key].value = value; },
        t('cardStudio.history.text'), { merge: `binding.${key}` })),
      updateElement: (id, mutate, key, merge = true) => update((design, document) => {
        const item = find(design, id);
        if (!item) return;
        const previous = item.props.assetId;
        const prizePhotos = item.props.prizes?.map(prize => prize.assetId).filter(Boolean);
        mutate(item);
        if (prizePhotos?.length) releaseUnusedAssets(document, prizePhotos);
        if (previous && previous !== item.props.assetId) releaseUnusedAssets(document, [previous]);
      },
        t('cardStudio.history.element'), merge ? { merge: `element.${id}.${key}` } : undefined),
      addElement(kind) {
        const model = newElement(kind, studio.#document().cardStudio);
        update(design => {
          const list = studio.#page(design).elements;
          if (model.type === 'utility') {
            const spots = [325, 565, 85];
            model.y = spots.find(y => !list.some(item => item.type === 'utility' && Math.abs(item.y - y) < 100)) ?? model.y;
          }
          list.push(model);
        }, t('cardStudio.history.add'));
        studio.#select(model.id);
        studio.#showTab(studio.#tab === 'card-fonts' ? 'card-fonts' : 'card');
      },
      addSticker(id, target) {
        const model = newSticker(id, target);
        update(design => { (target === 'envelope' ? design.envelope.stickers : studio.#page(design).elements).push(model); }, t('cardStudio.history.sticker'));
        if (target === 'card') {
          studio.#select(model.id);
          studio.#showTab('card');
        }
      },
      removeElement(id, reason) {
        update((design, document) => {
          const previous = assetIds(document);
          const page = studio.#page(design);
          page.elements = page.elements.filter(item => item.id !== id);
          releaseUnusedAssets(document, previous);
        },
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
          const list = studio.#page(design).elements;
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
        studio.#showTab('card');
        studio.#editor.element.focus({ preventScroll: true });
      },
      selectedTextId: () => studio.#selection,
      selectFontTarget: id => studio.#select(id),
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
    const brand = html('div', 'cs-topbar__brand');
    this.#host.mountEditorHeader(brand, this.#signal);
    return html('header', 'cs-topbar',
      brand,
      html('div', 'cs-topbar__start', action('studio', this.#host.backLabel, { icon: 'back', iconOnly: true, className: 'is-ghost' }),
        html('div', 'cs-topbar__doc', this.#host.title, this.#host.status)),
      html('div', 'cs-topbar__end',
        html('div', 'cs-topbar__history',
          action('undo', message('editor.actions.undo'), { icon: 'undo', iconOnly: true }),
          action('redo', message('editor.actions.redo'), { icon: 'redo', iconOnly: true })),
        html('div', 'cs-topbar__actions',
          action('preview', message('cardStudio.top.preview'), { icon: 'eye', compact: true, className: 'is-preview' }),
          action('publish', this.#host.publishLabel, { icon: 'send', className: 'is-primary editor-primary' }))));
  }

  #rail;
  #panelTitle;
  #panelBody;
  #canvasView;

  #railItem(tab) {
    const label = message(`cardStudio.tf.group.${tab}`);
    const button = html('button', 'cs-rail__item', icon(tab, 18), caption('span', 'cs-rail__label', label));
    button.type = 'button';
    button.dataset.tab = tab;
    button.setAttribute('aria-controls', 'card-studio-settings');
    setAttr(button, 'aria-label', label);
    setAttr(button, 'title', label);
    button.addEventListener('click', () => {
      if (tab === this.#tab) {
        this.#setPanelCollapsed(!this.element.hasAttribute('data-panel-collapsed'));
        return;
      }
      if (tab !== 'card') this.#select(null);
      this.#showTab(tab);
    }, { signal: this.#signal });
    this.#railButtons.push(button);
    return button;
  }

  // Thanh biểu tượng thu gọn (icon + nhãn nhỏ) hoặc mở rộng (icon + tên một hàng); trình duyệt nhớ lựa chọn.
  #railExpander() {
    const key = 'momevia:studio:rail-expanded';
    let expanded = false;
    try { expanded = globalThis.localStorage.getItem(key) === 'true'; } catch { /* Bộ nhớ bị chặn: dùng mặc định. */ }
    const label = caption('span', 'cs-rail__label', message('cardStudio.rail.expand'));
    const button = html('button', 'cs-rail__expand', icon('chevrons', 18), label);
    button.type = 'button';
    const sync = () => {
      this.element.toggleAttribute('data-rail-expanded', expanded);
      button.setAttribute('aria-pressed', String(expanded));
      const text = message(expanded ? 'cardStudio.rail.collapse' : 'cardStudio.rail.expand');
      setText(label, message(expanded ? 'cardStudio.rail.collapseShort' : 'cardStudio.rail.expandShort'));
      setAttr(button, 'aria-label', text);
      setAttr(button, 'title', text);
    };
    button.addEventListener('click', () => {
      expanded = !expanded;
      try { globalThis.localStorage.setItem(key, String(expanded)); } catch { /* Chỉ giữ trong phiên. */ }
      sync();
    }, { signal: this.#signal });
    sync();
    return button;
  }

  #body() {
    this.#rail = html('nav', 'cs-rail');
    setAttr(this.#rail, 'aria-label', message('cardStudio.rail.label'));
    this.#rail.append(...groupsFor(this.#document().cardStudio.mode).map(tab => this.#railItem(tab)), this.#railExpander());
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
      editItem: kind => {
        if (groupOf(this.#tab) !== 'items') return false;
        this.#showTab(itemSections[kind]);
        return true;
      },
      onItemMove: (kind, position) => this.#api.patchItem(kind, position),
      onItemRemove: kind => this.#api.setItem(kind, null),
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
    // Thiệp mời: khung xem vùng nội dung chi tiết, dựng bằng cùng hàm với trang người nhận.
    const details = html('div', 'cs-canvas__details');
    details.addEventListener('click', event => {
      const section = event.target.closest('[data-block-id]');
      if (!section || event.target.closest('a, button, video, iframe, input, select, textarea')) return;
      this.#api.state.detailBlock = section.dataset.blockId;
      this.#showTab('details');
    }, { signal: this.#signal });
    this.#views = { envelope: holder, card: this.#editor.element, details };
  }

  #select(id, { fromCanvas = false } = {}) {
    if (this.#selection === id) return;
    this.#selection = id;
    this.#editor.select(id);
    if (fromCanvas && id) {
      const selected = this.#page(this.#document().cardStudio).elements.find(item => item.id === id);
      if (this.#tab !== 'card-fonts' || selected?.type !== 'text') this.#tab = 'card';
      this.#setPanelCollapsed(false);
    }
    this.#renderPanel(true);
    this.#syncRail();
  }

  #showTab(tab, { keepPanel = false } = {}) {
    if (tab === 'envelope' || tab === 'cover') {
      this.#experience.reset();
      this.#experience.envelope.rotateTo(0, 0);
    } else this.#experience.closeItem();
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
    if (globalThis.matchMedia(horizontalRail).matches) {
      if (control.left < rail.left) this.#rail.scrollLeft += control.left - rail.left - 8;
      else if (control.right > rail.right) this.#rail.scrollLeft += control.right - rail.right + 8;
    } else {
      if (control.top < rail.top) this.#rail.scrollTop += control.top - rail.top - 8;
      else if (control.bottom > rail.bottom) this.#rail.scrollTop += control.bottom - rail.bottom + 8;
    }
  }

  #detailsView = null;

  #renderDetailsView(document) {
    const holder = this.#views.details;
    const scroll = holder.scrollTop;
    this.#detailsView?.dispose();
    this.#detailsView = renderDetails(document, { assetUrl: this.#host.assetUrl, placeholders: true, page: this.#detailsPage,
      onNavigate: page => {
        if (page === this.#detailsPage) return;
        // Bấm khung/nút quay lại ngay trên canvas: đồng bộ thanh các bước và bảng soạn của trang đó.
        this.#detailsPage = page;
        this.#syncSteps();
        this.#renderPanel(true);
      } });
    const active = this.#api.state.detailBlock;
    if (active) this.#detailsView.element.querySelector(`[data-block-id="${active}"]`)?.classList.add('is-selected');
    holder.replaceChildren(this.#detailsView.empty
      ? html('p', 'cs-canvas__details-empty', t('cardStudio.details.emptyView')) : this.#detailsView.element);
    holder.scrollTop = scroll;
  }

  #viewName() {
    if (this.#tab === 'cover') return 'envelope';
    if (groupOf(this.#tab) === 'details') return 'details';
    if (CARD_TABS.has(this.#tab)) return 'card';
    if (this.#tab === 'card-stickers') return 'card';
    return 'envelope';
  }

  #syncView() {
    const name = this.#viewName();
    const view = this.#views[name];
    if (this.#canvasView.firstElementChild !== view) this.#canvasView.replaceChildren(view);
    this.element.dataset.view = name;
    for (const button of this.#viewButtons) button.setAttribute('aria-pressed', String(button.dataset.canvasView === name));
    this.#syncSteps();
    this.#envelopeTools.hidden = name !== 'envelope';
    const hint = groupOf(this.#tab) === 'items' ? 'cardStudio.tf.itemsHint' : {
      card: 'cardStudio.canvas.cardHint', details: 'cardStudio.canvas.detailsHint', envelope: 'cardStudio.canvas.envelopeHint',
    }[name];
    setText(this.#canvasHint, message(hint));
    const document = this.#document();
    if (name === 'details') {
      this.#renderDetailsView(document);
      const active = this.#api.state.detailBlock;
      if (active) requestAnimationFrame(() => this.#views.details.querySelector(`[data-block-id="${active}"]`)?.scrollIntoView({ block: 'nearest' }));
    } else if (name === 'card') {
      this.#editor.render(this.#pageDesign(document.cardStudio));
      requestAnimationFrame(() => this.#editor.fit());
    } else {
      this.#experience.render(document);
      if (OPEN_TABS.has(this.#tab) && !this.#experience.opened) void this.#openQuietly();
    }
  }

  #steps() {
    const design = this.#document().cardStudio;
    const pages = detailsLayout(design) === 'hub' ? ['hub', ...detailSectionIds()] : ['details'];
    return ['cover', 'envelope', 'card', ...pages];
  }

  #activeStep() {
    if (this.#tab === 'cover') return 'cover';
    const view = this.#viewName();
    if (view !== 'details') return view;
    return detailsLayout(this.#document().cardStudio) === 'hub' ? this.#detailsPage : 'details';
  }

  #goToStep(step) {
    if (step === 'cover' || step === 'envelope') this.#select(null);
    if (step === 'cover') this.#showTab('cover');
    else if (step === 'envelope') {
      this.#showTab('envelope', { keepPanel: true });
      this.#openQuietly();
    }
    else if (step === 'card') this.#showTab('card', { keepPanel: true });
    else {
      if (step !== 'details') this.#detailsPage = step;
      this.#showTab('details');
    }
  }

  // Dựng lại nút khi đổi cách trình bày; còn lại chỉ cập nhật bước đang chọn.
  #syncSteps() {
    if (!this.#stepBar) return;
    const steps = this.#steps();
    const shape = steps.join();
    if (shape !== this.#stepShape) {
      this.#stepShape = shape;
      this.#stepBar.replaceChildren(...steps.map((step, index) => {
        const button = html('button', 'cs-step', html('span', 'cs-step__index', String(index + 1)), caption('span', 'cs-step__label', message(`cardStudio.step.${step}`)));
        button.type = 'button';
        button.dataset.step = step;
        button.addEventListener('click', () => this.#goToStep(step), { signal: this.#signal });
        return button;
      }));
    }
    const active = this.#activeStep();
    for (const button of this.#stepBar.children) {
      if (button.dataset.step === active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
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
    const views = this.#document().cardStudio.mode === 'invitation' ? ['envelope', 'card', 'details'] : ['envelope', 'card'];
    this.#viewButtons = views.map(name => {
      const button = tool(message(`cardStudio.tab.${name}`), name, () => {
        if (this.#viewName() === name && name !== 'envelope') return;
        if (name === 'envelope') this.#select(null);
        this.#showTab(name, { keepPanel: true });
      }, 'cs-view-button');
      button.dataset.canvasView = name;
      return button;
    });
    let switcher = html('div', 'cs-view-switch', ...this.#viewButtons);
    switcher.setAttribute('role', 'group');
    setAttr(switcher, 'aria-label', message('cardStudio.canvas.view'));
    if (this.#document().cardStudio.mode === 'invitation') {
      // Thiệp mời soạn theo hành trình người nhận: thanh các bước thay cho nút góc xem.
      this.#viewButtons = [];
      this.#stepBar = html('nav', 'cs-steps');
      setAttr(this.#stepBar, 'aria-label', message('cardStudio.step.label'));
      switcher = this.#stepBar;
    }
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
    const design = this.#pageDesign(this.#document().cardStudio);
    const model = this.#tab === 'card' && this.#selection ? design.card.elements.find(item => item.id === this.#selection) : null;
    const key = model ? `element:${model.id}:${model.type}:${model.props.binding ?? ''}:${Boolean(model.props.assetId)}`
      : `${this.#tab}:${this.#pageId}${this.#tab === 'details' ? `:${detailsLayout(this.#document().cardStudio)}:${this.#detailsPage}` : ''}`;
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
      this.#panelTitle.replaceChildren(html('span', 'cs-panel__name', t(`cardStudio.tf.group.${groupOf(this.#tab)}`)));
      this.#panel = buildPanel(this.#tab, this.#api);
    }
    const tabs = GROUPS[groupOf(this.#tab)];
    const controls = !model && tabs.length > 1 ? sectionPicker({
      label: t('cardStudio.tf.group.' + groupOf(this.#tab)),
      options: tabs.map(tab => [tab, t('cardStudio.tf.section.' + tab)]),
      current: this.#tab,
      onSelect: tab => {
        if (tab !== 'card-fonts') this.#select(null);
        this.#showTab(tab);
        this.#focusSection();
      },
    }) : null;
    this.#panelBody.replaceChildren(...[controls, ...this.#panel.nodes].filter(Boolean));
    this.#panelBody.scrollTop = 0;
    this.#panel.set.update(design);
  }

  #focusSection() {
    const selector = globalThis.matchMedia(horizontalRail).matches ? '.cs-subnav__select' : '.cs-subnav__button[aria-pressed="true"]';
    this.#panelBody.querySelector(selector)?.focus({ preventScroll: true });
  }

  focusBinding(key) {
    this.#select(null);
    this.#showTab('card');
    const field = this.#panelBody.querySelector(`[data-card-binding="${key}"]`);
    if (field?.closest('details')) field.closest('details').open = true;
    field?.focus();
  }

  /** Dữ liệu đổi (sửa, hoàn tác, khôi phục): cập nhật bảng và canvas, giữ nguyên ô đang gõ. */
  render() {
    const document = this.#document();
    const design = document.cardStudio;
    this.element.dataset.mode = design.mode;
    if (!cardPages(design).some(page => page.id === this.#pageId)) this.#pageId = cardPages(design)[0].id;
    if (this.#selection && !this.#page(design).elements.some(item => item.id === this.#selection)) {
      this.#selection = null;
      this.#editor.select(null);
    }
    this.#renderPanel();
    const view = this.#viewName();
    if (view === 'card') this.#editor.render(this.#pageDesign(design));
    else if (view === 'details') this.#renderDetailsView(document);
    else this.#experience.render(document);
  }
}
