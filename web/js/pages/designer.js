import { currentLocale, message, setAttr, setText, t } from "../core/i18n.js";
import { localeTag } from "../shared/locale.js";
import { errorCopy } from "../core/api.js";
import { onSessionReady } from '../core/session-activity.js';
import { validateDocument } from "../shared/canvas/index.js";
import { CARD_MUSIC_LIMITS, createDetails, pageViewCard } from "../shared/card-studio/model.js";
import { createEditorStore } from "../features/canvas-editor/store.js";
import { createSaveSession } from "../features/canvas-editor/session.js";
import { watchDraft } from '../features/canvas-editor/live-watch.js';
import { renderCanvasConflictReview } from "../features/canvas-editor/conflict-review.js";
import { describeSaveFeedback } from "../features/canvas-editor/save-feedback.js";
import { hasPendingEditorWork } from "../features/canvas-editor/editor-guards.js";
import { studioGuide, withNetworkRetry } from '../features/canvas-editor/studio-dialogs.js';
import { clearInboxTarget, currentInboxTarget, inboxTarget, rememberInboxTarget } from '../features/inbox/inbox-target.js';
import { deliveryDraftFor, openGiftAccessDialog } from "../features/canvas-editor/gift-access-dialog.js";
import { button, node, trapDialog } from "../ui/editor-dom.js";
import { templateHref } from '../ui/create-dialog.js';
import { trackDraftEdit } from "../features/analytics/journey.js";
import { watchPlan } from '../features/card-plan/sale-watch.js';
import { CardStudio } from "../features/card-studio/studio/studio.js";
import { selectControl } from "../ui/select.js";
import { openCardPreview } from "../features/card-studio/preview-dialog.js";
import { createSendNotice } from "../features/card-studio/studio/send-notice.js";
import { emptyMainCard, invitationReviewFields } from "../features/card-studio/studio/sending.js";
import { CREATOR_IMAGE_BYTES, CREATOR_IMAGE_TYPES, STUDIO_IMAGE_INPUT_BYTES, prepareStudioPhoto } from "../features/creator/image-editor.js";

const newId = () => globalThis.crypto.randomUUID();

/**
 * Trang thiết kế: Card Studio (Envelope Studio bản nâng cấp) là trình thiết kế duy nhất.
 * Trang này giữ phần hạ tầng: tải/tạo bản nháp, lịch sử Hoàn tác, phiên lưu (khôi phục, xung đột),
 * tải ảnh, xem trước và xuất bản (link + QR ở trang thành công). Giao diện chỉnh sửa nằm trong CardStudio.
 */
export function mountDesigner(main, { id = null, cardSet = null, catalogs, creatorLibrary = null, creator = null, cardMode = null, catalogSetId = null, newCatalogSet = false, user, api, navigate, toast = () => {}, mountEditorHeader, onRouteReplace, guestIntent, inboxIntent, authenticateGuest } = {}) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const ownerId = user?.sub || user?.id;
  const isGuest = !ownerId && !id && !catalogSetId;
  // Tài khoản quản trị chỉ soạn và xuất bản mẫu: dùng được mọi tính năng của Gói thiệp, không mua gói và không gửi thiệp.
  const isAdmin = user?.role === 'admin';
  if (!ownerId || inboxIntent?.ownerId !== ownerId) inboxIntent = null;
  let guest = null;
  let draftInbox = id && !catalogSetId ? inboxTarget(ownerId, id) : null;
  const catalogPath = catalogSetId && '/designs/admin/studio-catalog/set/' + encodeURIComponent(catalogSetId);
  const designPath = () => catalogPath ? catalogPath + '/editor' : '/designs/designs/' + encodeURIComponent(design?.id ?? id);
  const newSetType = newCatalogSet && ['greeting', 'invitation'].includes(cardMode) ? cardMode : null;
  // Quay lại danh mục giữ bộ lọc cũ, bỏ ?type= và ?from= (chỉ dùng để dựng mẫu mới).
  const listQuery = new URLSearchParams(location.search);
  const newSetSource = newCatalogSet ? listQuery.get('from') : null;
  for (const key of ['type', 'from']) listQuery.delete(key);
  const newSetQuery = newCatalogSet ? '?' + new URLSearchParams({ new: '1', ...(newSetType && { type: newSetType }),
    ...(newSetSource && { from: newSetSource }) }) : '';
  const loadDesign = () => request(designPath() + newSetQuery);
  // Admin không có Studio (/studio): thiệp cá nhân của admin quay về Quản trị.
  const backPath = catalogPath ? '/admin/studio-catalog' + (listQuery.size ? '?' + listQuery : '') : isGuest ? '/explore' : isAdmin ? '/admin' : '/studio';
  const publishLabel = () => message(catalogPath ? 'admin.studioCatalog.publishTemplate'
    : design?.publishedEdit ? 'gift.contentEdit.apply' : 'cardStudio.top.publish');
  // Thiệp admin đã gửi trước đây vẫn sửa nội dung được; bản nháp cá nhân thì không gửi.
  const canPublish = () => Boolean(catalogPath || design?.publishedEdit || !isAdmin);
  // Mẫu hệ thống cũng dùng source.kind = 'blank'. Máy chủ xét nguồn gốc đầy đủ của bản nháp.
  const canShareTemplate = () => !catalogPath && !design.publishedEdit && (isGuest ||
    Boolean(creator && design.source?.kind === 'blank' && design.canPublishTemplateSource !== false));
  const editCount = () => ({ edited: design.contentEdit.edited, limit: design.contentEdit.available_edit });
  let hasDefinition = true;
  let publishedReply;
  const dialogs = new Set();
  let disposed = false, design = null, store = null, session = null, unsubscribe = null;
  let catalogSets = null, catalogStickers = null, catalogTopics = null, catalogResources = null, cardPlan = null;
  // Trạng thái Gói thiệp của thiết kế đang mở (đã mở gói chưa), tải một lần khi cần và làm mới sau khi thanh toán.
  let planStatus = null;
  let studio = null, sendNotice = null, studioLifetime = null, assetPending = false, publishing = false, creating = false, closePreview = null;
  let pausedPublication, resumePublication;
  let leaveWait = null;
  let composing = false;
  main.addEventListener('compositionstart', () => { composing = true; }, { signal });
  main.addEventListener('compositionend', () => { composing = false; }, { signal });
  const liveBusy = () => composing || assetPending || publishing || Boolean(main.querySelector(':active'));

  main.classList.add("editor-main");
  main.replaceChildren(node("section", { class: "editor-loading", role: "status" }, message("editor.loading")));

  async function request(path, body, extra = {}) {
    if (ownerId && body && path.startsWith('/designs/designs/') && path.endsWith('/save')) {
      body = { ...body, expectedOwnerId: ownerId };
    }
    const result = await api.request(path, {
      method: body === undefined ? "GET" : "POST",
      signal,
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      ...extra,
    });
    if (disposed) throw new DOMException(t("editor.error.closeDesign"), "AbortError");
    return result;
  }

  let photoError;
  function warn(error) {
    if (disposed || error?.name === "AbortError") return;
    const banner = main.querySelector(".editor-error");
    // Lỗi ảnh đã có vùng cảnh báo riêng. Không để thông báo nổi cũ che ảnh vừa sửa.
    if (error !== photoError) photoError = null;
    if (!banner || !photoError) toast(errorCopy(error), "error");
    if (banner) {
      banner.hidden = false;
      setText(banner, errorCopy(error));
    }
  }
  function clearError() {
    photoError = null;
    const banner = main.querySelector(".editor-error");
    if (banner) {
      banner.hidden = true;
      setText(banner, "");
    }
  }
  const safe = action => async event => {
    try {
      await action(event);
    } catch (error) {
      warn(error);
    }
  };

  function renderSaveFeedback({ label, tone, detail = "" }) {
    const status = main.querySelector(".editor-save-status");
    if (status) {
      const untouched = catalogPath && session?.revision === 0 && session.status === 'clean';
      status.dataset.tone = tone;
      if (untouched) {
        label = detail = message('admin.studioCatalog.unsavedTemplate');
      } else if (label?.key === 'editor.status.clean') {
        detail = message('editor.saveFeedback.detail', {
          status: { format: 'message', ...label }, detail: { format: 'message', ...detail },
        });
        label = message('editor.saveFeedback.saved');
      }
      setText(status, label);
      setAttr(status, "title", detail);
    }
  }
  const markStatus = (key, tone) => renderSaveFeedback({ label: message(key), tone });

  function saveStatus(info) {
    if (leaveWait && (leaveWait.sequence !== store.sequence || !['clean', 'saving'].includes(info.status))) cancelLeaveWait();
    renderSaveFeedback(describeSaveFeedback(info, message));
    if (leaveWait && info.status === 'saving') showLeaveWait();
    if (info.status === "clean") clearError();
    const actions = main.querySelector(".editor-session-actions");
    if (!actions) return;
    actions.hidden = !["conflict", "offline", "error", "session-expired"].includes(info.status);
    actions.querySelector('[data-backup-warning]').hidden = !info.recoveryUnavailable || !session?.dirty;
    actions.querySelector('[data-login-again]').hidden = info.status !== "session-expired";
    actions.querySelector('[data-editor-action="retry-save"]').hidden = info.status === "conflict";
    actions.querySelector('[data-editor-action="server-view"]').hidden = info.status !== "conflict";
    actions.querySelector('[data-editor-action="server-reload"]').hidden = info.status !== "conflict" || info.overlap;
    for (const control of actions.querySelectorAll('[data-live-choice]')) control.hidden = !info.overlap;
    if (info.error && !info.overlap) {
      photoError = null;
      const banner = main.querySelector(".editor-error");
      banner.hidden = false;
      setText(banner, errorCopy(info.error));
    }
  }

  // Mọi thay đổi đi qua đây: kiểm tra schema (cả cardStudio) trước khi vào lịch sử Hoàn tác và phiên lưu.
  function commit(mutate, label, options) {
    const next = structuredClone(store.get());
    mutate(next);
    validateDocument(next.document);
    if (store.replace(next, label, options) && !catalogPath && !isGuest) trackDraftEdit(design.id);
    clearError();
  }

  const assetUrl = assetId => guest ? guest.assetUrl(assetId) : '/api' + designPath() + '/assets/' + encodeURIComponent(assetId);
  const statusNode = () => node("div", { class: "editor-save-group" },
    node("span", { class: "editor-save-status", "data-tone": "saved", role: "status", "aria-live": "polite" }));

  function retired() {
    main.replaceChildren(node("section", { class: "cs-retired" },
      node("h1", {}, message("cardStudio.retired.title")),
      node("p", {}, message("cardStudio.retired.body")),
      node("a", { class: "btn btn--dark", href: "/design/new", "data-link": "" }, message("cardStudio.retired.action"))));
  }

  function render(change) {
    if (!studio || disposed) return;
    if (catalogPath && studio.element.dataset.mode && studio.element.dataset.mode !== store.get().document.cardStudio.mode) {
      shell();
      renderSaveFeedback(describeSaveFeedback(session, message));
      return;
    }
    const active = globalThis.document.activeElement;
    const remote = change?.kind === 'remote';
    if (remote && closePreview) {
      closePreview();
      toast(message('editor.live.previewChanged'));
    }
    const refresh = remote && active && main.contains(active);
    if (refresh) active.dataset.liveRefresh = '';
    try { studio.render(); } finally { if (refresh) delete active.dataset.liveRefresh; }
    if (!catalogPath) sendNotice.sync(store.get().document);
    for (const [name, enabled] of [["undo", store.canUndo], ["redo", store.canRedo]]) {
      const control = main.querySelector(`[data-editor-action="${name}"]`);
      if (control) control.disabled = !enabled;
    }
    const title = main.querySelector(".editor-title");
    if (title && (title !== active || (remote && title.value.trim() !== store.get().title))) title.value = store.get().title;
    const mode = main.querySelector('[data-set-mode]');
    if (mode) mode.value = store.get().document.cardStudio.mode;
  }

  function shell() {
    studioLifetime?.abort();
    studioLifetime = new AbortController();
    const title = node("input", { class: "editor-title", "aria-label": message("editor.fields.title"), "data-editor-field": "title",
      title: message("cardStudio.top.rename"), value: store.get().title, maxlength: catalogPath ? 160 : 120 });
    const mode = catalogPath && selectControl({ label: message('catalog.cardType.label'),
      options: ['greeting', 'invitation'].map(value => [value, message('shell.nav.exploreMenu.' + value)]) });
    if (mode) mode.dataset.setMode = '';
    sendNotice = createSendNotice({
      focusBinding: key => studio.focusBinding(key),
      restoreFocus: () => main.querySelector('[data-editor-action="publish"]')?.focus(),
    });
    const notices = [
      node("div", { class: "editor-error", role: "alert", hidden: true }),
      sendNotice.element,
      node("div", { class: "editor-session-actions", hidden: true },
        node('span', { 'data-backup-warning': '', role: 'status', hidden: true }, message('editor.saveFeedback.noLocalCopy')),
        node('a', { class: 'app-button', href: '/login', target: '_blank', rel: 'noopener', 'data-login-again': '', hidden: true },
          message('editor.interface.loginAgain')),
        button(message("editor.interface.retrySave"), "retry-save"),
        button(message("editor.interface.viewServer"), "server-view"),
        node('span', { 'data-live-choice': '', hidden: true, role: 'alert' }, message('editor.live.overlap')),
        button(message('editor.live.mine'), 'keep-local', { 'data-live-choice': '', hidden: true }),
        button(message('editor.live.theirs'), 'keep-remote', { 'data-live-choice': '', hidden: true }),
        button(message("editor.interface.useServer"), "server-reload")),
    ];
    if (creator && canShareTemplate()) {
      resumePublication = button(message('creator.resumeTemplate'), 'resume-template', {
        class: 'cs-button', hidden: !pausedPublication,
      });
      notices.push(resumePublication);
    }
    if (design.publishedEdit) {
      const usage = design.contentEdit;
      notices.push(node('p', { class: 'cs-plan-note', role: 'status' },
        message('gift.contentEdit.count', editCount()), ' · ', message(usage.edited >= usage.available_edit
          ? 'gift.contentEdit.limitReached' : 'gift.contentEdit.draftNotice')));
    }
    if (!canPublish()) {
      notices.push(node('p', { class: 'cs-plan-note' }, message('editor.admin.noSend'), ' ',
        node('a', { href: '/admin/studio-catalog?kind=set', 'data-link': '' }, message('admin.studioCatalog.createDialog.manage'))));
    }
    studio = new CardStudio({
      getDocument: () => store.get().document,
      catalogSets,
      catalogStickers,
      catalogTopics,
      catalogResources,
      get cardPlan() { return cardPlan; },
      planStatus: !catalogPath && !isGuest && !isAdmin
        ? () => (planStatus ??= request(`/designs/designs/${encodeURIComponent(design.id)}/card-plan`).catch(() => { planStatus = null; return null; }))
        : null,
      publishedEdit: Boolean(design.publishedEdit),
      publishedReply,
      catalogEditor: Boolean(catalogPath),
      commit,
      endMerge: () => store.endMerge(),
      upload: uploadPhoto,
      creatorLibrary: !catalogPath && !isGuest && !design.publishedEdit ? creatorLibrary : null,
      exportAsset: !catalogPath && !design.publishedEdit && creator ? exportAsset : null,
      resourceIntent: !catalogPath && !design.publishedEdit && creator
        ? (trigger, options) => openTemplatePublication(trigger, options).catch(warn) : null,
      canUploadDesignMedia: isAdmin,
      openStickerLibraryUpload: isAdmin ? safe(openStickerLibraryUpload) : null,
      uploadAudio,
      uploadMusic,
      uploadVideo: design.localVideoAvailable
        ? file => uploadAsset("video", "video/webm", () => file, "cardStudio.tf.videoPending") : null,
      assetUrl,
      onError: warn,
      signal: AbortSignal.any([signal, studioLifetime.signal]),
      title: catalogPath ? node('div', { class: 'cs-set-fields' }, title, mode,
        button(message('admin.studioCatalog.cover'), 'set-cover', { class: 'cs-button' })) : title,
      status: statusNode(),
      notices,
      mountEditorHeader,
      flushSave: safe(flushSave),
      backLabel: message(catalogPath ? 'admin.studioCatalog.backToList' : isGuest ? 'guestDraft.back' : 'editor.actions.studio'),
      publishLabel: canPublish() ? publishLabel() : null,
      publishTemplate: canShareTemplate(),
      saveLabel: catalogPath ? message('admin.studioCatalog.saveDraft') : isGuest ? message('guestDraft.save') : null,
    });
    main.replaceChildren(node("section", { class: "cs-workspace" }, studio.element));
    render();
  }

  async function openStickerLibraryUpload() {
    const [{ openCatalogUpload }, { auditReasonCodes }] = await Promise.all([
      import('./admin/admin-resource-upload.js'), request('/auth/admin/capabilities'),
    ]);
    if (disposed) return;
    openCatalogUpload({ api, signal, destinations: ['sticker-new'], getReasons: () => auditReasonCodes,
      async onSaved(item) {
        if (item.revision !== item.publishedRevision) return;
        try {
          const result = await request('/designs/studio-catalog?kind=sticker');
          catalogStickers = result.stickers;
          studio.setCatalogStickers(catalogStickers);
        } catch (error) { warn(error); }
      } });
  }

  async function initialize({ design: loaded, localVideoAvailable = false, hasDefinition: defined = true }) {
    if (disposed) return;
    unsubscribe?.();
    session?.dispose();
    design = { ...loaded, localVideoAvailable };
    if (design.publishedEdit) {
      const { gift } = await request(`/gifts/gifts/mine/${encodeURIComponent(design.publishedEdit.slug)}`);
      if (!gift.contentEdit) throw new Error(t('gift.contentEdit.unsupported'));
      design.contentEdit = gift.contentEdit;
      // Cập nhật nội dung không thay được quyền địa chỉ đã chia sẻ.
      publishedReply = gift.access?.send === 'disabled' ? false
        : gift.deliveryMode && design.document.cardStudio?.mode === 'greeting' ? true : undefined;
    }
    hasDefinition = defined;
    if (!design.document.cardStudio) {
      store = null;
      retired();
      return;
    }
    store = createEditorStore(design);
    const live = !catalogPath && ownerId ? {
      load: async () => (await loadDesign()).design, validate: validateDocument, busy: liveBusy,
      composing: () => composing,
    } : null;
    session = createSaveSession({ design, store, request, savePath: designPath() + '/save', userId: ownerId, onStatus: saveStatus, live });
    const current = session;
    const recovery = await current.loadRecovery();
    if (disposed || current !== session) return;
    shell();
    unsubscribe = store.subscribe(render);
    if (recovery && JSON.stringify(recovery.value) !== JSON.stringify(store.get())) {
      if (globalThis.confirm(t("editor.interface.savingRecoveryConfirm"))) {
        try {
          validateDocument(recovery.value.document);
          if (recovery.pending) validateDocument(recovery.pending.document);
          session.restore(recovery);
          render();
        } catch (error) {
          warn(error);
        }
      } else session.clearRecovery();
    } else if (recovery) session.clearRecovery();
    if (!session.dirty) renderSaveFeedback(describeSaveFeedback(session, message));
    if (live) watchDraft({ session, request, path: designPath(), busy: liveBusy,
      signal: AbortSignal.any([signal, studioLifetime.signal]) });
  }

  // Tên mặc định của bản nháp mới: tên bộ thiết kế và giờ tạo, để các bản nháp không trùng tên nhau.
  const selectedSetName = set => catalogSets?.find(entry => entry.id === set)?.name[currentLocale()]
    ?? t(`cardStudio.template.${set}.name`);

  function draftTitle(set) {
    const time = new Intl.DateTimeFormat(localeTag(currentLocale()), {
      hour: "2-digit", minute: "2-digit", day: "numeric", month: "short",
    }).format(new Date());
    const name = set ? selectedSetName(set) : t("cardStudio.draft.blank");
    return t("cardStudio.draft.title", { set: name, time });
  }

  async function create() {
    if (creating) return;
    creating = true;
    try {
      if (isGuest || guestIntent) {
        const { openGuestDraft, guestSession, claimLocalDraft, removeGuestDraft } = await import('../features/card-studio/guest-session.js');
        if (disposed) return;
        if (isGuest) {
          design = await openGuestDraft({ intent: guestIntent, cardMode, cardSet, catalogSets, title: draftTitle(cardSet), signal });
          store = createEditorStore(design);
          guest = await guestSession({ draft: design, store, signal, markStatus, authenticate: authenticateGuest, warn });
          if (disposed) return;
          shell();
          unsubscribe = store.subscribe(render);
          guest.feedback();
          return;
        }
        const result = await claimLocalDraft({ intent: guestIntent, ownerId, cardMode, cardSet, request, signal });
        if (disposed) return;
        if (guestIntent.action === 'leave') {
          await removeGuestDraft(guestIntent.id, ownerId).catch(() => {});
          if (disposed) return;
          toast(message('guestDraft.done'));
          navigate(guestIntent.returnTo || '/explore', { replace: true });
          return;
        }
        history.replaceState({ momeviaIndex: history.state?.momeviaIndex }, '', '/design/' + encodeURIComponent(result.design.id));
        onRouteReplace?.();
        await initialize(result);
        void removeGuestDraft(guestIntent.id, ownerId).catch(() => {});
        if (disposed) return;
        toast(message('guestDraft.done'));
        if (guestIntent.action === 'publish') await safe(publish)();
        if (guestIntent.action === 'community') main.querySelector('[data-editor-action="publish-template"]')?.click();
        return;
      }
      const kind = `${cardSet ?? "blank"}:${cardMode}` + (inboxIntent ? `:inbox:${inboxIntent.code}` : '');
      const cacheKey = `momevia:card:create:${ownerId}:${kind}`;
      // Mã tạo và tên được giữ cùng nhau: tải lại giữa chừng vẫn gửi đúng yêu cầu cũ, không sinh bản nháp trùng.
      let pending;
      try { pending = JSON.parse(sessionStorage.getItem(cacheKey) || "null"); } catch { /* Không có sessionStorage hoặc dữ liệu cũ. */ }
      const mutationId = pending?.mutationId || newId();
      const title = pending?.title || draftTitle(cardSet);
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ mutationId, title })); } catch { /* Không có sessionStorage. */ }
      const result = await request("/designs/designs", {
        source: { kind: "blank" }, presetId: "envelope-basic", mutationId, title, editor: "card", expectedOwnerId: ownerId,
        cardMode, ...(cardSet ? { cardTemplate: cardSet, fromDesignSet: true } : {}),
      });
      try { sessionStorage.removeItem(cacheKey); } catch { /* Không có sessionStorage. */ }
      if (inboxIntent) draftInbox = rememberInboxTarget(ownerId, result.design.id, inboxIntent);
      history.replaceState(history.state, "", `/design/${encodeURIComponent(result.design.id)}`);
      onRouteReplace?.();
      await initialize(result);
    } finally {
      creating = false;
    }
  }

  // Thu nhỏ ảnh lớn trước khi gửi qua cùng endpoint và giới hạn xử lý của máy chủ.
  async function uploadPhoto(file, { prizePhoto = false } = {}) {
    if (photoError) clearError();
    let resizing = false;
    try {
      if (!file) throw new Error(t("editor.upload.invalid"));
      if (assetPending) throw new Error(t("cardStudio.packet.uploadPending"));
      if (file.size > STUDIO_IMAGE_INPUT_BYTES) throw new Error(t("cardStudio.photo.inputLimit"));
      if (!CREATOR_IMAGE_TYPES.split(",").includes(file.type)) {
        resizing = true;
        markStatus("editor.status.photoResize", "pending");
        const { fitImageForUpload } = await import("../ui/fit-image.js");
        file = await fitImageForUpload(file);
        if (!file) throw new Error(t("cardStudio.photo.inputType"));
        resizing = false;
      }
      if (file.size < 16) throw new Error(t("editor.upload.unreadable"));
      return await uploadAsset("assets", null, async () => {
        if (file.size > CREATOR_IMAGE_BYTES) markStatus("editor.status.photoResize", "pending");
        const photo = await prepareStudioPhoto(file);
        if (!disposed) markStatus("editor.status.photo", "pending");
        return photo;
      }, "editor.status.photo", prizePhoto ? { "x-prize-photo": "1" } : {});
    } catch (error) {
      photoError = error;
      // Thu nhỏ thất bại: trả dòng trạng thái lưu về như cũ thay vì kẹt ở "Đang thu nhỏ ảnh…".
      if (resizing && !disposed) {
        if (guest) guest.feedback();
        else if (session) renderSaveFeedback(describeSaveFeedback(session, message));
      }
      throw error;
    }
  }

  function uploadAudio(file) {
    return uploadAsset("audio", "audio/wav", async () => {
      const { recordWav } = await import("../features/card-studio/studio/media/audio.js");
      return recordWav(file);
    }, "cardStudio.packet.audioPending");
  }

  // Nhạc nền: gửi nguyên tệp mp3/m4a/wav (tối đa 5 MB); server kiểm chữ ký tệp.
  // Điện thoại đôi khi để trống hoặc ghi kiểu riêng (audio/x-m4a), nên xét thêm đuôi tệp.
  function uploadMusic(file) {
    const types = { mp3: "audio/mpeg", mpeg: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/mp4", wav: "audio/wav", wave: "audio/wav" };
    const byType = { "audio/mpeg": "audio/mpeg", "audio/mp3": "audio/mpeg", "audio/mp4": "audio/mp4", "audio/x-m4a": "audio/mp4",
      "audio/m4a": "audio/mp4", "audio/aac": "audio/mp4", "audio/wav": "audio/wav", "audio/x-wav": "audio/wav", "audio/wave": "audio/wav" };
    const type = byType[file?.type] ?? types[file?.name?.split(".").pop()?.toLowerCase()];
    if (!type || !file.size) throw new Error(t("cardStudio.music.invalid"));
    if (file.size > CARD_MUSIC_LIMITS.bytes) throw new Error(t("cardStudio.music.tooLarge"));
    return uploadAsset("music", type, () => file, "cardStudio.music.pending");
  }

  async function uploadAsset(endpoint, type, prepare, status, headers = {}) {
    if (assetPending) throw new Error(t("cardStudio.packet.uploadPending"));
    cancelLeaveWait();
    assetPending = true;
    markStatus(status, "pending");
    try {
      if (newCatalogSet && session.revision === 0) await session.save({ force: true });
      const body = await prepare();
      const contentType = type ?? body.type;
      if (guest) return await guest.addAsset(endpoint, contentType, body, headers);
      const mutationId = newId();
      const upload = () => request(designPath() + '/' + endpoint, undefined, {
        method: "POST", headers: { "content-type": contentType, "x-mutation-id": mutationId, ...headers }, body,
      });
      const result = endpoint === 'assets' && !catalogPath
        ? await withNetworkRetry(upload, 'photo', { dialogs, signal }) : await upload();
      if (result.asset.status !== "ready") throw new Error(t("editor.upload.notReady"));
      return result.asset.id;
    } finally {
      assetPending = false;
      if (!disposed) {
        if (guest) guest.feedback();
        else renderSaveFeedback(describeSaveFeedback(session, message));
      }
    }
  }

  async function flushSave(options) {
    if (assetPending) throw new Error(t("editor.save.waitPhoto"));
    if (guest) return guest.prompt('save');
    if (!session) throw new Error(t("editor.save.notReady"));
    return session.save(options ?? { force: !hasDefinition && session.revision === design.revision });
  }

  async function exportAsset(id, current) {
    const saved = await flushSave();
    if (disposed || !current()) return null;
    if (session.dirty || session.revision !== saved.revision) throw new Error(t('editor.preflight.changed'));
    const url = '/api/designs/creator/designs/' + encodeURIComponent(design.id) + '/assets/' + encodeURIComponent(id) +
      '/download?revision=' + saved.revision;
    const response = await fetch(url, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error(t(response.status === 403 ? 'creator.downloadRestricted' : 'errors.unavailable'));
    const body = await response.blob();
    if (disposed || !current()) return null;
    const filename = /filename\*=UTF-8''([^;]+)/i.exec(response.headers.get('content-disposition') || '')?.[1];
    const timing = response.headers.get('x-momevia-effect-timing');
    return { file: new File([body], filename ? decodeURIComponent(filename) : id, { type: body.type }),
      playback: timing ? JSON.parse(timing) : undefined };
  }

  function openPreview() {
    if (assetPending) throw new Error(t("editor.preview.waitPhoto"));
    closePreview?.();
    const document = structuredClone(store.get().document);
    if (!catalogPath && !design.publishedEdit && document.personalization?.mode !== 'self') document.personalization = { version: 1, mode: 'manual' };
    if (publishedReply != null) {
      const card = document.cardStudio;
      if (card.mode === 'invitation') card.replyCard = { ...card.replyCard, enabled: publishedReply };
      else card.event = { ...card.event, reply: publishedReply };
    }
    const origin = studio;
    const restore = studio.previewReturn();
    const positions = [...studio.element.querySelectorAll('.cs-panel__body, .cs-rail, .cs-canvas__view, .cs-canvas__flow, .cs-editor')]
      .map(node => ({ node, left: node.scrollLeft, top: node.scrollTop }));
    const sequence = store.sequence;
    closePreview = openCardPreview({
      document, assetUrl, signal, dialogs, templateEditor: Boolean(catalogPath),
      sendLabel: !canPublish() ? null : catalogPath || design.publishedEdit ? publishLabel() : undefined,
      onSend: () => void safe(publish)(),
      onClose: () => {
        closePreview = null;
        if (disposed || origin !== studio || store.sequence !== sequence) return;
        restore();
        for (const { node, left, top } of positions) {
          if (!node.isConnected) continue;
          node.scrollLeft = left;
          node.scrollTop = top;
        }
      },
    });
  }

  function reviewInvitation(fields) {
    return new Promise(resolve => {
      const edit = node('button', { type: 'button', class: 'editor-primary' }, message('cardStudio.event.reviewEdit'));
      const skip = node('button', { type: 'button' }, message('cardStudio.event.reviewSkip'));
      const back = node('button', { type: 'button' }, message('editor.actions.back'));
      const dialog = node('dialog', { class: 'editor-preview-dialog cs-event-review', 'aria-labelledby': 'cs-review-title' },
        node('h2', { id: 'cs-review-title' }, message('cardStudio.event.reviewTitle')),
        node('p', {}, message('cardStudio.event.reviewLead')),
        node('ul', {}, ...fields.map(key => node('li', {}, message(key)))),
        node('p', {}, message('cardStudio.event.reviewHelp')),
        node('div', { class: 'cs-event-review__actions' }, edit, skip, back));
      document.body.append(dialog);
      dialogs.add(dialog);
      let proceed = false;
      const close = trapDialog(dialog, () => {
        dialogs.delete(dialog);
        resolve(proceed);
      }, { signal });
      edit.addEventListener('click', () => { close(); studio.focusEventDetails(); });
      skip.addEventListener('click', () => { proceed = true; close(); });
      back.addEventListener('click', close);
    });
  }

  // Xuất bản: lưu → kiểm tra trước → chọn quyền truy cập → tạo quà → trang thành công có link và QR.
  let deliveryDraft;
  const confirmCard = document => !emptyMainCard(document) || globalThis.confirm(t('editor.access.emptyCard'));
  async function publish() {
    if (publishing) return;
    // Còn tới được đây từ bản nháp khách vừa đăng nhập để gửi, hoặc link quay lại sau khi mua gói.
    if (!canPublish()) return toast(message('errors.admin.sendCard'));
    cancelLeaveWait();
    if (guest) {
      if (assetPending) throw new Error(t('editor.save.waitPhoto'));
      return guest.prompt('publish');
    }
    publishing = true;
    const control = main.querySelector('[data-editor-action="publish"]');
    control.disabled = true;
    try {
      const review = catalogPath ? [] : invitationReviewFields(store.get().document);
      if (review.length && (!await reviewInvitation(review) || disposed)) return;
      if (design.publishedEdit && (!confirmCard(store.get().document) || !globalThis.confirm(t('gift.contentEdit.confirm', editCount())))) return;
      const reviewed = store.sequence;
      const saved = await flushSave();
      if (reviewed !== store.sequence) throw new Error(t('editor.preflight.changed'));
      if (design.publishedEdit) {
        if (session.dirty || session.revision !== saved.revision) throw new Error(t('editor.preflight.changed'));
        markStatus('editor.status.publishing', 'saving');
        sendNotice.clear();
        main.inert = true;
        try {
          await request(`/gifts/gifts/mine/${encodeURIComponent(design.publishedEdit.slug)}/content-edit/apply`, {
            designId: design.id, expectedRevision: saved.revision, expectedDocumentHash: saved.documentHash,
          });
        } finally { main.inert = false; }
        publishing = false;
        toast(message('gift.contentEdit.done'));
        await navigate(`/success/${encodeURIComponent(design.publishedEdit.slug)}`);
        return;
      }
      if (catalogPath) {
        if (session.dirty || session.revision !== saved.revision) throw new Error(t('editor.preflight.changed'));
        markStatus('editor.status.publishing', 'saving');
        main.inert = true;
        // Xuất bản mẫu là việc thường ngày của Admin: không hỏi lý do, nhật ký quản trị ghi "Theo lịch".
        try { await request(catalogPath + '/publish', { expectedRevision: saved.revision, reason: 'scheduled' }); }
        finally { main.inert = false; }
        publishing = false;
        toast(message('admin.studioCatalog.templatePublished'));
        await navigate(backPath);
        return;
      }
      markStatus("editor.status.checking", "saving");
      // Thiệp viết từ link hộp thư ẩn danh: không bắt buộc tên người gửi vì có thể gửi ẩn danh.
      const inbox = currentInboxTarget(draftInbox);
      const preflight = await withNetworkRetry(() => request(`/designs/designs/${encodeURIComponent(design.id)}/preflight`,
        { expectedRevision: saved.revision, delivery: true, ...(inbox ? { anonymous: true } : {}) }), 'check', { dialogs, signal });
      if (session.dirty || session.revision !== saved.revision) throw new Error(t("editor.preflight.changed"));
      if (!preflight.canPublish) {
        if (await offerCardPlan(preflight.blockers)) return;
        sendNotice.show(preflight.blockers);
        return;
      }
      sendNotice.clear();
      const document = store.get().document;
      if (!confirmCard(document)) return;
      deliveryDraft = deliveryDraftFor(document.personalization, deliveryDraft);
      const chosen = await openGiftAccessDialog({ message, signal, dialogs, document, assetUrl, deliveryDraft, inbox });
      if (!chosen || disposed) return;
      const { inbox: toInbox, ...options } = chosen;
      if (toInbox && !currentInboxTarget(inbox)) throw new Error(t('inbox.delivery.expired'));
      const { access, password } = options;
      if (session.dirty || session.revision !== saved.revision) throw new Error(t("editor.preflight.changed"));
      const key = `momevia:card:publish:${ownerId}:${design.id}:${saved.revision}:${preflight.documentHash}:${[access.open, access.send, access.read].join("-")}:${options.delivery?.mode ?? 'self'}${password ? ':locked' : ''}${options.anonymous ? ':anonymous' : ''}`;
      let intent;
      try { intent = sessionStorage.getItem(key); } catch { /* Không có sessionStorage. */ }
      intent ||= newId();
      try { sessionStorage.setItem(key, intent); } catch { /* Không có sessionStorage. */ }
      markStatus("editor.status.publishing", "saving");
      let result;
      try {
        result = await withNetworkRetry(() => request("/gifts/gifts/from-design", {
          designId: design.id, expectedRevision: saved.revision, expectedDocumentHash: preflight.documentHash, idempotencyKey: intent, ...options,
        }), 'publish', { dialogs, signal });
      } catch (error) {
        if (error.code !== 'IDEMPOTENCY_CONFLICT') throw error;
        // An earlier request already committed this intent. Offer an explicit new publish.
        try { sessionStorage.removeItem(key); } catch { /* Không có sessionStorage. */ }
        throw new Error(t('delivery.publishConflict'));
      }
      try { sessionStorage.removeItem(key); } catch { /* Không có sessionStorage. */ }
      publishing = false;
      if (draftInbox) {
        clearInboxTarget(ownerId, design.id);
        draftInbox = null;
      }
      if (toInbox && inbox) {
        let inboxDelivery = 'sent';
        // Thiệp đã xuất bản; gửi vào hộp thư là bước riêng. Lỗi ở bước này vẫn giữ thiệp và báo cho người gửi.
        try {
          await request(`/gifts/inboxes/${encodeURIComponent(inbox.code)}/cards`, { slug: result.gift.slug });
          toast(message('inbox.sent', { name: inbox.displayName }));
        } catch (error) {
          inboxDelivery = error.status >= 400 && error.status < 500 ? 'rejected' : 'unknown';
          toast(errorCopy(error, t('inbox.error.unavailable')), 'error');
        }
        await navigate(`/success/${encodeURIComponent(result.gift.slug)}`, { inboxDelivery });
        return;
      }
      toast(message("editor.publish.done"));
      // Keep names in this page transition only. Never pass passwords or persist names in history.
      const openingNames = options.delivery?.rows?.map(row => row.name.trim().normalize('NFC'));
      await navigate(`/success/${encodeURIComponent(result.gift.slug)}`, { openingNames });
    } catch (error) {
      if (error.code !== "PUBLISH_BLOCKED") throw error;
      if (!design.publishedEdit && await offerCardPlan(error.details)) return;
      sendNotice.show(error.details);
    } finally {
      publishing = false;
      if (!disposed) {
        control.disabled = false;
        if (session?.status === "clean") renderSaveFeedback(describeSaveFeedback(session, message));
      }
    }
  }

  // Gói thiệp: thiệp dùng tính năng khóa hoặc danh sách người nhận thì mời mua gói thay vì báo lỗi.
  // Thanh toán mô phỏng mở gói ngay nên gửi tiếp; payOS chuyển trang và quay lại qua /studio/card-plan/:orderId.
  async function offerCardPlan(blockers) {
    const plan = Array.isArray(blockers) && blockers.filter(blocker => /^CARD_PLAN_/.test(blocker.code));
    if (!plan?.length) return false;
    const others = blockers.filter(blocker => !plan.includes(blocker));
    if (others.length) {
      sendNotice.show(others);
      return true;
    }
    sendNotice.clear();
    const { openCardPlanDialog } = await import('../features/card-plan/plan-dialog.js');
    const outcome = await openCardPlanDialog({ request, designId: design.id, signal, dialogs });
    if (outcome === 'paid' && !disposed) {
      planStatus = null;
      toast(message('cardPlan.unlocked'));
      // Chạy sau khi lượt gửi hiện tại kết thúc (cờ publishing đã được trả).
      setTimeout(() => void safe(publish)(), 0);
    }
    return true;
  }

  let openingPublication = false;
  let closePublication;
  async function openTemplatePublication(target, { preview, sale = false } = {}) {
    if (guest) return guest.prompt('community');
    if (!creator || catalogPath || design.publishedEdit || openingPublication) return;
    openingPublication = true;
    try {
      const { openCreatorIntent } = await import('../features/creator/publication.js');
      if (disposed) return;
      const prepare = async () => {
        if (!canShareTemplate()) throw new Error(t('creator.originalOnly'));
        const { openDraftPublication } = await import('../features/creator/works.js');
        if (disposed) return;
        const saved = await flushSave();
        if (session.dirty || session.revision !== saved.revision) throw new Error(t('editor.preflight.changed'));
        if (disposed || !target.isConnected) return;
        const sequence = store.sequence;
        closePublication = openDraftPublication(target, { api: creator.api, signal,
          onClose: () => { closePublication = null; },
          onCorrect(field, paused) {
            if (disposed || !canShareTemplate()) return;
            pausedPublication = paused;
            resumePublication.hidden = false;
            // Một bản sửa từ tab khác có thể đã thêm trường này trong khi hộp thoại mở.
            if (store.sequence !== sequence) return warn(new Error(t('editor.preflight.changed')));
            studio.addTemplateField(field);
          },
          draft: { id: design.id, revision: saved.revision, title: store.get().title,
            cardStudio: store.get().document.cardStudio, resume: pausedPublication?.edit } });
        if (closePublication) {
          pausedPublication = null;
          resumePublication.hidden = true;
        }
      };
      await openCreatorIntent({
        trigger: target, signal, access: creator.access, preview,
        ...(sale ? { sale: { api: creator.api }, onFree: prepare, async proceed() {
          const { openBundles } = await import('../features/creator/bundles.js');
          if (!disposed) openBundles(target, { api: creator.api, signal });
        } } : { proceed: prepare }),
      });
    } finally { openingPublication = false; }
  }

  async function action(name, target) {
    if (name === "studio") return navigate(backPath);
    if (name === "load-retry") {
      target.disabled = true;
      try {
        if (id || catalogPath) await initialize(await loadDesign());
        else await create();
      } finally {
        if (!disposed) target.disabled = false;
      }
      return;
    }
    if (!store) return;
    if (name === 'set-cover' && catalogPath) {
      target.disabled = true;
      try {
        const { revision } = await flushSave();
        const [{ openCatalogUpload }, { item }] = await Promise.all([import('./admin/admin-resource-upload.js'), request(catalogPath)]);
        if (item.revision !== revision || session.dirty) throw new Error(t('adminLibrary.conflict'));
        openCatalogUpload({ api, signal, destinations: ['set-existing'], item, getReasons: () => [],
          onCommitted: (previous, next) => session.acceptMetadataRevision(previous, next) });
      } finally { target.disabled = false; }
      return;
    }
    if (name === 'guide') {
      const step = await studioGuide({ dialogs, signal }, store.get().document.cardStudio.mode === 'invitation');
      if (disposed) return;
      if (step === 'content') studio.focusBinding('recipientName');
      if (step === 'event') studio.focusEventDetails(true);
      if (step === 'preview') openPreview();
      return;
    }
    if (name === "undo") return store.undo();
    if (name === "redo") return store.redo();
    if (name === "retry-save" || name === "save-draft") return flushSave();
    if (name === "preview") return openPreview();
    if (name === 'publish-template' || name === 'resume-template') return openTemplatePublication(target);
    if (name === "publish") return publish();
    if (name === 'keep-local' || name === 'keep-remote')
      return session.resolveOverlap(name === 'keep-local' ? 'local' : 'remote');
    if (name === "server-view") {
      const current = (await loadDesign()).design;
      const dialog = renderCanvasConflictReview({ local: store.get(), remote: current, localRevision: session.revision });
      globalThis.document.body.append(dialog);
      dialogs.add(dialog);
      const close = trapDialog(dialog, () => dialogs.delete(dialog), { signal });
      dialog.querySelector("button").addEventListener("click", close, { once: true });
      return;
    }
    if (name === "server-reload") {
      if (!globalThis.confirm(t("editor.interface.reloadConfirm"))) return;
      const current = await loadDesign();
      session.dispose();
      session.clearRecovery();
      session = null;
      await initialize(current);
    }
  }

  main.addEventListener("click", safe(async event => {
    const target = event.target.closest("[data-editor-action]");
    if (!target || !main.contains(target) || target.disabled) return;
    await action(target.dataset.editorAction, target);
  }), { signal });
  // Mỗi lần vào ô soạn là một bước Hoàn tác, kể cả khi máy chủ lưu giữa lúc gõ.
  main.addEventListener('focusout', event => {
    if (event.target.matches?.('[data-editor-field="title"], .cs-panel__body textarea, .cs-panel__body input')) store?.endMerge();
  }, { signal });
  // Tên thiệp: gộp các lần gõ thành một bước Hoàn tác.
  main.addEventListener("input", safe(event => {
    if (!event.target.matches?.('[data-editor-field="title"]') || !store) return;
    const value = event.target.value;
    commit(next => { next.title = value.trim() || t(catalogPath ? 'admin.studioCatalog.untitled' : "editor.interface.defaultTitle"); }, t("cardStudio.history.title"), { merge: "title" });
  }), { signal });
  main.addEventListener('change', safe(event => {
    if (!catalogPath || !event.target.matches('[data-set-mode]')) return;
    const mode = event.target.value;
    if (mode === 'greeting' && !globalThis.confirm(t('admin.studioCatalog.removeInvitationDetails'))) {
      event.target.value = 'invitation';
      return;
    }
    try {
      commit(next => {
        const card = next.document.cardStudio;
        if (mode === 'invitation') {
          card.details = { ...createDetails(), layout: 'pages' };
          (card.event ??= {}).rsvp ??= true;
        } else {
          // Chốt kiểu giấy và chữ đang kế thừa trước khi chuyển trang chi tiết thành trang thiệp thường.
          for (const page of card.pages ?? []) {
            if (!page.card) continue;
            const { detailTheme, mainStyle, ...paper } = pageViewCard(card, page.id);
            page.card = paper;
            delete page.detailTheme;
            delete page.patternOverride;
            delete page.borderOverride;
          }
          delete card.details;
        }
        card.mode = mode;
      }, t('catalog.cardType.label'));
    } finally {
      event.target.value = store.get().document.cardStudio.mode;
    }
  }), { signal });

  function hasUnsaved() {
    return hasPendingEditorWork({ sessionDirty: guest ? guest.dirty : session?.dirty, assetPending, publishing });
  }
  function cancelLeaveWait() {
    if (!leaveWait) return;
    clearTimeout(leaveWait.timer);
    leaveWait = null;
  }
  function showLeaveWait() {
    if (leaveWait.slow) markStatus('editor.interface.saveSlow', 'warning');
    else markStatus('editor.interface.waitForSave', 'saving');
  }
  function beforeLeave(resume) {
    if (closePublication && !closePublication()) return false;
    if (pausedPublication && !pausedPublication.canLeave()) return false;
    if (!hasUnsaved()) return true;
    if (leaveWait && !leaveWait.slow) return false;
    if (leaveWait || !resume || assetPending || publishing || globalThis.navigator.onLine === false ||
        !['dirty', 'saving'].includes(session?.status)) {
      cancelLeaveWait();
      return globalThis.confirm(t('editor.interface.leaveDraft'));
    }
    // Chỉ chờ khi người dùng chủ động rời trang. Sửa tiếp sẽ hủy ý định rời, không hủy lưu.
    const wait = { sequence: store.sequence, slow: false };
    leaveWait = wait;
    const saving = flushSave();
    showLeaveWait();
    wait.timer = setTimeout(() => {
      if (leaveWait !== wait) return;
      wait.slow = true;
      showLeaveWait();
    }, 10_000);
    saving.then(() => {
      if (leaveWait !== wait) return;
      cancelLeaveWait();
      if (!disposed && !hasUnsaved() && session.status === 'clean') return resume();
    }, error => {
      if (leaveWait === wait) cancelLeaveWait();
      if (!disposed && session?.status === 'saving') warn(error);
    }).catch(error => toast(errorCopy(error), 'error'));
    return false;
  }
  function beforeGuestLeave(resume = () => navigate(backPath), returnTo) {
    if (!hasUnsaved()) return true;
    if (guest) {
      if (assetPending) warn(new Error(t('editor.save.waitPhoto')));
      else void guest.prompt('leave', resume, returnTo);
    }
    return false;
  }
  globalThis.addEventListener("beforeunload", event => {
    if (!hasUnsaved() && !pausedPublication?.changed) return;
    if (leaveWait) {
      cancelLeaveWait();
      renderSaveFeedback(describeSaveFeedback(session, message));
    }
    // Trình duyệt có thể hủy lần đóng này. Không xóa dữ liệu hay ghi nhớ đã hỏi.
    event.preventDefault();
    event.returnValue = true;
  }, { signal });
  function resumeAfterLogin() {
    if (!globalThis.document.hidden && session?.status === 'session-expired' && !assetPending) {
      session.save().catch(() => { /* Giữ cảnh báo và bản cục bộ nếu chưa đăng nhập lại. */ });
    }
  }
  globalThis.addEventListener('focus', resumeAfterLogin, { signal });
  globalThis.document.addEventListener('visibilitychange', resumeAfterLogin, { signal });
  if (ownerId) onSessionReady(resumeAfterLogin, signal);
  globalThis.addEventListener("online", () => {
    if (session?.status === 'session-expired') return resumeAfterLogin();
    if (session && session.status !== 'conflict') session.save().catch(warn);
  }, { signal });

  // Bước đầu khi tạo thiết kế: chọn Thiệp chúc hoặc Thiệp mời. Loại thiệp quyết định nhóm công cụ của Studio,
  // vùng nội dung chi tiết và biểu mẫu phản hồi; sau khi tạo, loại thiệp được giữ cố định.
  function chooseCardMode() {
    return new Promise(resolve => {
      const choice = mode => {
        const button = node("button", { type: "button", class: `cs-type-choice cs-type-choice--${mode}`, "data-card-mode": mode },
          node("span", { class: "cs-type-choice__art", "aria-hidden": "true" }),
          node("strong", {}, message(`cardStudio.chooser.${mode}.title`)),
          node("span", { class: "cs-type-choice__lead" }, message(`cardStudio.chooser.${mode}.lead`)),
          node("span", { class: "cs-type-choice__parts" }, message(`cardStudio.chooser.${mode}.parts`)));
        button.addEventListener("click", () => resolve(mode), { signal });
        return button;
      };
      const set = cardSet ? node("p", { class: "cs-type-chooser__set" },
        message("cardStudio.chooser.set", { set: selectedSetName(cardSet) })) : null;
      const back = node("a", { class: "cs-type-chooser__back", href: "/explore", "data-link": "" }, message("cardStudio.chooser.back"));
      main.replaceChildren(node("section", { class: "cs-type-chooser", "aria-labelledby": "cs-type-chooser-title" },
        node("p", { class: "cs-type-chooser__kicker" }, message("cardStudio.chooser.kicker")),
        node("h1", { id: "cs-type-chooser-title" }, message("cardStudio.chooser.title")),
        node("p", { class: "cs-type-chooser__lead" }, message("cardStudio.chooser.lead")),
        set,
        node("div", { class: "cs-type-chooser__choices" }, choice("greeting"), choice("invitation")),
        node("p", { class: "cs-type-chooser__note" }, message("cardStudio.chooser.note")),
        back));
      main.querySelector(".cs-type-choice")?.focus();
      signal.addEventListener("abort", () => resolve(null), { once: true });
    });
  }

  const ready = (async () => {
    if (!ownerId && !isGuest) throw new Error(t("editor.interface.notReady"));
    // Attach the error handler now, even if a slower library is still pending.
    const initialDesign = id || catalogPath ? Promise.allSettled([loadDesign()]) : null;
    const library = (kind, key) => (catalogs?.get(kind) ?? request('/designs/studio-catalog?kind=' + kind))
      .then(result => result?.[key] ?? null, () => null);
    catalogTopics = library('topic', 'topics');
    catalogTopics.then(topics => { catalogTopics = topics; });
    [catalogSets, catalogStickers, catalogResources, cardPlan] = await Promise.all([
      library('set', 'sets'), library('sticker', 'stickers'), library('resource', 'resources'),
      catalogPath || isAdmin ? null : request('/designs/card-plan/config').catch(() => null),
    ]);
    if (disposed) return;
    if (!catalogPath && !isAdmin) {
      const updatePlan = next => {
        cardPlan = next;
        planStatus = null;
        studio?.refreshPlan();
      };
      watchPlan({ signal, initial: cardPlan,
        read: options => request('/designs/card-plan/config', undefined, options),
        onChange: updatePlan,
        onExpire() {
          if (!cardPlan?.sale) return;
          const { listBasePriceVnd, listAddonPriceVnd } = cardPlan.sale;
          updatePlan({ ...cardPlan, sale: null, settings: { ...cardPlan.settings,
            basePriceVnd: listBasePriceVnd, addonPriceVnd: listAddonPriceVnd } });
        },
      });
    }
    if (initialDesign) {
      const [result] = await initialDesign;
      if (result.status === 'rejected') throw result.reason;
      await initialize(result.value);
      // Quay lại từ payOS sau khi gói đã mở: tiếp tục bước gửi thiệp.
      if (id && store && new URLSearchParams(location.search).get('plan') === 'paid') {
        history.replaceState(history.state, '', location.pathname);
        planStatus = null;
        toast(message('cardPlan.unlocked'));
        setTimeout(() => void safe(publish)(), 0);
      }
    } else {
      if (!["greeting", "invitation"].includes(cardMode)) cardMode = await chooseCardMode();
      if (disposed || !cardMode) return;
      // Link mở trực tiếp từ Khám phá có thể thiếu loại thiệp. Sau khi chọn, Admin
      // cũng vào trình soạn mẫu như khi chọn loại qua hộp thoại trên trang Khám phá.
      if (isAdmin && !guestIntent) {
        navigate(templateHref(cardMode, cardSet), { replace: true });
        return;
      }
      main.replaceChildren(node("section", { class: "editor-loading", role: "status" }, message("editor.loading")));
      await create();
    }
  })().catch(error => {
    warn(error);
    if (!disposed && !store && guestIntent?.action && ownerId) {
      main.replaceChildren(node('section', { class: 'editor-load-failed' },
        node('p', { role: 'alert' }, errorCopy(error)),
        button(message('editor.interface.loadingRetry'), 'load-retry', { class: 'btn btn--dark' }),
        button(message('editor.actions.studio'), 'studio', { class: 'btn btn--outline' })));
    } else if (!disposed && !store)
      main.append(node("p", { class: "editor-load-failed", role: "alert" }, error.message),
        button(message("editor.interface.loadingRetry"), "load-retry"));
  });

  return {
    ready,
    flushSave,
    hasUnsaved,
    beforeLeave: isGuest ? beforeGuestLeave : beforeLeave,
    canLeave: isGuest ? beforeGuestLeave : beforeLeave,
    get design() {
      return store ? { ...design, ...store.get(), revision: session?.revision ?? 0, documentHash: session?.documentHash } : null;
    },
    dispose({ leaveConfirmed = false } = {}) {
      if (disposed) return;
      disposed = true;
      cancelLeaveWait();
      lifecycle.abort();
      studioLifetime?.abort();
      session?.dispose({ discard: leaveConfirmed && session.dirty });
      unsubscribe?.();
      closePreview?.();
      for (const dialog of dialogs) {
        dialog.close();
        dialog.remove();
      }
      dialogs.clear();
      main.classList.remove("editor-main");
    },
  };
}
