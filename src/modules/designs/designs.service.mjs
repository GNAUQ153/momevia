import { sourceCard } from '../analytics/service.mjs';
import { createRecipients } from '../gifts/recipients.mjs';
import { SEMANTIC_TEMPLATE_IDS, captureSemanticRoles } from '../../../web/js/shared/canvas/template-slots.js';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { requireLocalVideo } from './local-video.service.mjs';
import { validateDocument, canonicalStringify, createDocument, duplicateDocument, assetIds, publicDocument } from '../../../web/js/shared/canvas/index.js';
import { runtimeVersionFor } from '../../../web/js/shared/canvas/schema.js';
import { photoSlots } from '../../../web/js/shared/canvas/interactions.js';
import { clearTemplateBindingDefaults } from '../../../web/js/shared/canvas/personalization.js';
import { cleanGiftLayout } from '../../../web/js/shared/canvas/clean-layout.js';
import { randomId } from '../../shared/security.mjs';
import { canvasError, fields, owned, revision, uuid } from './errors.mjs';
import { createGiftAccess } from '../gifts/access.mjs';
import { eventClockIds } from '../gifts/event-corrections.mjs';
import { serverText } from '../../shared/locale.mjs';
import { pageStudioItems } from '../../shared/studio-page.mjs';
import { isSystemTemplate, templateFieldKey } from '../../../web/js/shared/template-copy.js';
import { materializeBuiltinMedia } from './builtin-media.mjs';
import { EVENT_MEDIA } from '../../../web/js/shared/canvas/event-media.js';
import { libraryEntry, librarySnapshot } from '../../../web/js/shared/canvas/library-state.js';

import { supportsGuestTrial, validTrialText } from '../../../web/js/shared/guest-trial.js';
import { hash } from './document-hash.mjs';
import { designView, designSummary } from './design-views.mjs';
import { enforceEditPolicy } from './edit-policy.mjs';
import { checkPublication } from './publication-check.mjs';

// Giữ contract import cũ cho các module và bài kiểm thử hiện hữu.
export { hash } from './document-hash.mjs';
export { designView, designSummary, giftSummary, publicGiftView } from './design-views.mjs';

const copy = value => structuredClone(value);
function title(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 120) throw canvasError(422, 'INVALID_TITLE', 'Tên thiết kế từ 1–120 ký tự.');
  return value.trim();
}

export class DesignsService {
  constructor({ repository, publication, catalog, checkout, orders, config, flags, mediaRoot, profile }) {
    Object.assign(this, { repository, publication, catalog, checkout, orders, config, flags, mediaRoot, profile });
  }
  requireEdit() { if (!this.flags.edit) throw canvasError(503, 'CANVAS_EDIT_DISABLED', 'Tạo và chỉnh thiết kế đang tạm tắt. Quà đã gửi vẫn đọc được.'); }
  requireSoundCreate() { if(this.flags.sfxCreate===false)throw canvasError(503,'SFX_CREATE_DISABLED','Tạo âm thanh mới đang tạm tắt. Âm trong quà đã gửi vẫn dùng được.'); }
  async get(user, id) {
    uuid(id, 'designId'); const d = owned(await this.repository.get(user.sub, id));
    if (d.provenance?.purpose === 'creator' && !['creator', 'admin'].includes(user.role))
      throw canvasError(403, 'CREATOR_REQUIRED', 'Thiết kế này thuộc Creator Studio.');
    return d;
  }
  async list(user, offset = 0, limit = 50) { return (await this.repository.list(user.sub, { offset, limit })).map(designSummary); }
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
  async source(input) {
    fields(input, ['kind', 'templateId', 'templateVersionId']);
    if (input.kind === 'blank') { fields(input, ['kind']); return { source: { kind: 'blank' }, provenance: { adapter: 'blank' } }; }
    if (input.kind !== 'template' || typeof input.templateId !== 'string' || !/^[\w-]{1,128}$/.test(input.templateId)) throw canvasError(422, 'INVALID_SOURCE', 'Nguồn thiết kế không hợp lệ.');
    const template = await this.catalog.getTemplate(input.templateId);
    if (this.profile?.mode === 'mysql' && librarySnapshot()?.items.some(row => row.kind === 'template' && row.id === template.id && row.status !== 'active'))
      throw canvasError(403, 'LIBRARY_TEMPLATE_DISABLED', 'Mẫu bố cục đang tạm tắt trong thư viện.');
    if (template.versionId) {
      const version = await this.catalog.approvedVersion(template.id, input.templateVersionId || template.versionId);
      return { source: { kind: 'template', templateId: template.id, templateVersionId: version.id },
        provenance: { adapter: 'creator-v1', price: template.price }, template, version };
    }
    // Fingerprint an actual legacy preset; this is not an approved Creator TemplateVersion.
    const templateHash = hash({ id: template.id, title: template.title, theme: template.theme, scenes: template.scenes, effect: template.effect, presetDocument: createDocument({ template }) });
    const hex = templateHash.slice(7, 39).split(''); hex[12] = '5'; hex[16] = '8'; const h = hex.join('');
    const templateVersionId = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    if (input.templateVersionId && input.templateVersionId !== templateVersionId) throw canvasError(409, 'TEMPLATE_VERSION_CONFLICT', 'Mẫu đã thay đổi. Mở lại mẫu để tiếp tục.');
    return { source: { kind: 'template', templateId: template.id, templateVersionId }, provenance: { adapter: 'legacy-v1', templateHash }, template };
  }
  async create(user, input, { sourceFor = () => this.source(input.source), requestHash = hash(input), locale } = {}) {
    this.requireEdit(); fields(input, ['source', 'presetId', 'mutationId', 'title', 'purpose', 'trialBindings', 'trialOwnerId', 'trialPreview', 'trialId', 'editor']); uuid(input.mutationId);
    if (input.trialId !== undefined) {
      if (!input.trialBindings) throw canvasError(422, 'INVALID_TRIAL', 'Mã chỉnh thử cần đi kèm nội dung thử.');
      uuid(input.trialId, 'trialId');
    }
    if (input.trialOwnerId !== undefined && (input.trialBindings === undefined || input.trialOwnerId !== user.sub))
      throw canvasError(409, 'TRIAL_ACCOUNT_CHANGED', 'Tài khoản đã thay đổi. Xác nhận tài khoản để tiếp tục.');
    if (input.editor !== undefined && (input.editor !== 'envelope' || input.purpose || input.source?.kind !== 'blank' || input.presetId !== 'envelope-basic'))
      throw canvasError(422, 'INVALID_EDITOR', 'Trình thiết kế phong thư chỉ áp dụng cho thiệp tự tạo.');
    if (input.purpose !== undefined && (input.purpose !== 'creator' || input.source?.kind !== 'blank' || !['creator','admin'].includes(user.role)))
      throw canvasError(403, 'CREATOR_REQUIRED', 'Chỉ Creator được tạo nháp mẫu.');
    const previous = await this.repository.findCreate(user.sub, input.mutationId, requestHash);
    if (previous) return { ...previous, design: designView(previous.design) };
    const library = await this.library?.refresh();
    const useLibraryPresets = Boolean(library) || this.profile?.mode === 'mysql';
    if (input.presetId !== undefined && (useLibraryPresets ? !libraryEntry('preset', input.presetId) : !['blank', 'envelope-basic', 'celebration'].includes(input.presetId))) throw canvasError(422, 'INVALID_PRESET', 'Bố cục chưa được hỗ trợ.');
    const resolved = await sourceFor();
    if (useLibraryPresets && !resolved.document && !resolved.version && !resolved.template && !libraryEntry('preset', input.presetId || 'blank'))
      throw canvasError(422, 'INVALID_PRESET', 'Bố cục đang tạm tắt trong thư viện.');
    let trialPrecondition;
    if (input.trialBindings !== undefined) {
      if (!supportsGuestTrial(resolved.template) || resolved.version || input.purpose || input.presetId ||
          input.source.templateVersionId !== resolved.source.templateVersionId || !validTrialText(input.trialBindings))
        throw canvasError(422, 'TRIAL_SOURCE_UNSUPPORTED', 'Kiểm tra phiên bản mẫu và ba trường chữ đã chỉnh thử.');
      const libraryItem = library?.items.find(item => item.kind === 'template' && item.id === resolved.source.templateId);
      trialPrecondition = { templates: [{ id: resolved.template.id, price: 0 }],
        libraryRevisions: libraryItem ? [{ id: libraryItem.id, revision: libraryItem.revision }] : [] };
    }
    if (input.trialPreview !== undefined) {
      fields(input.trialPreview, ['locale', 'documentHash']);
      if (input.trialBindings === undefined || !['en','vi'].includes(input.trialPreview.locale))
        throw canvasError(422, 'INVALID_TRIAL_PREVIEW', 'Bản xem trước không hợp lệ.');
      locale = input.trialPreview.locale;
    }
    const localize = (key, params) => serverText(locale ?? 'vi', key, params);
    const document = validateDocument(resolved.document || resolved.version?.document || createDocument({
      presetId: input.presetId || (resolved.template ? 'envelope-basic' : 'blank'), template: resolved.template, localize,
    }));
    if (input.trialPreview && input.trialPreview.documentHash !== hash(document))
      throw canvasError(409, 'TEMPLATE_VERSION_CONFLICT', 'Bản xem trước đã thay đổi. Xem lại mẫu để tiếp tục.');
    if (input.editor === 'envelope') document.envelopeStudio = {};
    if (!input.purpose) document.personalization = { version: 1, mode: document.invitation && document.elements.some(e => e.type === 'reply' && e.props.replyMode === 'attendance') ? 'self' : 'manual' };
    const now = new Date().toISOString();
    const id = randomUUID();
    const assets = [];
    if (!resolved.version) assets.push(...materializeBuiltinMedia(document, { ownerId: user.sub, designId: id, mediaRoot: this.mediaRoot, createdAt: now }));
    let policy = { kind: 'sender-basic', lockedElements: {} };
    if (resolved.version) {
      const mapping = new Map();
      for (const asset of Object.values(resolved.version.assets)) {
        if (!this.assetExists(asset)) throw canvasError(503, 'DEMO_ASSET_UNAVAILABLE', 'Ảnh minh họa của mẫu đang tạm thời không khả dụng.');
        const assetId = randomUUID();
        mapping.set(asset.id, assetId);
        assets.push({ ...asset, id: assetId, ownerId: user.sub, designId: id, createdAt: now });
      }
      for (const ref of document.assets) ref.assetId = mapping.get(ref.assetId);
      for (const element of document.elements) {
        if(element.sound?.kind==='audio')element.sound.assetId=mapping.get(element.sound.assetId);
        for (const photo of photoSlots(element)) if (photo.assetId) photo.assetId = mapping.get(photo.assetId);
      }
      clearTemplateBindingDefaults(document);
      const photoId = resolved.version.photoId;
      policy = { kind: 'creator-template', editableBindings: resolved.version.bindings, photoId,
        lockedElements: Object.fromEntries(document.elements.map(element => [element.id, { editableProps: element.id === photoId ? ['assetId'] : [] }])) };
    }
    const templateTitleKey = templateFieldKey(resolved.template, 'title');
    const templateTitle = templateTitleKey ? localize(templateTitleKey) : resolved.template?.title;
    const defaultTitle = templateTitle ? localize('templates.draft.from', { title: templateTitle }).slice(0, 120)
      : localize('templates.draft.untitled');
    if (input.trialBindings !== undefined) {
      for (const [key,value] of Object.entries(input.trialBindings)) document.bindings[key].value=value;
      validateDocument(document);
    }
    const record = { id, ownerId: user.sub, title: title(input.title || defaultTitle),
      source: resolved.source, provenance: { ...resolved.provenance, ...(input.purpose ? { purpose: input.purpose } : {}),
        ...(locale && isSystemTemplate(resolved.template) ? { startingLocale: locale } : {}),
        ...(!resolved.document && !resolved.version && SEMANTIC_TEMPLATE_IDS.includes(resolved.source.templateId) ? {slotMap:{templateVersionId:resolved.source.templateVersionId,elements:captureSemanticRoles(document)}} : {}) }, policy, revision: 1, schemaVersion: document.schemaVersion,
      document, documentHash: hash(document), createdAt: now, updatedAt: now, archivedAt: null };
    validateDocument(document);
    const result = await this.repository.create(user.sub, input.mutationId, requestHash, record, assets, trialPrecondition);
    return { ...result, design: designView(result.design) };
  }
  async regift(user, gift, input) {
    fields(input, ['mutationId']);
    const source = gift.templateId ? { kind: 'template', templateId: gift.templateId, ...(gift.templateVersionId ? { templateVersionId: gift.templateVersionId } : {}) } : { kind: 'blank' };
    return this.create(user, { source, mutationId: input.mutationId }, {
      requestHash: hash({ regift: gift.id, ...input }),
      sourceFor: async () => {
        if (source.kind === 'blank') {
          if (!gift.documentSnapshot) throw canvasError(422, 'LAYOUT_UNAVAILABLE', 'Hãy chọn lại mẫu cho lượt tặng mới.');
          return { source, provenance: { adapter: 'blank' }, document: cleanGiftLayout(gift.documentSnapshot) };
        }
        const previous = source.templateVersionId && await this.catalog.reusableVersion(source.templateId, source.templateVersionId);
        // Approved Creator versions keep their existing version/lock policy. A built-in
        // legacy version is a fingerprint, not an archived Catalog version. Resolve its
        // current authorization without demanding an obsolete fingerprint, then reuse
        // the gift's own layout with personal content removed. Never downgrade a
        // Creator version or an unknown source on a conflict.
        let resolved;
        if (previous) resolved = { source, ...previous, provenance: { adapter: 'creator-v1', price: previous.template.price } };
        else {
          const current = await this.catalog.getTemplate(source.templateId);
          const systemSnapshot = gift.documentSnapshot && current.systemOwned === true && current.creator === 'Momevia Originals'
            && !current.versionId && isSystemTemplate(current);
          resolved = await this.source(systemSnapshot ? { kind: 'template', templateId: source.templateId } : source);
          if (systemSnapshot || (gift.documentSnapshot?.elements.some(e=>e.sound) && !resolved.version)) {
            const sharedImages = new Map();
            for (const ref of gift.documentSnapshot.assets) {
              const asset = await this.repository.getAsset(user.sub, ref.assetId);
              const known = asset?.ownerId === user.sub && asset.status === 'ready'
                && Object.keys(EVENT_MEDIA).find(id => asset.contentHash === `sha256:${EVENT_MEDIA[id].sha256}`);
              if (known) sharedImages.set(ref.assetId, known);
            }
            resolved.document = cleanGiftLayout(gift.documentSnapshot, { sharedImages });
          }
        }
        if (resolved.template.price > 0 && !await this.checkout.hasLicense(user.sub, source.templateId))
          throw canvasError(402, 'TEMPLATE_LICENSE_REQUIRED', 'Cần quyền dùng mẫu còn hiệu lực để tạo lượt tặng mới.');
        return resolved;
      },
    });
  }
  enforcePolicy(current, document) {
    if (Object.hasOwn(current.document ?? {}, 'envelopeStudio') !== Object.hasOwn(document, 'envelopeStudio'))
      throw canvasError(422, 'INVALID_EDITOR', 'Không thể thay đổi loại trình thiết kế của bản nháp.');
    return enforceEditPolicy(current, document);
  }
  async assetsFor(ownerId, document, creator = false) {
    if(document.assets.some(a=>a.kind==='video')){requireLocalVideo();if(creator)throw canvasError(403,'VIDEO_SENDER_ONLY','Video local chỉ dùng cho thiệp cá nhân.');}
    for (const id of document.assets.map(a => a.assetId)) {
      const a = await this.repository.getAsset(ownerId, id);
      if (!a || a.status !== 'ready') throw canvasError(422, 'ASSET_NOT_READY', 'Ảnh không thuộc tài khoản hoặc chưa sẵn sàng.', [{ path: `assets.${id}`, code: 'ASSET_NOT_READY' }]);
      const ref=document.assets.find(ref=>ref.assetId===id);
      if(ref.kind!==(a.mediaKind||'image'))throw canvasError(422,'ASSET_KIND','Kiểu tài sản không khớp nội dung.');
      if (creator && (await this.repository.get(ownerId, a.designId))?.provenance?.purpose !== 'creator')
        throw canvasError(403, 'PRIVATE_SENDER_ASSET', 'Chỉ ảnh tải từ Creator Studio được dùng để thiết kế mẫu.');
    }
  }
  async save(user, id, input) {
    this.requireEdit(); uuid(id, 'designId'); fields(input, ['expectedRevision', 'mutationId', 'title', 'document']); revision(input.expectedRevision); uuid(input.mutationId);
    if (input.expectedRevision === 0xFFFFFFFF) throw canvasError(409, 'REVISION_LIMIT', 'Revision đã tới giới hạn kỹ thuật. Tạo bản sao để tiếp tục.');
    const document = validateDocument(input.document, { mode: 'draft' }); const name = title(input.title);
    // Validate before adapter; adapter revalidates immutable policy under the same CAS lock.
    const design = await this.get(user, id);
    if(this.musicLibrary){
      const disabled=new Set((await this.musicLibrary.list()).items.filter(row=>row.status==='disabled').map(row=>row.key));
      const references=doc=>[...(doc.soundtrack?[`music:${doc.soundtrack.id}`]:[]),...doc.elements.filter(e=>e.sound?.kind==='library').map(e=>`sfx:${e.sound.version}:${e.sound.id}`)];
      const previous=new Set(references(design.document));
      if(references(document).some(key=>disabled.has(key)&&!previous.has(key)))throw canvasError(422,'AUDIO_SELECTION_DISABLED','Âm này đã ngừng cho chọn mới. Hãy chọn âm khác. Quà đã gửi vẫn giữ nguyên.');
    }
    if(this.flags.sfxCreate===false)for(const element of document.elements)if(element.sound&&canonicalStringify(element.sound)!==canonicalStringify(design.document.elements.find(e=>e.id===element.id)?.sound||null))this.requireSoundCreate();
    await this.assetsFor(user.sub, document, design.provenance?.purpose === 'creator');
    const result = await this.repository.save(user.sub, id, { ...input, title: name, document, documentHash: hash(document), requestHash: hash(input), assetIds: assetIds(document) }, current => this.enforcePolicy(current, document));
    if (design.provenance?.purpose !== 'creator' && !result.replayed)
      this.analytics?.record('draft_saved', id, sourceCard(design));
    return result;
  }
  async duplicate(user, id, input) {
    this.requireEdit(); fields(input, ['mutationId']); uuid(input.mutationId);
    const previous = await this.repository.findCreate(user.sub, input.mutationId, hash({ duplicateOf: id, ...input }));
    if (previous) return { ...previous, design: designView(previous.design) };
    const current = await this.get(user, id); const document = duplicateDocument(designView(current).document, { idFactory: () => randomUUID() });
    const mapping = new Map(current.document.elements.map((e, i) => [e.id, document.elements[i].id]));
    const policy = copy(current.policy); policy.lockedElements = Object.fromEntries(Object.entries(policy.lockedElements || {}).map(([key, value]) => [mapping.get(key) || key, value]));
    if (policy.photoId) policy.photoId = mapping.get(policy.photoId);
    const now = new Date().toISOString();
    const provenance=copy(current.provenance);
    if(current.policy.kind==='sender-basic' && SEMANTIC_TEMPLATE_IDS.includes(current.source.templateId))provenance.slotMap={templateVersionId:current.source.templateVersionId,elements:captureSemanticRoles(current.document,current.provenance?.slotMap?.elements,mapping)};
    const record = { ...copy(current), provenance, id: randomUUID(), title: title(`${current.title.slice(0, 108)} (bản sao)`), document, documentHash: hash(document), revision: 1, policy, createdAt: now, updatedAt: now, archivedAt: null };
    await this.assetsFor(user.sub, document);
    const result = await this.repository.create(user.sub, input.mutationId, hash({ duplicateOf: id, ...input }), record);
    return { ...result, design: designView(result.design) };
  }
  async check(design, { getAsset = id => this.repository.getAsset(design.ownerId, id), hasLicense = (owner, template) => this.checkout.hasLicense(owner, template), getTemplate = id => this.catalog.getTemplate(id),
    getCreditAuthority = this.publication?.quotaEnabled ? this.publication.creditAuthority.bind(this.publication) : null } = {}) {
    return checkPublication(design, { getAsset, hasLicense, getCreditAuthority, getTemplate, assetExists: asset => this.assetExists(asset), config: this.config, profile: this.profile });
  }
  assetPath(asset) {
    if (!/^[\da-f-]{36}\.(png|jpg|webp|wav|webm)$/.test(asset.storageKey)) throw canvasError(404, 'ASSET_NOT_FOUND', 'Không tìm thấy tài sản.');
    return path.join(this.mediaRoot, asset.storageKey);
  }
  assetExists(asset) { return fs.existsSync(this.assetPath(asset)); }
  async preflight(user, id, input) {
    fields(input, ['expectedRevision']); revision(input.expectedRevision); const d = await this.get(user, id);
    if(d.document.assets.some(a=>a.kind==='video'))requireLocalVideo();
    if (d.revision !== input.expectedRevision) throw canvasError(409, 'REVISION_CONFLICT', 'Thiết kế đã thay đổi. Tải lại để kiểm tra bản mới.');
    const result = await this.check(d);
    if (result.canPublish || (result.authorization.status === 'needs_template_license' && result.blockers.every(b => b.code === 'TEMPLATE_LICENSE_REQUIRED')))
      this.analytics?.record('draft_completed', id, sourceCard(d));
    return result;
  }
  requireProfile() {
    if (!this.profile.supported) throw canvasError(503, 'CANVAS_PROFILE_UNSUPPORTED', 'Cấu hình storage canvas chưa đồng nhất; xuất bản đang bị chặn.');
    if (!this.flags.publish) throw canvasError(503, 'CANVAS_PUBLISH_DISABLED', 'Xuất bản thiết kế đang tạm tắt.');
  }
  async publish(user, input) {
    this.requireProfile(); fields(input, ['designId', 'expectedRevision', 'expectedDocumentHash', 'idempotencyKey', 'access']); uuid(input.designId, 'designId'); uuid(input.idempotencyKey, 'idempotencyKey'); revision(input.expectedRevision);
    if (!/^sha256:[a-f0-9]{64}$/.test(input.expectedDocumentHash || '')) throw canvasError(422, 'INVALID_HASH', 'Document hash không hợp lệ.');
    return this.publication.publish(user.sub, input, hash(input), async context => {
      const d = context.design;
      if(d.document.assets.some(a=>a.kind==='video'))requireLocalVideo();
      const actualHash = hash(validateDocument(d.document, { mode: 'draft' }));
      if (actualHash !== input.expectedDocumentHash) throw canvasError(409, 'DOCUMENT_HASH_CONFLICT', 'Nội dung không khớp revision yêu cầu.');
      const p = await this.check(d, context);
      if (!p.canPublish) throw canvasError(p.authorization.status === 'needs_template_license' ? 402 : p.authorization.status === 'denied' ? 403 : 422, 'PUBLISH_BLOCKED', 'Thiết kế chưa đủ điều kiện xuất bản.', p.blockers);
      const document = publicDocument(d.document);
      if (d.document.personalization?.mode && d.document.personalization.mode !== 'manual') document.bindings.recipientName.value = '';
      const now = new Date().toISOString(); const versionId = randomUUID();
      const gift = { id: randomUUID(), slug: randomId(24), userId: user.sub, title: d.title, templateTitle: d.title,
        templateId: d.source.kind === 'template' ? d.source.templateId : null, templateVersionId: d.source.templateVersionId, sourceKind: d.source.kind, designVersionId: versionId,
        theme: 'violet', recipientName: d.document.personalization && d.document.personalization.mode !== 'manual' ? '' : d.document.bindings.recipientName.value, senderName: d.document.bindings.senderName.value, message: d.document.bindings.message.value,
        ...createRecipients(d.document.personalization, user.sub), imageFile: null, replyCount: 0, createdAt: now, expiresAt: new Date(Date.now() + this.config.giftTtlDays * 86400000).toISOString(),
        ...(document.invitation ? { eventClockIds: eventClockIds(d) } : {}),
        documentSnapshot: document, runtimeVersion: runtimeVersionFor(document), assetIds: assetIds(document), ...createGiftAccess(input.access) };
      const version = { id: versionId, designId: d.id, revision: d.revision, schemaVersion: document.schemaVersion, runtimeVersion: runtimeVersionFor(document), documentHash: actualHash, document, createdAt: now };
      return { gift, version, assetIds: gift.assetIds };
    });
  }
  async order(user, id) {
    const orders = await this.orders(user); const order = orders.find(o => o.id === id);
    if (!order) throw canvasError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy giao dịch.'); return order;
  }
  contextView(c) { return { contextId: c.contextId, orderId: c.orderId, designId: c.designId, designRevision: c.designRevision, documentHash: c.documentHash, source: c.source, resumePath: `/design/${c.designId}`, replayed: Boolean(c.replayed) }; }
  async attachContext(user, orderId, input) {
    fields(input, ['designId', 'expectedRevision', 'expectedDocumentHash', 'mutationId']); uuid(input.mutationId); revision(input.expectedRevision);
    const order = await this.order(user, orderId);
    const prior = (await this.repository.listContexts(user.sub, orderId)).find(c => c.mutationId === input.mutationId);
    if (prior) {
      if (prior.requestHash !== hash(input)) throw canvasError(409, 'IDEMPOTENCY_CONFLICT', 'Context đã dùng cho nội dung khác.');
      return this.contextView({ ...prior, replayed: true });
    }
    const d = await this.get(user, input.designId);
    if (d.source.kind !== 'template' || d.source.templateId !== order.templateId) throw canvasError(409, 'CONTEXT_SOURCE_MISMATCH', 'Giao dịch không khớp mẫu của thiết kế.');
    if (d.revision !== input.expectedRevision || d.documentHash !== input.expectedDocumentHash) throw canvasError(409, 'REVISION_CONFLICT', 'Lưu và kiểm tra lại thiết kế trước khi thanh toán.');
    const record = { contextId: randomUUID(), orderId, designId: d.id, designRevision: d.revision, documentHash: d.documentHash, source: copy(d.source), createdAt: new Date().toISOString() };
    return this.contextView(await this.repository.attachContext(user.sub, orderId, input.mutationId, hash(input), record));
  }
  async contexts(user, orderId) {
    await this.order(user, orderId);
    return Promise.all((await this.repository.listContexts(user.sub, orderId)).map(async c => { const d = await this.repository.get(user.sub, c.designId); return { ...this.contextView(c), title: d?.title || 'Thiết kế đã lưu', available: Boolean(d) }; }));
  }
  async context(user, orderId, contextId) {
    await this.order(user, orderId); const c = await this.repository.getContext(user.sub, orderId, contextId);
    if (!c) throw canvasError(404, 'CONTEXT_NOT_FOUND', 'Không tìm thấy context thiết kế.');
    const d = await this.get(user, c.designId);
    return { ...this.contextView(c), currentRevision: d.revision, changed: d.revision !== c.designRevision || d.documentHash !== c.documentHash };
  }
}
