import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { replaceFileWithRetry } from '../../shared/atomic-file.mjs';
import { canvasError, owned } from './errors.mjs';
import { localizedError } from '../../shared/http.mjs';
import { checkReplyReplay, checkReplySubmissionScope } from '../gifts/replies.mjs';
import { AUDIO_LIMITS } from '../../../web/js/shared/canvas/audio-pcm.js';
import { verifiedClockIds } from './published-event-clocks.mjs';

const empty = () => ({ formatVersion: 1, designs: {}, creates: {}, mutations: {}, assets: {}, contexts: {}, publications: {}, versions: {}, replies: {} });
const clone = value => structuredClone(value);
const processQueues = new Map();
const senderCard = draft => draft?.document?.cardStudio && draft.provenance?.purpose !== 'creator';

function trashedDraft(state, ownerId, id) {
  const draft = state.designs[id];
  if (draft?.ownerId !== ownerId || !draft.archivedAt || !senderCard(draft))
    throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
  return draft;
}

// One process only. A single atomic rename commits document+ACK or publication+pins+result.
// Uncommitted .tmp files are never read. GC is deliberately disabled, so orphan bytes are recoverable.
export class JsonDesignRepository {
  constructor(filepath, { fault = () => {} } = {}) {
    this.filepath = path.resolve(filepath); this.fault = fault;
    fs.mkdirSync(path.dirname(filepath), { recursive: true });
    if (!fs.existsSync(filepath)) this.write(empty());
    this.read();
  }
  read() {
    const state = JSON.parse(fs.readFileSync(this.filepath, 'utf8'));
    if (state.formatVersion !== 1 || !state.designs || !state.publications) throw new Error('Unsupported canvas aggregate; restore a compatible backup.');
    return state;
  }
  write(state) {
    const temporary = `${this.filepath}.${randomUUID()}.tmp`;
    let fd;
    try {
      fd = fs.openSync(temporary, 'wx');
      fs.writeFileSync(fd, JSON.stringify(state)); fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
      this.fault('beforeCommit'); replaceFileWithRetry(temporary, this.filepath); this.fault('afterCommit');
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  }
  async exclusive(work) {
    const previous = processQueues.get(this.filepath) || Promise.resolve();
    let release; const current = new Promise(resolve => { release = resolve; }); processQueues.set(this.filepath, current);
    await previous;
    try { return await work(); } finally { release(); if (processQueues.get(this.filepath) === current) processQueues.delete(this.filepath); }
  }
  async change(work) {
    return this.exclusive(async () => { const state = this.read(); const result = await work(state); this.write(state); return clone(result); });
  }
  owner(state, ownerId, id) { const record = state.designs[id]; return owned(record?.ownerId === ownerId ? record : null); }
  replay(record, hash) {
    if (record.requestHash !== hash) throw canvasError(409, 'IDEMPOTENCY_CONFLICT', 'Mã thao tác đã được dùng cho nội dung khác.');
    return { ...clone(record.result), replayed: true };
  }
  async list(ownerId, { offset = 0, limit = 50, trash = false } = {}) {
    const order = trash ? 'archivedAt' : 'updatedAt';
    return Object.values(this.read().designs)
      .filter(d => d.ownerId === ownerId && Boolean(d.archivedAt) === trash && senderCard(d))
      .sort((a, b) => b[order].localeCompare(a[order]) || b.id.localeCompare(a.id)).slice(offset, offset + limit);
  }
  async get(ownerId, id) { const d = this.read().designs[id]; return d?.ownerId === ownerId && !d.archivedAt ? clone(d) : null; }
  async findCreate(ownerId, mutationId, requestHash) {
    const state = this.read();
    const record = state.creates[`${ownerId}:${mutationId}`];
    return record ? this.replayCreate(state, ownerId, record, requestHash) : null;
  }
  replayCreate(state, ownerId, record, requestHash) {
    this.owner(state, ownerId, record.result?.design?.id);
    return this.replay(record, requestHash);
  }
  async create(ownerId, mutationId, requestHash, record, assets = [], precondition) {
    return this.change(state => {
      const key = `${ownerId}:${mutationId}`;
      if (state.creates[key]) return this.replayCreate(state, ownerId, state.creates[key], requestHash);
      if (precondition?.id) {
        const source = this.owner(state, ownerId, precondition.id);
        if (source.archivedAt || source.revision !== precondition.expectedRevision || source.documentHash !== precondition.expectedDocumentHash) throw canvasError(409,'REVISION_CONFLICT','Bản gốc đã đổi. Xem lại trước khi tạo bản mới.');
        for (const ref of record.document.assets) if (!assets.some(a=>a.id===ref.assetId) && (state.assets[ref.assetId]?.ownerId !== ownerId || state.assets[ref.assetId]?.status !== 'ready')) throw canvasError(422,'ASSET_NOT_READY','Ảnh không còn khả dụng.');
      }
      const result = { design: record, replayed: false };
      for (const asset of assets) state.assets[asset.id] = clone(asset);
      state.designs[record.id] = clone(record); state.creates[key] = { requestHash, result: clone(result) };
      return result;
    });
  }
  async save(ownerId, id, input, validateCurrent) {
    return this.change(async state => {
      const current = this.owner(state, ownerId, id); const key = `${id}:${input.mutationId}`;
      if (state.mutations[key]) return this.replay(state.mutations[key], input.requestHash);
      if (current.revision !== input.expectedRevision) throw canvasError(409, 'REVISION_CONFLICT', 'Thiết kế đã thay đổi ở phiên khác. Giữ bản local và tải lại để đối chiếu.', [{ path: 'revision', revision: current.revision }]);
      // Chờ policy bất đồng bộ trước khi ghi, giống MySQL Repository.
      await validateCurrent?.(clone(current));
      for (const assetId of input.assetIds) if (state.assets[assetId]?.ownerId !== ownerId || state.assets[assetId].status !== 'ready') throw canvasError(422, 'ASSET_NOT_READY', 'Ảnh không thuộc tài khoản hoặc chưa sẵn sàng.');
      state.designs[id] = { ...current, title: input.title, document: clone(input.document), schemaVersion: input.document.schemaVersion, documentHash: input.documentHash, revision: current.revision + 1, updatedAt: new Date().toISOString() };
      const result = { designId: id, mutationId: input.mutationId, savedRevision: current.revision + 1, documentHash: input.documentHash, replayed: false };
      state.mutations[key] = { requestHash: input.requestHash, result }; return result;
    });
  }
  async archive(ownerId, id) { return this.change(state => { this.owner(state, ownerId, id).archivedAt = new Date().toISOString(); return { archived: true }; }); }
  async restore(ownerId, id) {
    return this.change(state => {
      trashedDraft(state, ownerId, id).archivedAt = null;
    });
  }
  async purge(ownerId, id) {
    return this.change(state => {
      const draft = trashedDraft(state, ownerId, id);
      // Publications, checkout contexts and consumed create keys retain their original identity.
      state.designs[id] = { id, ownerId, source: draft.source, revision: draft.revision, archivedAt: draft.archivedAt, purged: true };
      // Keep the mutation key consumed, but erase its copy of the editable document.
      for (const request of Object.values(state.creates))
        if (request.result?.design?.id === id) request.result = { design: { id } };
      for (const key of Object.keys(state.mutations))
        if (key.startsWith(id + ':')) delete state.mutations[key];
      const pinned = new Set(Object.values(state.publications).flatMap(p => p.assetIds || []));
      for (const draft of Object.values(state.designs))
        for (const ref of draft.document?.assets || []) pinned.add(ref.assetId);
      for (const asset of Object.values(state.assets))
        if (asset.designId === id && !pinned.has(asset.id)) delete state.assets[asset.id];
    });
  }
  async insertAsset(ownerId, designId, asset, {prepare}={}) {
    return this.change(async state => {
      this.owner(state, ownerId, designId);
      const existing=state.assets[asset.id];
      if(existing){if(existing.ownerId!==ownerId||existing.contentHash!==asset.contentHash)throw canvasError(409,'ASSET_MUTATION_CONFLICT','Nội dung tải lại không khớp.');await prepare?.();return existing;}
      if(Object.values(state.assets).filter(a=>a.ownerId===ownerId&&a.status!=='removed').reduce((n,a)=>n+a.bytes,0)+asset.bytes>AUDIO_LIMITS.ownerBytes)throw canvasError(413,'ASSET_QUOTA','Tổng tài sản vượt giới hạn 50 MiB.');
      await prepare?.();state.assets[asset.id]=clone(asset);return asset;
    });
  }
  async getAsset(ownerId, id) { const asset = this.read().assets[id]; return asset?.ownerId === ownerId ? clone(asset) : null; }
  async attachContext(ownerId, orderId, mutationId, requestHash, context) {
    return this.change(state => {
      const previous = Object.values(state.contexts).find(c => c.ownerId === ownerId && c.orderId === orderId && c.mutationId === mutationId);
      if (previous) { if (previous.requestHash !== requestHash) throw canvasError(409, 'IDEMPOTENCY_CONFLICT', 'Context đã dùng cho nội dung khác.'); return { ...previous, replayed: true }; }
      const record = { ...context, ownerId, orderId, mutationId, requestHash }; state.contexts[context.contextId] = record; return { ...record, replayed: false };
    });
  }
  async listContexts(ownerId, orderId) { return Object.values(this.read().contexts).filter(c => c.ownerId === ownerId && c.orderId === orderId); }
  async getContext(ownerId, orderId, id) { const c = this.read().contexts[id]; return c?.ownerId === ownerId && c.orderId === orderId ? c : null; }
  async publish(ownerId, request, requestHash, build) {
    return this.change(async state => {
      const key = `${ownerId}:${request.idempotencyKey}`;
      if (state.publications[key]) {
        const publication = state.publications[key];
        const replay = this.replay(publication, requestHash);
        return { ...replay, publishedRevision: publication.initialRevision ?? replay.publishedRevision };
      }
      const design = this.owner(state, ownerId, request.designId);
      if (design.revision !== request.expectedRevision || design.documentHash !== request.expectedDocumentHash) throw canvasError(409, 'REVISION_CONFLICT', 'Thiết kế đã thay đổi. Xem lại trước khi xuất bản.');
      const { gift, version, assetIds } = await build({ design: clone(design), getAsset: async id => clone(state.assets[id] || null) });
      const result = { gift, publishedRevision: design.revision, replayed: false };
      state.versions[version.id] = clone(version);
      state.publications[key] = { ownerId, requestHash, assetIds, result: clone(result) };
      return result;
    });
  }
  async updatePublishedGift(ownerId, giftId, request, update) {
    return this.change(async state => {
      const publication = Object.values(state.publications).find(item => item.ownerId === ownerId && item.result.gift.id === giftId);
      if (!publication) throw localizedError(404, 'errors.gift.notFound');
      const gift = publication.result.gift;
      const previousVersion = state.versions[gift.designVersionId];
      const { version, ...result } = await update(gift, async () => {
        const design = this.owner(state, ownerId, request.designId);
        if (design.revision !== request.expectedRevision || design.documentHash !== request.expectedDocumentHash)
          throw localizedError(409, 'gift.contentEdit.conflict');
        return { design, getAsset: async id => clone(state.assets[id] ?? null) };
      });
      if (version) {
        publication.initialRevision ??= publication.result.publishedRevision;
        publication.initialDesignId ??= previousVersion.designId;
        publication.result.publishedRevision = version.revision;
        publication.assetIds = gift.assetIds;
        state.versions[version.id] = version;
      }
      return result;
    });
  }
  async findBySlug(slug) { const p = Object.values(this.read().publications).find(p => p.result.gift.slug === slug); return p ? clone(p.result.gift) : null; }
  async giftLifecycleById(giftId) {
    const gift = Object.values(this.read().publications).find(p => p.result.gift.id === giftId)?.result.gift;
    return gift ? { expiresAt: gift.expiresAt, revokedAt: gift.revokedAt } : null;
  }
  async hasGiftId(giftId) { return Boolean(await this.giftLifecycleById(giftId)); }
  async publishedClockIds(gift, { includeDraft = true } = {}) {
    const state = this.read();
    const publication = Object.values(state.publications).find(p => p.ownerId === gift.userId && p.result.gift.id === gift.id);
    if (!publication || publication.result.gift.designVersionId !== gift.designVersionId) return null;
    const version = state.versions[gift.designVersionId];
    return verifiedClockIds(gift, version, version && state.designs[version.designId], includeDraft);
  }
  async listForUser(ownerId) {
    const state = this.read();
    return Object.values(state.publications).filter(p => p.ownerId === ownerId).map(({ result: { gift } }) => ({
      ...gift, unreadCount: (state.replies[gift.id] || []).filter(reply => reply.readStatus === 'unread').length,
    }));
  }
  async repliesForGift(giftId) { return clone(this.read().replies[giftId] || []); }
  async mutateGift(giftId, update) {
    return this.change(state => {
      const p = Object.values(state.publications).find(p => p.result.gift.id === giftId);
      if (!p) throw canvasError(404, 'GIFT_NOT_FOUND', 'Không tìm thấy quà.');
      return update(p.result.gift);
    });
  }
  async revoke(ownerId, giftId, revokedAt) {
    return this.change(state => {
      const publication = Object.values(state.publications).find(p => p.ownerId === ownerId && p.result.gift.id === giftId);
      if (!publication) throw canvasError(404, 'GIFT_NOT_FOUND', 'Không tìm thấy quà.');
      publication.result.gift.revokedAt ||= revokedAt;
      return clone(publication.result.gift);
    });
  }
  async addReply(giftId, reply, invite, acceptNew = () => {}, token) {
    return this.change(state => {
      const p = Object.values(state.publications).find(p => p.result.gift.id === giftId);
      if (!p) throw canvasError(404, 'GIFT_NOT_FOUND', 'Không tìm thấy quà.');
      checkReplySubmissionScope(p.result.gift, invite, token, reply.recipientId);
      const replies = state.replies[giftId] ||= [];
      const existing = replies.find(item => item.id === reply.id);
      if (existing) return checkReplyReplay(existing, reply);
      acceptNew();
      replies.push(clone(reply));
      p.result.gift.replyCount = replies.length;
      return reply;
    });
  }
  async authorReply(giftId, id, apply) {
    return this.exclusive(() => {
      const state = this.read();
      const gift = Object.values(state.publications).find(p => p.result.gift.id === giftId)?.result.gift;
      if (!gift) throw localizedError(404, 'errors.gift.notFound');
      const reply = state.replies[giftId]?.find(item => item.id === id);
      const { changed, response } = apply(gift, reply);
      if (changed) {
        reply.message = response.reply.message;
        reply.editRevision = response.author.revision;
        this.write(state);
      }
      return response;
    });
  }
  async markRepliesRead(giftId, ids) {
    return this.change(state => {
      const replies = state.replies[giftId] || [];
      for (const reply of replies)
        if (reply.readStatus === 'unread' && ids.has(reply.id)) reply.readStatus = 'read';
      return replies.filter(reply => reply.readStatus === 'unread').length;
    });
  }
}
