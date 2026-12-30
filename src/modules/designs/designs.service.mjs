import { artworkStorageKey } from './assets.service.mjs';
import { sourceCard } from '../analytics/service.mjs';
import { createRecipients } from '../gifts/recipients.mjs';
import { giftDelivery, prepareDelivery } from '../gifts/responses/delivery.mjs';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { requireLocalVideo } from './local-video.service.mjs';
import { validateDocument, canonicalStringify, createDocument, duplicateDocument, assetIds, publicDocument, PRESETS } from '../../../web/js/shared/canvas/index.js';
import { runtimeVersionFor } from '../../../web/js/shared/canvas/schema.js';
import { cleanGiftLayout } from '../../../web/js/shared/canvas/documents/clean-layout.js';
import { randomId } from '../../shared/security.mjs';
import { canvasError, fields, owned, revision, uuid } from './errors.mjs';
import { createGiftAccess } from '../gifts/access.mjs';
import { hashGiftPassword } from '../gifts/password.mjs';
import { eventClockIds } from '../gifts/event-corrections.mjs';
import { serverText } from '../../shared/locale.mjs';
import { pageStudioItems } from '../../shared/studio-page.mjs';
import { requireSender } from '../../shared/access/sender-only.mjs';
import { CARD_CHOICES, CARD_TEMPLATE_IDS, cardTemplate, catalogTemplateRef, createCardDesign, createCatalogCard } from '../../../web/js/shared/card-studio/index.js';

import { hash } from './document-hash.mjs';
import { designView, designSummary, repairDraftTitle } from './design-views.mjs';
import { enforceEditPolicy } from './editor/edit-policy.mjs';
import { checkPublication } from './editor/publication-check.mjs';
import { publishedEditDocument } from './editor/published-edit-document.mjs';

function anonymousFlag(value) {
  if (value !== undefined && typeof value !== 'boolean') throw canvasError(422, 'INVALID_ANONYMOUS', 'Tuỳ chọn ẩn danh không hợp lệ.');
}

// Giữ contract import cũ cho các module và bài kiểm thử hiện hữu.
export { hash } from './document-hash.mjs';
export { designView, designSummary, giftSummary, publicGiftView } from './design-views.mjs';

const copy = value => structuredClone(value);
function title(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 120) throw canvasError(422, 'INVALID_TITLE', 'Tên thiết kế từ 1–120 ký tự.');
  return repairDraftTitle(value.trim());
}

export class DesignsService {
  constructor({ repository, publication, config, flags, mediaRoot, profile }) {
    Object.assign(this, { repository, publication, config, flags, mediaRoot, profile });
  }
  get publishedEditDocument() { return publishedEditDocument; }
  requireEdit() { if (!this.flags.edit) throw canvasError(503, 'CANVAS_EDIT_DISABLED', 'Tạo và chỉnh thiết kế đang tạm tắt. Quà đã gửi vẫn đọc được.'); }
  requireSoundCreate() { if(this.flags.sfxCreate===false)throw canvasError(503,'SFX_CREATE_DISABLED','Tạo âm thanh mới đang tạm tắt. Âm trong quà đã gửi vẫn dùng được.'); }
  async get(user, id) {
    uuid(id, 'designId'); return owned(await this.repository.get(user.sub, id));
  }
  async list(user, offset = 0, limit = 50) { return (await this.repository.list(user.sub, { offset, limit })).map(designSummary); }
  /** Thiệp của người dùng trong `ids` chưa xuất bản lần nào và chưa vào thùng rác: [{ id, title }]. */
  async unpublished(user, ids) {
    const valid = [...new Set(ids)].filter(id => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
    return valid.length ? this.repository.unpublished(user.sub, valid) : [];
  }
  /** Tên thiệp của người dùng trong `ids`, kể cả thiệp ở thùng rác; thiệp đã xóa hẳn không còn tên: [{ id, title }]. */
  async titles(user, ids) {
    const valid = [...new Set(ids)].filter(id => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
    return valid.length ? this.repository.titles(user.sub, valid) : [];
  }
  async studioPage(user, query) {
    if (!this.repository.studioPage) {
      const drafts = await this.list(user, 0, Number.MAX_SAFE_INTEGER);
      return { ...pageStudioItems(drafts, query, draft => draft.title), latestDraft: drafts[0] || null };
    }
    const result = await this.repository.studioPage(user.sub, query);
    const items = result.items.map(designSummary);
    const latestDraft = !query.terms.length && result.pagination.page === 1
      ? items[0] : (await this.list(user, 0, 1))[0];
    return { items, pagination: result.pagination, latestDraft: latestDraft || null };
  }
  async studioTrash(user, query) {
    const { items, pagination } = this.repository.studioPage
      ? await this.repository.studioPage(user.sub, query, true)
      : pageStudioItems(await this.repository.list(user.sub, { limit: Number.MAX_SAFE_INTEGER, trash: true }), query, d => d.title);
    return { items: items.map(({ id, title, archivedAt }) => ({ id, title: repairDraftTitle(title), archivedAt })), pagination };
  }
  source(input) {
    if (input?.kind === 'template') throw canvasError(410, 'TEMPLATE_SOURCE_RETIRED', 'Kho mẫu đã ngừng. Hãy tạo thiết kế mới bằng Card Studio.');
    fields(input, ['kind']);
    if (input.kind !== 'blank') throw canvasError(422, 'INVALID_SOURCE', 'Nguồn thiết kế không hợp lệ.');
    return { source: { kind: 'blank' }, provenance: { adapter: 'blank' } };
  }
  async create(user, input, { sourceFor = () => this.source(input.source), requestHash = hash(input), locale, copyAssets } = {}) {
    this.requireEdit(); fields(input, ['source', 'presetId', 'mutationId', 'title', 'editor', 'cardTemplate', 'fromDesignSet', 'cardMode']); uuid(input.mutationId);
    // Card Studio là trình thiết kế duy nhất cho bản nháp mới; bộ thiết kế phải có trong thư viện của Studio.
    if (input.editor !== undefined && (input.editor !== 'card' || input.source?.kind !== 'blank' || input.presetId !== 'envelope-basic'))
      throw canvasError(422, 'INVALID_EDITOR', 'Trình thiết kế phong thư chỉ áp dụng cho thiệp tự tạo.');
    if ((input.cardTemplate !== undefined && (input.editor !== 'card' || (typeof input.cardTemplate !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(input.cardTemplate)))) ||
        (input.fromDesignSet !== undefined && typeof input.fromDesignSet !== 'boolean') ||
        (input.fromDesignSet && input.cardTemplate === undefined))
      throw canvasError(422, 'INVALID_CARD_TEMPLATE', 'Bộ thiết kế không hợp lệ.');
    // Loại thiệp (chúc/mời) người dùng chọn khi tạo, kể cả khi bắt đầu từ một bộ thiết kế.
    if (input.cardMode !== undefined && (input.editor !== 'card' || !CARD_CHOICES.mode.includes(input.cardMode)))
      throw canvasError(422, 'INVALID_CARD_MODE', 'Loại thiệp trống không hợp lệ.');
    if (input.presetId !== undefined && !PRESETS.some(preset => preset.id === input.presetId)) throw canvasError(422, 'INVALID_PRESET', 'Bố cục chưa được hỗ trợ.');
    const previous = await this.repository.findCreate(user.sub, input.mutationId, requestHash);
    if (previous) return { ...previous, design: designView(previous.design) };
    const resolved = await sourceFor();
    const localize = (key, params) => serverText(locale ?? 'vi', key, params);
    const document = validateDocument(resolved.document || createDocument({ presetId: input.presetId || 'blank', localize }));
    const selected = input.cardTemplate && this.studioCatalog
      ? await this.studioCatalog.getPublished('set', input.cardTemplate) : null;
    if (input.cardTemplate && !selected && (this.studioCatalog || !CARD_TEMPLATE_IDS.includes(input.cardTemplate)))
      throw canvasError(422, 'INVALID_CARD_TEMPLATE', 'Bộ thiết kế không hợp lệ hoặc không còn được chọn.');
    if (input.editor === 'card') {
      const options = { mode: input.cardMode, copy: key => localize(key) };
      document.cardStudio = selected ? createCatalogCard(selected, options)
        : createCardDesign({ ...options, templateId: input.cardTemplate });
      const messageKey = cardTemplate(selected ? selected.definition.templateId : input.cardTemplate)?.messageKey;
      if (messageKey) document.bindings.message.value = localize(messageKey);
    }
    document.personalization = { version: 1, mode: document.invitation && document.elements.some(e => e.type === 'reply' && e.props.replyMode === 'attendance') ? 'self' : 'manual' };
    const now = new Date().toISOString();
    const provenance = input.fromDesignSet ? { ...resolved.provenance, selectedCardTemplate: input.cardTemplate } : resolved.provenance;
    const record = { id: randomUUID(), ownerId: user.sub, title: title(input.title || localize('templates.draft.untitled')),
      source: resolved.source, provenance, policy: { kind: 'sender-basic', lockedElements: {} }, revision: 1,
      document, documentHash: hash(document), createdAt: now, updatedAt: now, archivedAt: null };
    let assets = [];
    if (selected?.definition.authored) {
      document.bindings = structuredClone(selected.definition.bindings);
      document.personalization.mode = selected.definition.personalization;
      document.schemaVersion = document.registryVersion = 3;
      assets = await this.studioCatalog.setAssets.copyToDesign(document, selected.definition, record, this.mediaRoot, input.mutationId);
      record.documentHash = hash(document);
    }
    validateDocument(document);
    const prepareCopies = copyAssets && (async remaining => {
      const copies = await copyAssets(document, record, this.mediaRoot, input.mutationId, remaining);
      record.provenance.artworkIds = copies.map(asset => asset.id);
      record.documentHash = hash(document);
      validateDocument(document);
      return copies;
    });
    const result = await this.repository.create(user.sub, input.mutationId, requestHash, record, assets, prepareCopies);
    return { ...result, design: designView(result.design) };
  }
  async regift(user, gift, input) {
    fields(input, ['mutationId']);
    if (gift.paidCommunity) throw canvasError(403, 'COMMUNITY_LICENSE', 'Quyền sử dụng chỉ dành cho một thiết kế.');
    if (!gift.documentSnapshot?.cardStudio) throw canvasError(410, 'LEGACY_GIFT_RETIRED', 'Thiệp cũ không còn tặng lại được. Hãy tạo thiết kế mới bằng Card Studio.');
    const source = { kind: 'blank' };
    return this.create(user, { source, mutationId: input.mutationId }, {
      requestHash: hash({ regift: gift.id, ...input }),
      sourceFor: async () => ({ source, provenance: { adapter: 'blank', regift: true }, document: cleanGiftLayout(gift.documentSnapshot) }),
    });
  }
  enforcePolicy(current, document) {
    if (['envelopeStudio', 'cardStudio'].some(key => Object.hasOwn(current.document ?? {}, key) !== Object.hasOwn(document, key)))
      throw canvasError(422, 'INVALID_EDITOR', 'Không thể thay đổi loại trình thiết kế của bản nháp.');
    const before = current.document?.cardStudio?.templateId;
    const after = document.cardStudio?.templateId;
    if (before !== after && (catalogTemplateRef(before) || catalogTemplateRef(after)))
      throw canvasError(422, 'INVALID_CARD_TEMPLATE', 'Không thể đổi phiên bản của bộ thiết kế trên bản nháp.');
    return enforceEditPolicy(current, document);
  }
  async assetsFor(ownerId, document, design) {
    if(document.assets.some(a=>a.kind==='video'))requireLocalVideo();
    for (const id of document.assets.map(a => a.assetId)) {
      const a = await this.repository.getAsset(ownerId, id);
      if (!a || a.status !== 'ready') throw canvasError(422, 'ASSET_NOT_READY', 'Ảnh không thuộc tài khoản hoặc chưa sẵn sàng.', [{ path: `assets.${id}`, code: 'ASSET_NOT_READY' }]);
      if (a.designId !== design?.id && a.storageKey === artworkStorageKey(ownerId, id) && !design?.provenance?.artworkIds?.includes(id))
        throw canvasError(403, 'COMMUNITY_LICENSE', 'Ảnh đi kèm chỉ dùng trong thiết kế được cấp.');
      const effect = document.cardStudio?.backgroundEffect;
      if (effect?.assetId === id && effect.frameDelays && (a.width !== 96 || a.height !== 96 * effect.frameDelays.length))
        throw canvasError(422, 'INVALID_EFFECT_FRAMES', 'Số khung hình không khớp tệp hiệu ứng.');
      const ref=document.assets.find(ref=>ref.assetId===id);
      if(ref.kind!==(a.mediaKind||'image'))throw canvasError(422,'ASSET_KIND','Kiểu tài sản không khớp nội dung.');
    }
  }
  async save(user, id, input, onCommit) {
    this.requireEdit(); uuid(id, 'designId'); fields(input, ['expectedRevision', 'mutationId', 'title', 'document']); revision(input.expectedRevision); uuid(input.mutationId);
    if (input.expectedRevision === 0xFFFFFFFF) throw canvasError(409, 'REVISION_LIMIT', 'Revision đã tới giới hạn kỹ thuật. Tạo bản sao để tiếp tục.');
    const document = validateDocument(input.document, { mode: 'draft' }); const name = title(input.title);
    // Validate before adapter; adapter revalidates immutable policy under the same CAS lock.
    const design = await this.get(user, id);
    if(this.musicLibrary){
      const disabled=new Set((await this.musicLibrary.list()).items.filter(row=>row.status==='disabled').map(row=>row.key));
      const references = doc => [
        ...[doc.soundtrack?.id, doc.cardStudio?.items.record?.trackId, doc.cardStudio?.music?.trackId].filter(Boolean).map(id => `music:${id}`),
        ...doc.elements.filter(e => e.sound?.kind === 'library').map(e => `sfx:${e.sound.version}:${e.sound.id}`),
      ];
      const previous=new Set(references(design.document));
      if(references(document).some(key=>disabled.has(key)&&!previous.has(key)))throw canvasError(422,'AUDIO_SELECTION_DISABLED','Âm này đã ngừng cho chọn mới. Hãy chọn âm khác. Quà đã gửi vẫn giữ nguyên.');
    }
    if(this.flags.sfxCreate===false)for(const element of document.elements)if(element.sound&&canonicalStringify(element.sound)!==canonicalStringify(design.document.elements.find(e=>e.id===element.id)?.sound||null))this.requireSoundCreate();
    const nextAudio = document.cardStudio?.items.record?.assetId;
    if (nextAudio && nextAudio !== design.document.cardStudio?.items.record?.assetId) this.requireSoundCreate();
    const nextMusic = document.cardStudio?.music?.assetId;
    if (nextMusic && nextMusic !== design.document.cardStudio?.music?.assetId) this.requireSoundCreate();
    await this.assetsFor(user.sub, document, design);
    const result = await this.repository.save(user.sub, id, { ...input, title: name, document, documentHash: hash(document), requestHash: hash(input), assetIds: assetIds(document) }, (current, connection) => {
      this.enforcePolicy(current, document);
      if (this.studioCatalog) {
        const previous = current.document.cardStudio;
        return this.studioCatalog.requireSelectableStickers(previous, document.cardStudio, connection)
          .then(() => this.studioCatalog.requireSelectableResources(previous, document.cardStudio, connection));
      }
    });
    if (!result.replayed) {
      onCommit?.(design, { title: name, document }, result);
      this.analytics?.record('draft_saved', id, sourceCard(design));
    }
    return result;
  }
  async duplicate(user, id, input) {
    this.requireEdit(); fields(input, ['mutationId']); uuid(input.mutationId);
    const previous = await this.repository.findCreate(user.sub, input.mutationId, hash({ duplicateOf: id, ...input }));
    if (previous) return { ...previous, design: designView(previous.design) };
    const current = await this.get(user, id);
    if (current.provenance?.paidCommunity) throw canvasError(403, 'COMMUNITY_LICENSE', 'Quyền sử dụng chỉ dành cho một thiết kế.');
    const document = duplicateDocument(designView(current).document, { idFactory: () => randomUUID() });
    const mapping = new Map(current.document.elements.map((e, i) => [e.id, document.elements[i].id]));
    const policy = copy(current.policy); policy.lockedElements = Object.fromEntries(Object.entries(policy.lockedElements || {}).map(([key, value]) => [mapping.get(key) || key, value]));
    if (policy.photoId) policy.photoId = mapping.get(policy.photoId);
    const now = new Date().toISOString();
    const provenance=copy(current.provenance);
    if (provenance.publishedEdit || provenance.selectedCardTemplate) provenance.derived = true;
    delete provenance.slotMap;
    delete provenance.selectedCardTemplate;
    delete provenance.publishedEdit;
    const record = { ...copy(current), provenance, id: randomUUID(), title: title(`${repairDraftTitle(current.title).slice(0, 108)} (bản sao)`), document, documentHash: hash(document), revision: 1, policy, createdAt: now, updatedAt: now, archivedAt: null };
    await this.assetsFor(user.sub, document, current);
    const result = await this.repository.create(user.sub, input.mutationId, hash({ duplicateOf: id, ...input }), record);
    return { ...result, design: designView(result.design) };
  }
  async check(design, { getAsset = id => this.repository.getAsset(design.ownerId, id), delivery = false, existingPublication = false, anonymous = false } = {}) {
    return checkPublication(design, { getAsset, assetExists: asset => this.assetExists(asset), config: this.config, delivery, existingPublication, anonymous });
  }
  assetPath(asset) {
    if (!/^[\da-f-]{36}\.(png|jpg|webp|wav|webm|mp3|m4a)$/.test(asset.storageKey)) throw canvasError(404, 'ASSET_NOT_FOUND', 'Không tìm thấy tài sản.');
    return path.join(this.mediaRoot, asset.storageKey);
  }
  assetExists(asset) { return fs.existsSync(this.assetPath(asset)); }
  async preflight(user, id, input) {
    fields(input, ['expectedRevision', 'delivery', 'anonymous']); revision(input.expectedRevision); anonymousFlag(input.anonymous); const d = await this.get(user, id);
    if(d.document.assets.some(a=>a.kind==='video'))requireLocalVideo();
    if (d.revision !== input.expectedRevision) throw canvasError(409, 'REVISION_CONFLICT', 'Thiết kế đã thay đổi. Tải lại để kiểm tra bản mới.');
    const result = await this.check(d, { delivery: input.delivery === true, anonymous: input.anonymous === true });
    if (result.canPublish) this.analytics?.record('draft_completed', id, sourceCard(d));
    // Gói thiệp: báo riêng khi bản nháp dùng tính năng khóa hoặc nhập danh sách mà chưa đủ lượt.
    const plan = await this.cardPlans?.preflightBlockers(d) ?? [];
    if (plan.length) return { ...result, canPublish: false, blockers: [...(result.blockers ?? []), ...plan] };
    return result;
  }
  requireProfile() {
    if (!this.profile.supported) throw canvasError(503, 'CANVAS_PROFILE_UNSUPPORTED', 'Cấu hình storage canvas chưa đồng nhất; xuất bản đang bị chặn.');
    if (!this.flags.publish) throw canvasError(503, 'CANVAS_PUBLISH_DISABLED', 'Xuất bản thiết kế đang tạm tắt.');
  }
  async publish(user, input, { locale } = {}) {
    requireSender(user, 'errors.admin.sendCard');
    this.requireProfile(); fields(input, ['designId', 'expectedRevision', 'expectedDocumentHash', 'idempotencyKey', 'access', 'password', 'delivery', 'anonymous']); uuid(input.designId, 'designId'); uuid(input.idempotencyKey, 'idempotencyKey'); revision(input.expectedRevision); anonymousFlag(input.anonymous);
    if (!/^sha256:[a-f0-9]{64}$/.test(input.expectedDocumentHash || '')) throw canvasError(422, 'INVALID_HASH', 'Document hash không hợp lệ.');
    const { password, delivery: deliveryInput, ...request } = input;
    const delivery = await prepareDelivery(deliveryInput, user.sub, request.idempotencyKey, this.config.jwtSecret);
    const protection = password === undefined ? {} : {
      [delivery?.mode === 'roster' ? 'rosterPasswordHash' : 'passwordHash']:
        await hashGiftPassword(password, user.sub, request.idempotencyKey, this.config.jwtSecret),
    };
    // Lượt giữ cho danh sách người nhận được trả lại nếu giao dịch xuất bản thất bại sau đó.
    let planTerms = null;
    try {
      return await this.publication.publish(user.sub, request, hash({ ...request, ...protection, ...(delivery ? { delivery } : {}) }), context => this.buildPublication(user, input, context, protection, delivery, terms => { planTerms = terms; }, locale));
    } catch (error) {
      await planTerms?.release?.().catch(() => {});
      throw error;
    }
  }
  async buildPublication(user, input, context, protection, delivery, setPlanTerms, locale) {
    const request = { access: input.access };
    const anonymous = input.anonymous === true;
    const d = context.design;
    if (d.provenance?.publishedEdit)
      throw canvasError(422, 'PUBLISHED_EDIT_DRAFT', 'Hãy cập nhật thiệp đã gửi hoặc tạo bản sao để xuất bản thiệp mới.');
    if(d.document.assets.some(a=>a.kind==='video'))requireLocalVideo();
    const actualHash = hash(validateDocument(d.document, { mode: 'draft' }));
    if (actualHash !== input.expectedDocumentHash) throw canvasError(409, 'DOCUMENT_HASH_CONFLICT', 'Nội dung không khớp revision yêu cầu.');
    const p = await this.check(d, { ...context, delivery: Boolean(delivery), anonymous });
    if (!p.canPublish) throw canvasError(422, 'PUBLISH_BLOCKED', 'Thiết kế chưa đủ điều kiện xuất bản.', p.blockers);
    const planDesign = delivery ? { ...d, document: { ...d.document, personalization: delivery.mode === 'roster'
      ? { version: 1, mode: 'list', names: delivery.rows } : { version: 1, mode: 'manual' } } } : d;
    const planTerms = await this.cardPlans?.publishTerms(planDesign, context.cardPlanTransaction) ?? null;
    setPlanTerms(planTerms);
    const document = publicDocument(d.document);
    if (delivery) document.personalization = { version: 1, mode: delivery.mode === 'roster' ? 'list' : 'manual' };
    if (document.personalization?.mode && document.personalization.mode !== 'manual') document.bindings.recipientName.value = '';
    const now = new Date().toISOString(); const versionId = randomUUID();
    const giftTitle = repairDraftTitle(d.title);
    const gift = { id: randomUUID(), slug: randomId(24), userId: user.sub, title: giftTitle, templateTitle: giftTitle,
      templateId: d.source.kind === 'template' ? d.source.templateId : null, templateVersionId: d.source.templateVersionId, sourceKind: d.source.kind, designVersionId: versionId,
      theme: 'violet', recipientName: document.bindings.recipientName.value, senderName: d.document.bindings.senderName.value, message: d.document.bindings.message.value,
      ...(delivery ? giftDelivery(delivery, now) : createRecipients(d.document.personalization, user.sub)), ...planTerms?.giftFields, imageFile: null, replyCount: 0, createdAt: now, expiresAt: new Date(Date.now() + this.config.giftTtlDays * 86400000).toISOString(),
      ...(document.invitation ? { eventClockIds: eventClockIds(d) } : {}),
      ...(d.provenance?.paidCommunity && { paidCommunity: true }),
      documentSnapshot: document, runtimeVersion: runtimeVersionFor(document), assetIds: assetIds(document), ...createGiftAccess(request.access), ...protection };
    if (anonymous) {
      // Gửi ẩn danh: thiệp đã gửi chỉ mang bí danh thay cho tên người gửi. Bản lưu phiên bản thiết kế giữ nguyên bản nháp.
      const signer = serverText(locale ?? 'vi', 'inbox.anonymousSigner');
      const snapshot = structuredClone(document);
      snapshot.bindings.senderName = { ...snapshot.bindings.senderName, value: signer };
      Object.assign(gift, { senderName: signer, anonymous: true, documentSnapshot: snapshot });
    }
    const version = { id: versionId, designId: d.id, revision: d.revision, schemaVersion: document.schemaVersion, runtimeVersion: runtimeVersionFor(document), documentHash: actualHash, document, createdAt: now };
    return { gift, version, assetIds: gift.assetIds };
  }
}
