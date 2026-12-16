import { checkedSettings, createRecipients, receiptFor, confirmRecipient, namingError } from './recipients.mjs';
import { RECIPIENT_LIMIT, recipientText, recipientCsv, validRecipientName } from '../../../web/js/shared/recipient-naming.js';
import { rosterCandidate, matchesDisplayName } from './delivery.mjs';
import { giftOwnerLinks } from './links.mjs';
import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { pageStudioItems } from '../../shared/studio-page.mjs';
import { randomId, sanitizeText, sanitizeOptionalText } from '../../shared/security.mjs';
import { decodePhoto } from './photo.mjs';
import { publicGiftView, giftSummary } from '../designs/design-views.mjs';
import { hash } from '../designs/document-hash.mjs';
import { createGiftAccess, giftStatus, requireActiveGift, requireGiftPermission } from './access.mjs';
import { issueGiftGrant, matchesGiftPassword, requireGiftGrant } from './password.mjs';
import { correctEvent, effectiveInvitation, eventVersion, unknownClockLayers, unresolvedCorrectedSchedule } from './event-corrections.mjs';
import { applyContentEdit, contentEditUsage, contentRevision, setContentEditLimit, startContentEdit, supportsContentEdit } from './published-edits.mjs';
import { authorOperation, authoredReplyId, checkReplyReplay, checkReplySubmissionScope, replyId, replyProof, replyRecipient, replyView, scopedReplyId } from './replies.mjs';
import { supportsRsvp, rsvpRecord, rsvpSchedule, rsvpView, updateRsvp } from './rsvp.mjs';
import { isRsvpStatus } from '../../../web/js/shared/rsvp.js';
import { setGiftArchive } from './lifecycle.mjs';
import { renewalView, renewGift } from './renewal.mjs';
import { defaultGiftEditSettings } from './edit-settings.mjs';
import { digest, readerRevision, ReaderValidators } from './reader-validator.mjs';
import { matchesEntityTag } from '../../shared/asset-response.mjs';
import { catalogTemplateRef } from '../../../web/js/shared/card-studio/templates.js';

// Card Studio starts from a blank source even for a selected design set.
// Count a set once across published revisions, never count a blank card.
function usedTemplate(gift) {
  const key = gift.documentSnapshot?.cardStudio?.templateId;
  return catalogTemplateRef(key)?.id ?? key ?? gift.templateId;
}

export class GiftService {
  constructor({ giftsRepo, repliesRepo, media, config, repliesLimit, catalog, canvas, editSettings }) {
    Object.assign(this, { giftsRepo, repliesRepo, media, config, repliesLimit, catalog, canvas, editSettings });
    this.readerValidators = new ReaderValidators();
  }
  async validateSlug(slug, { includeInboxCounts = true, withReaderRevision = false } = {}) {
    if (!/^[A-Za-z0-9_-]{18,48}$/.test(slug)) throw localizedError(404, 'errors.gift.notFound');
    let gift = this.giftsRepo.getBySlug
      ? await this.giftsRepo.getBySlug(slug, { includeInboxCounts, withReaderRevision })
      : this.giftsRepo.all().find(item => item.slug === slug);
    if (gift && !this.giftsRepo.getBySlug) {
      if (includeInboxCounts) {
        const rows = this.repliesRepo.all().filter(reply => reply.giftId === gift.id);
        gift = { ...gift, replyCount: rows.length, unreadCount: rows.filter(reply => reply.readStatus === 'unread').length };
      } else {
        // The legacy JSON store derives its total from replies only when a reader may see it.
        gift = { ...gift, replyCount: undefined };
      }
    }
    if (!gift && this.canvas?.profile.mode === 'json') {
      gift = await this.canvas.repository.findBySlug(slug);
      if (gift && includeInboxCounts) gift.unreadCount = (await this.canvas.repository.repliesForGift(gift.id)).filter(reply => reply.readStatus === 'unread').length;
    }
    if (!gift) throw localizedError(404, 'errors.gift.notFound');
    return gift;
  }
  async moderationTarget(giftId) {
    const gift = (await this.giftsRepo.get(giftId)) ??
      (this.canvas?.profile.mode === 'json' ? await this.canvas.repository.giftLifecycleById(giftId) : null);
    return gift ? { giftStatus: giftStatus(gift) } : null;
  }
  async hasModerationTarget(giftId) {
    return Boolean(await this.moderationTarget(giftId));
  }
  async validatePublicSlug(slug, invite, options) {
    const gift = await this.validateSlug(slug, options);
    if (giftStatus(gift) === 'active' && await this.moderationBlocked?.(gift.id)) {
      requireGiftPermission(gift, invite);
      throw Object.assign(localizedError(410, 'errors.gift.moderated'), { code: 'GIFT_MODERATED' });
    }
    return gift;
  }
  ownerView(gift, systemLimit) {
    const invitation = effectiveInvitation(gift);
    const cardInvitation = gift.documentSnapshot?.cardStudio?.mode === 'invitation';
    return { ...giftSummary(gift), unreadCount: gift.unreadCount ?? 0, canRegift: Boolean(this.canvas?.flags.edit && (gift.templateId || gift.documentSnapshot)),
      ...(cardInvitation ? { hasAttendance: supportsRsvp(gift), attendanceEventAt: rsvpSchedule(gift)?.eventAt,
        attendanceCount: gift.recipients?.filter(row => isRsvpStatus(row.rsvp?.status)).length ?? 0 } : {}),
      ...(this.canvas?.flags.edit && this.canvas.flags.publish && this.canvas.profile.supported && supportsContentEdit(gift)
        ? { contentEdit: contentEditUsage(gift, systemLimit) } : {}),
      ...(invitation ? { invitation, eventVersion: eventVersion(gift),
        canCorrectEvent: process.env.GIFT_EVENT_CORRECTIONS_WRITE_ENABLED !== 'false' } : {}),
      access: gift.access, inviteToken: gift.inviteToken,
      ...(Object.hasOwn(gift, 'passwordHash') || gift.rosterPasswordHash || gift.recipients?.some(row => row.privatePasswordHash) ? { passwordProtected: true } : {}),
      ...renewalView(gift, this.config.giftRenewalDays),
      ...(gift.senderArchivedAt ? { senderArchivedAt: gift.senderArchivedAt } : {}),
      // Thiệp gửi khi gói thiệp đang bật: Studio dùng mã bản thiết kế để mua thêm lượt người nhận.
      ...(gift.cardPlan?.designId ? { cardPlan: { designId: gift.cardPlan.designId, freeLimit: gift.cardPlan.freeLimit,
        confirmed: gift.recipientMode === 'self' ? gift.recipients?.length ?? 0 : null } } : {}),
      photoUrl: gift.imageFile ? `/api/gifts/gifts/${gift.slug}/photo` : null };
  }
  async ownGift(user, slug) {
    const gift = await this.validateSlug(slug);
    if (gift.userId !== user.sub) throw localizedError(404, 'errors.gift.notFound');
    return gift;
  }
  async contentEditSettings(connection) {
    return this.editSettings?.get(connection) ?? defaultGiftEditSettings();
  }
  async ownedGiftView(user, slug) {
    const gift = await this.ownGift(user, slug);
    return { ...this.ownerView(gift, (await this.contentEditSettings()).available_edit),
      hasCardStudio: Boolean(gift.documentSnapshot?.cardStudio) };
  }
  async regift(user, slug, input) {
    if (!this.canvas) throw localizedError(503, 'errors.gift.layoutDisabled');
    if (!this.canvas.writeLimit.consume(user.sub)) throw localizedError(429, 'errors.rateLimit');
    return this.canvas.service.regift(user, await this.ownGift(user, slug), input);
  }
  async editPublished(user, slug, input, apply = false) {
    if (!this.canvas) throw localizedError(503, 'errors.unavailable');
    if (!this.canvas.writeLimit.consume(user.sub)) throw localizedError(429, 'errors.rateLimit');
    const gift = await this.ownGift(user, slug);
    if (await this.moderationBlocked?.(gift.id)) throw localizedError(410, 'errors.gift.moderated');
    if (apply) return applyContentEdit(this.canvas.service, user, gift, input, await this.recoveredClockIds(gift),
      connection => this.contentEditSettings(connection));
    return startContentEdit(this.canvas.service, user, gift, input, (await this.contentEditSettings()).available_edit);
  }
  async changeContentEditLimit(giftId, input) {
    const repository = this.canvas?.profile.mode === 'json' ? this.canvas.repository : this.giftsRepo;
    if (!repository.mutateGift) throw localizedError(503, 'errors.unavailable');
    const { available_edit } = await this.contentEditSettings();
    return repository.mutateGift(giftId, gift => setContentEditLimit(gift, input, available_edit));
  }
  async mutateGift(gift, update) {
    if (gift.documentSnapshot && this.canvas?.profile.mode === 'json') return this.canvas.repository.mutateGift(gift.id, update);
    if (this.giftsRepo.mutateGift) return this.giftsRepo.mutateGift(gift.id, update);
    let result;
    this.giftsRepo.mutate(gift.id, current => { result = update(current); return current; });
    return result;
  }
  async confirmName(slug, invite, body, grant) {
    const gift = await this.validatePublicSlug(slug, invite);
    requireGiftPermission(gift, invite);
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    if (gift.cardPlan && this.cardPlans?.store.mode === 'mysql' && this.giftsRepo.client) {
      return this.giftsRepo.mutateGift(gift.id, async (current, tx) => {
        requireGiftPermission(current, invite);
        requireGiftGrant(current, grant, this.config.jwtSecret);
        const reservation = await this.cardPlans.seatFor(current, body?.token, tx);
        const receipt = confirmRecipient(current, body, reservation?.limit);
        return { id: receipt.id, name: receipt.name };
      });
    }
    // Gói thiệp: giữ một lượt trước khi ghi; trả lại nếu ghi thất bại hoặc đây là lần gửi lại cùng mã.
    const seat = await this.cardPlans?.seatFor(gift, body?.token) ?? null;
    let fresh = false;
    try {
      const result = await this.mutateGift(gift, current => {
        requireGiftPermission(current, invite);
        requireGiftGrant(current, grant, this.config.jwtSecret);
        const before = current.recipients?.length ?? 0;
        const receipt = confirmRecipient(current, body, seat?.limit);
        fresh = (current.recipients?.length ?? 0) > before;
        return { id: receipt.id, name: receipt.name };
      });
      if (!fresh) await seat?.release?.();
      return result;
    } catch (error) {
      await seat?.release?.().catch(() => {});
      throw error;
    }
  }
  async openRoster(slug, invite, body) {
    const gift = await this.validatePublicSlug(slug, invite);
    requireGiftPermission(gift, invite);
    if (gift.deliveryMode !== 'roster') throw localizedError(404, 'errors.notFound');
    const candidate = rosterCandidate(gift, body?.name, this.config.jwtSecret);
    const expected = candidate?.privatePasswordHash ?? gift.rosterPasswordHash;
    const checkedPassword = !expected || await matchesGiftPassword(body?.password, expected);
    if (!candidate || !checkedPassword) throw namingError('delivery.wrongCredentials', 403);
    if (candidate.confirmedAt) return candidate.token;
    return this.mutateGift(gift, current => {
      requireGiftPermission(current, invite);
      const receipt = receiptFor(current, candidate.token);
      receipt.confirmedAt ??= new Date().toISOString();
      return receipt.token;
    });
  }
  async recipientResults(user, slug) {
    const gift = await this.ownGift(user, slug);
    const replies = await this.giftReplies(gift);
    const { url: publicUrl, inviteUrl } = giftOwnerLinks(this.config.baseUrl, gift);
    const hasRsvp = supportsRsvp(gift);
    const replied = new Set(replies.map(reply => reply.recipientId));
    const recipients = (gift.recipients || []).map(row => {
      const { token, rsvp, openingNameHash, openingExactNameHash, privatePasswordHash, ...receipt } = row;
      const link = new URL(inviteUrl || publicUrl);
      if (receipt.source === 'list' && gift.deliveryMode !== 'roster') link.searchParams.set('r', token);
      const responded = replied.has(receipt.id) || (hasRsvp && isRsvpStatus(rsvp?.status));
      return { ...receipt, ...(hasRsvp ? { rsvp: rsvpRecord(row) } : {}),
        ...(gift.deliveryMode === 'roster' ? { openingName: matchesDisplayName(row, this.config.jwtSecret) ? row.name : null } : {}),
        url: link.href, status: responded ? 'replied' : receipt.confirmedAt ? 'confirmed' : 'created' };
    });
    if (!hasRsvp) return { recipients, deliveryMode: gift.deliveryMode };
    const { eventAt, timeZone } = rsvpSchedule(gift);
    const now = Date.now();
    const accepting = giftStatus(gift, now) === 'active' && gift.access?.send !== 'disabled' && now < Date.parse(eventAt);
    return { recipients, deliveryMode: gift.deliveryMode, attendance: { eventAt, timeZone, accepting } };
  }
  async recipientRows(user, slug) { return (await this.recipientResults(user, slug)).recipients; }
  async recipientExport(user, slug) { return recipientCsv(await this.recipientRows(user, slug)); }
  async publicStatus(slug, invite, token, grant) {
    const gift = await this.validatePublicSlug(slug, invite, { includeInboxCounts: false });
    requireGiftPermission(gift, invite);
    receiptFor(gift, token, gift.recipientMode === 'list' || Boolean(token));
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    return { status: 'active', eventVersion: eventVersion(gift) };
  }
  async recoveredClockIds(gift, includeDraft = true) {
    if (Array.isArray(gift.eventClockIds) || !gift.designVersionId || !unknownClockLayers(gift).length) return null;
    return (await this.canvas?.publication?.publishedClockIds?.(gift, { includeDraft })) ?? null;
  }
  async eventEditor(user, slug) {
    const gift = await this.ownGift(user, slug);
    requireActiveGift(gift);
    const recovered = await this.recoveredClockIds(gift);
    return { ...this.ownerView(gift), clockChoices: recovered == null ? unknownClockLayers(gift) : [],
      canResolvePrevious: unresolvedCorrectedSchedule(gift), canConfirmClockLinks: unresolvedCorrectedSchedule(gift) && recovered != null };
  }
  async eventReader(gift) {
    if (!unresolvedCorrectedSchedule(gift)) return gift;
    // Public content must stay stable when someone edits a draft later. Only
    // use immutable evidence here. A sender correction can verify and pin
    // evidence from the original draft revision in its normal write transaction.
    const recovered = await this.recoveredClockIds(gift, false);
    return recovered == null ? gift : { ...gift, eventClockIds: recovered };
  }
  async correctInvitation(user, slug, body) {
    const gift = await this.ownGift(user, slug);
    if (process.env.GIFT_EVENT_CORRECTIONS_WRITE_ENABLED === 'false') throw localizedError(503, 'errors.unavailable');
    const invite = effectiveInvitation(gift);
    // The evidence identifies one immutable published document. A concurrent
    // draft edit cannot invalidate an already verified original hash.
    const checkClocks = invite && (body?.eventAt !== invite.eventAt || body?.timeZone !== invite.timeZone || body?.venue === invite.venue);
    const replay = gift.eventCorrections?.some(item => item.mutationId === body?.mutationId);
    const recovered = checkClocks && !replay ? await this.recoveredClockIds(gift) : null;
    const result = await this.mutateGift(gift, current => correctEvent(current, user.sub, body, Date.now(), recovered));
    if (!result) throw localizedError(404, 'errors.gift.notFound');
    return result;
  }
  async activeCoverGift(user, slug) {
    const gift = await this.ownGift(user, slug);
    requireActiveGift(gift);
    if (gift.documentSnapshot && (!this.canvas || !this.canvas.flags.read))
      throw localizedError(503, 'errors.gift.canvasReadDisabled');
    return gift;
  }
  async cover(user, slug) {
    const gift = await this.activeCoverGift(user, slug);
    const view = publicGiftView(await this.eventReader(gift));
    const multiple = ['list', 'self'].includes(gift.recipientMode);
    if (multiple && view.documentSnapshot) view.documentSnapshot.bindings.recipientName.value = '';
    const revision = contentRevision(gift);
    return { id: gift.id, eventVersion: eventVersion(gift), ...(revision ? { contentRevision: revision } : {}), recipientMode: view.recipientMode,
      ...(view.documentSnapshot ? { document: view.documentSnapshot } :
        { legacy: { recipientName: multiple ? '' : view.recipientName, senderName: view.senderName,
          theme: gift.theme, hasPhoto: Boolean(gift.imageFile) } }) };
  }
  async coverStatus(user, slug) {
    const gift = await this.activeCoverGift(user, slug);
    const revision = contentRevision(gift);
    return { eventVersion: eventVersion(gift), ...(revision ? { contentRevision: revision } : {}) };
  }
  async coverPhoto(user, slug) {
    const gift = await this.activeCoverGift(user, slug);
    if (!gift.imageFile) throw localizedError(404, 'errors.gift.emptyPhoto');
    return this.media.find(gift.imageFile);
  }
  async coverAsset(user, slug, id) {
    const gift = await this.activeCoverGift(user, slug);
    return this.publishedImage(gift, id);
  }
  async publishedImage(gift, id) {
    if (!gift.documentSnapshot || !gift.assetIds?.includes(id)) throw localizedError(404, 'errors.notFound');
    const { profile, publication, repository, service } = this.canvas;
    const asset = profile.mode === 'mysql' ? await publication.pinnedAsset(gift.slug, id) : await repository.getAsset(gift.userId, id);
    if (!asset || asset.status !== 'ready' || !['image/webp','image/png','image/jpeg'].includes(asset.mime) || !service.assetExists(asset))
      throw localizedError(404, 'errors.notFound');
    return { filePath: service.assetPath(asset), contentType: asset.mime };
  }
  async previewSticker(gift, { assetId, id, revision }) {
    if (!gift || !this.openToLink(gift)) return null;
    if (assetId) return (await this.publishedImage(gift, assetId)).filePath;
    return this.canvas.service.studioCatalog.publicStickerMedia(id, revision);
  }
  async revoke(user, slug) {
    const gift = await this.ownGift(user, slug);
    if (gift.revokedAt) return this.ownerView(gift);
    const revokedAt = new Date().toISOString();
    if (gift.documentSnapshot && this.canvas?.profile.mode === 'json')
      return this.ownerView(await this.canvas.repository.revoke(user.sub, gift.id, revokedAt));
    if (this.giftsRepo.revoke) return this.ownerView(await this.giftsRepo.revoke(user.sub, gift.id, revokedAt));
    return this.ownerView(this.giftsRepo.update(gift.id, { revokedAt }));
  }
  async archive(user, slug, body) {
    const gift = await this.ownGift(user, slug);
    const result = await this.mutateGift(gift, current => setGiftArchive(current, user.sub, body));
    if (!result) throw localizedError(404, 'errors.gift.notFound');
    return result;
  }
  async renew(user, slug, body) {
    const gift = await this.ownGift(user, slug);
    const result = await this.mutateGift(gift, current => renewGift(current, user.sub, body, this.config.giftRenewalDays));
    if (!result) throw localizedError(404, 'errors.gift.notFound');
    return result;
  }
  async senderGifts(user) {
    const legacyStats = new Map();
    if (!this.giftsRepo.allForUser) {
      for (const reply of this.repliesRepo.all()) {
        const stat = legacyStats.get(reply.giftId) || { replyCount: 0, unreadCount: 0 };
        stat.replyCount++;
        stat.unreadCount += Number(reply.readStatus === 'unread');
        legacyStats.set(reply.giftId, stat);
      }
    }
    const items = this.giftsRepo.allForUser
      ? await this.giftsRepo.allForUser(user.sub)
      : this.giftsRepo.all().filter(item => item.userId === user.sub).reverse().map(gift => ({
        ...gift, ...(legacyStats.get(gift.id) || { replyCount: 0, unreadCount: 0 }),
      }));
    if (this.canvas?.profile.mode === 'json') items.push(...await this.canvas.repository.listForUser(user.sub));
    // Chỉ liệt kê thiệp Card Studio. JSON giữ snapshot trong quà; MySQL đã lọc bằng SQL.
    return this.giftsRepo.allForUser ? items : items.filter(gift => gift.documentSnapshot?.cardStudio);
  }
  async mine(user) {
    const [items, settings] = await Promise.all([this.senderGifts(user), this.contentEditSettings()]);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(gift => this.ownerView(gift, settings.available_edit));
  }
  async studioPage(user, query) {
    const { available_edit } = await this.contentEditSettings();
    if (this.giftsRepo.studioPage && this.canvas?.profile.mode !== 'json') {
      const result = await this.giftsRepo.studioPage(user.sub, query);
      return { ...result, items: await this.withPlans(result.items.map(gift => this.ownerView(gift, available_edit))) };
    }
    const gifts = await this.senderGifts(user);
    gifts.sort((a, b) => Number(Boolean(a.senderArchivedAt)) - Number(Boolean(b.senderArchivedAt)) ||
      b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    const result = pageStudioItems(gifts, query, gift => {
      const title = [gift.title || gift.templateTitle, gift.recipientName].join(' ');
      return [title, ...(gift.recipients || []).map(row => title + ' ' + row.name)];
    });
    const stats = query.terms.length ? null : {
      gifts: gifts.length,
      replies: gifts.reduce((sum, gift) => sum + (Number(gift.replyCount) || 0), 0),
      templates: new Set(gifts.map(usedTemplate).filter(Boolean)).size,
    };
    return { ...result, items: await this.withPlans(result.items.map(gift => this.ownerView(gift, available_edit))), stats };
  }
  // Gói thiệp của từng bản thiết kế: số lượt đã dùng / sức chứa để Studio hiện và mời mua thêm.
  async withPlans(items) {
    const ids = [...new Set(items.map(item => item.cardPlan?.designId).filter(Boolean))];
    if (!ids.length || !this.cardPlans) return items;
    const plans = new Map((await this.cardPlans.store.plansForDesigns(ids).catch(() => [])).map(plan => [plan.designId, plan]));
    const state = await this.cardPlans.state().catch(() => null);
    const active = Boolean(state?.active && !state.purchasePaused);
    return items.map(item => {
      if (!item.cardPlan) return item;
      const plan = plans.get(item.cardPlan.designId);
      return { ...item, cardPlan: { ...item.cardPlan, active, paid: Boolean(plan?.capacity), capacity: plan?.capacity ?? 0, used: plan?.used ?? 0 } };
    });
  }
  async photo(slug, invite, token, grant) {
    const gift = await this.validatePublicSlug(slug, invite);
    requireGiftPermission(gift, invite);
    receiptFor(gift, token);
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    if (!gift.imageFile) throw localizedError(404, 'errors.gift.emptyPhoto');
    return this.media.find(gift.imageFile);
  }
  async replies(slug, invite, token, grant) {
    const gift = await this.validatePublicSlug(slug, invite);
    requireGiftPermission(gift, invite, 'canRead');
    const receipt = replyRecipient(gift, token);
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    return (await this.giftReplies(gift)).filter(reply => !receipt || reply.recipientId === receipt.id).map(reply => replyView(reply));
  }
  async giftReplies(gift) {
    if (gift.documentSnapshot && this.canvas?.profile.mode === 'json') return this.canvas.repository.repliesForGift(gift.id);
    return this.repliesRepo.allForGift
      ? this.repliesRepo.allForGift(gift.id)
      : this.repliesRepo.all().filter(item => item.giftId === gift.id);
  }
  async markRepliesRead(gift, ids) {
    if (gift.documentSnapshot && this.canvas?.profile.mode === 'json')
      return this.canvas.repository.markRepliesRead(gift.id, ids);
    if (this.repliesRepo.markRead) return this.repliesRepo.markRead(gift.id, ids);
    const rows = this.repliesRepo.all();
    let unread = 0, changed = false;
    for (const reply of rows) {
      if (reply.giftId !== gift.id || reply.readStatus !== 'unread') continue;
      if (ids.has(reply.id)) { reply.readStatus = 'read'; changed = true; }
      else unread++;
    }
    if (changed) this.repliesRepo.write(rows);
    return unread;
  }
  async create(user, input) {
    const settings = checkedSettings(input.personalization);
    if (settings && settings.mode !== 'manual' && !input.idempotencyKey) throw namingError('recipient.error.intent');
    const creationId = input.idempotencyKey ? replyId(user.sub, input.idempotencyKey) : null;
    const creationHash = creationId ? hash({ ...input, personalization: settings }) : null;
    const previousCreation = async () => {
      const gift = creationId && (this.giftsRepo.get ? await this.giftsRepo.get(creationId) : this.giftsRepo.all().find(g => g.id === creationId));
      if (!gift) return null;
      if (gift.userId !== user.sub || gift.creationHash !== creationHash) throw namingError('recipient.error.retry', 409);
      return gift;
    };
    const previous = await previousCreation();
    if (previous) return previous;
    const templateId = sanitizeText(input.templateId, 100);
    const template = await this.catalog.getTemplate(templateId);
    if (template.versionId) throw localizedError(409, 'errors.gift.versionRequired');
    // Mua mẫu đã gỡ: không còn cách nhận quyền dùng mẫu trả phí.
    if (template.price > 0) throw localizedError(402, 'errors.gift.licenseRequired');
    const recipients = createRecipients(settings, user.sub);
    const recipientName = settings && settings.mode !== 'manual' ? '' : sanitizeText(input.recipientName, 60);
    const senderName = sanitizeText(input.senderName, 60);
    const message = sanitizeText(input.message, 1000);
    const access = createGiftAccess(input.access);
    const photo = await decodePhoto(input.photoDataUrl);
    const slug = randomId(24);
    const imageFile = photo ? this.media.store(photo) : null;
    const gift = {
      id: creationId || randomUUID(), slug, userId: user.sub, ...(creationHash ? { creationHash } : {}),
      templateId, templateTitle: template.title, theme: template.theme,
      recipientName, senderName, message, imageFile, replyCount: 0, ...recipients,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + this.config.giftTtlDays * 86400_000).toISOString(), ...access,
    };
    try {
      // JSON insertion is synchronous after this recheck; MySQL's primary key
      // resolves concurrent creates. The same full payload commits the roster.
      const replay = await previousCreation();
      if (replay) { if (imageFile) this.media.remove?.(imageFile); return replay; }
      if (creationId && !this.giftsRepo.client) {
        const existing = this.giftsRepo.all().find(g => g.id === creationId);
        if (existing) {
          if (existing.creationHash !== creationHash) throw namingError('recipient.error.retry', 409);
          if (imageFile) this.media.remove?.(imageFile);
          return existing;
        }
      }
      return await this.giftsRepo.insert(gift);
    }
    catch (error) {
      if (creationId) {
        // An interrupted DB ACK may already have committed the photo reference.
        const replay = await previousCreation();
        if (replay) { if (imageFile && imageFile !== replay.imageFile) this.media.remove?.(imageFile); return replay; }
      }
      if (imageFile) {
        try { this.media.remove?.(imageFile); } catch { /* Preserve the original database error. */ }
      }
      throw error;
    }
  }
  async unlock(slug, invite, token, password) {
    const gift = await this.validatePublicSlug(slug, invite);
    requireGiftPermission(gift, invite);
    receiptFor(gift, token, gift.recipientMode === 'list' || Boolean(token));
    if (!Object.hasOwn(gift, 'passwordHash')) throw localizedError(404, 'errors.notFound');
    if (!await matchesGiftPassword(password, gift.passwordHash)) throw localizedError(403, 'gift.password.wrong');
    return issueGiftGrant(gift, this.config.jwtSecret);
  }
  async sharePreview(slug) {
    const gift = await this.validatePublicSlug(slug);
    requireActiveGift(gift);
    // Link previews are fetched without a recipient session. A gated gift gets
    // the default envelope, including when the request comes from its owner.
    return this.openToLink(gift) ? gift : null;
  }
  // Thiệp mở được chỉ bằng link thường (không mật khẩu, không mã mời, không danh sách người nhận):
  // dùng chung cho ảnh xem trước link và nút người nhận chia sẻ thiệp lên story.
  openToLink(gift) {
    return (gift.access?.open ?? 'link') === 'link' && !Object.hasOwn(gift, 'passwordHash')
      && gift.deliveryMode !== 'roster' && !['self', 'list'].includes(gift.recipientMode)
      && !(gift.documentSnapshot && this.canvas && !this.canvas.flags.read);
  }
  async publicGift(slug, invite, token, grant) {
    const gift = await this.validatePublicSlug(slug, invite, { includeInboxCounts: false });
    return this.renderPublicGift(gift, invite, token, grant);
  }
  async revalidateReader(slug, invite, token, grant, tag, locale) {
    const scope = digest([this.config.baseUrl, slug, invite, token, grant, locale]);
    const hint = this.readerValidators.current(scope, tag);
    const options = { includeInboxCounts: false, withReaderRevision: true };
    let gift;
    if (hint && !(hint.canvas && this.canvas && !this.canvas.flags.read)) {
      if (this.giftsRepo.readerState && !hint.clockEvidence) {
        const state = await this.giftsRepo.readerState(slug, hint.recipientId);
        // Matching revision covers all persisted permission, password and roster inputs.
        // Scope binds the exact credentials validated on the 200. Moderation is a separate table.
        if (state && state.revision === hint.revision && state.ownCount === hint.checkedCount &&
            !await this.moderationBlocked?.(state.id) && Date.now() < hint.until) return { etag: hint.etag };
      } else {
        gift = await this.validatePublicSlug(slug, invite, options);
        if ((gift[readerRevision] ?? digest(gift)) === hint.revision) {
          const count = hint.checkCount ? await this.visibleReplyCount(gift, hint.recipientId) : undefined;
          const clocksMatch = !hint.clockEvidence ||
            digest((await this.eventReader(gift)).eventClockIds ?? null) === hint.clockEvidence;
          if (count === hint.checkedCount && clocksMatch && Date.now() < hint.until) return { etag: hint.etag };
        }
      }
    }
    gift ??= await this.validatePublicSlug(slug, invite, options);
    const evidence = {};
    const view = await this.renderPublicGift(gift, invite, token, grant, evidence);
    if (view.nameRequired) return { gift: view };
    const etag = '"' + digest([scope, view]) + '"';
    const recipientId = view.replyPermissions.canRead && gift.deliveryMode !== 'single' ? view.receiptId : undefined;
    const checkCount = view.replyPermissions.canRead &&
      (Boolean(recipientId) || gift.replyCount === undefined);
    let until = Date.parse(gift.expiresAt);
    if (Object.hasOwn(gift, 'passwordHash')) until = Math.min(until, Number(grant.split('.')[0]));
    if (view.rsvp?.canRespond) until = Math.min(until, Date.parse(view.rsvpEventAt));
    this.readerValidators.remember(scope, { etag, until, revision: gift[readerRevision] ?? digest(gift),
      canvas: Boolean(gift.documentSnapshot), recipientId, checkedCount: checkCount ? view.replyCount : undefined,
      checkCount, clockEvidence: evidence.clockEvidence });
    return matchesEntityTag(tag, etag) ? { etag } : { gift: view, etag };
  }
  async visibleReplyCount(gift, recipientId) {
    if (recipientId && this.repliesRepo.countForRecipient) return this.repliesRepo.countForRecipient(gift.id, recipientId);
    if (!recipientId && gift.replyCount !== undefined) return gift.replyCount;
    const rows = await this.giftReplies(gift);
    return recipientId ? rows.filter(reply => reply.recipientId === recipientId).length : rows.length;
  }
  async renderPublicGift(gift, invite, token, grant, evidence) {
    const { slug } = gift;
    const { canSend, canRead, replyAudience, repliesDisabled } = requireGiftPermission(gift, invite);
    if (gift.documentSnapshot && this.canvas && !this.canvas.flags.read) throw localizedError(503, 'errors.gift.canvasReadDisabled');
    if (gift.deliveryMode === 'roster' && !token) {
      return { slug, deliveryMode: 'roster', nameRequired: true,
        passwordRequired: Boolean(gift.rosterPasswordHash || gift.recipients?.some(row => row.privatePasswordHash)) };
    }
    const receipt = receiptFor(gift, token, gift.recipientMode === 'list' || Boolean(token));
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    if (gift.recipientMode === 'self' && !receipt) return { slug: gift.slug, recipientMode: 'self', nameRequired: true };
    const resolved = { ...await this.eventReader(gift) };
    // Historical invitations may recover clock IDs from an external design version.
    if (evidence && unresolvedCorrectedSchedule(gift)) evidence.clockEvidence = digest(resolved.eventClockIds ?? null);
    if (receipt && gift.deliveryMode !== 'single') {
      resolved.recipientName = receipt.name;
      if (resolved.documentSnapshot) {
        const doc = resolved.documentSnapshot;
        resolved.documentSnapshot = { ...doc,
          bindings: { ...doc.bindings, recipientName: { ...doc.bindings.recipientName, value: receipt.name } },
          personalization: { version: 1, mode: gift.recipientMode, resolved: true },
        };
      }
    }
    const view = publicGiftView(resolved);
    if (gift.recipientTextVersion === 1) view.message = recipientText(view.message, resolved.recipientName, true);
    if (!canRead) {
      delete view.replyCount;
    } else {
      view.replyCount = await this.visibleReplyCount(gift, gift.deliveryMode === 'single' ? undefined : receipt?.id);
    }
    if (view.photoUrl && token) view.photoUrl += `?r=${encodeURIComponent(token)}`;
    if (view.photoUrl && gift.access?.open === 'invite') view.photoUrl += `${view.photoUrl.includes('?') ? '&' : '?'}invite=${encodeURIComponent(invite)}`;
    const rsvp = rsvpView(gift, receipt, canSend);
    return { ...view, ...(rsvp ? { rsvp, rsvpEventAt: rsvpSchedule(gift).eventAt } : {}),
      ...(gift.deliveryMode === 'single' && receipt ? { rsvpName: receipt.name } : {}),
      recipientCount: undefined, receiptId: receipt?.id, replyPermissions: { canSend, canRead, replyAudience, repliesDisabled },
      shareable: giftStatus(gift, Date.now()) === 'active' && this.openToLink(gift) };
  }
  async respondRsvp(slug, invite, token, body, grant) {
    const gift = await this.validatePublicSlug(slug, invite);
    if (gift.documentSnapshot && this.canvas && !this.canvas.flags.read) throw localizedError(503, 'errors.gift.canvasReadDisabled');
    return this.mutateGift(gift, current => {
      requireGiftGrant(current, grant, this.config.jwtSecret);
      let response = body;
      if (current.deliveryMode === 'single') {
        requireGiftPermission(current, invite, 'canSend');
        if (!validRecipientName(body?.name) || !/^[A-Za-z0-9_-]{43}$/.test(body?.token || '') || (token && token !== body.token))
          throw namingError('recipient.error.name');
        const { name, token: responseToken, ...details } = body;
        token = responseToken;
        response = details;
        let receipt = receiptFor(current, token, false);
        if (!receipt) {
          if ((current.recipients?.length || 0) >= RECIPIENT_LIMIT) throw namingError('recipient.error.capacity', 409);
          receipt = { id: randomUUID(), token, source: 'self', createdAt: new Date().toISOString(), confirmedAt: new Date().toISOString() };
          (current.recipients ||= []).push(receipt);
        }
        receipt.name = name.trim().normalize('NFC');
      }
      return updateRsvp(current, invite, token, response, recipientId => {
        if (!this.repliesLimit.consume(`rsvp:${slug}:${recipientId}`)) throw localizedError(429, 'errors.gift.replyLimit');
      });
    });
  }
  async reply(slug, body, ip, invite, token, grant) {
    const gift = await this.validatePublicSlug(slug, invite);
    requireGiftPermission(gift, invite, 'canSend');
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    const receipt = replyRecipient(gift, token);
    const key = `${slug}:${receipt?.id || ip}`;
    const acceptNew = () => {
      if (!this.repliesLimit.consume(key)) throw localizedError(429, 'errors.gift.replyLimit');
    };
    const id = scopedReplyId(gift, receipt, body.intentId);
    const message = sanitizeText(body.message, 1000);
    if (gift.deliveryMode === 'single' && !validRecipientName(body.name)) throw namingError('recipient.error.name');
    const reply = {
      id, giftId: gift.id, ...replyProof(id, message, body.editKey, body.intentId),
      ...(receipt ? { recipientId: receipt.id, cardName: receipt.name } : {}),
      name: sanitizeOptionalText(body.name, 50) || 'Người nhận',
      message, createdAt: new Date().toISOString(), readStatus: 'unread',
    };
    if (gift.documentSnapshot && this.canvas?.profile.mode === 'json') return this.canvas.repository.addReply(gift.id, reply, invite, acceptNew, token);
    if (this.giftsRepo.addReply) return this.giftsRepo.addReply(gift.id, reply, invite, acceptNew, token);
    // The legacy JSON reply list is authoritative if a process stops between the two writes.
    checkReplySubmissionScope(this.giftsRepo.all().find(item => item.id === gift.id), invite, token, reply.recipientId);
    const existing = this.repliesRepo.all().filter(item => item.giftId === gift.id);
    const replay = existing.find(item => item.id === reply.id);
    if (replay) checkReplyReplay(replay, reply);
    else {
      acceptNew();
      this.repliesRepo.insert(reply);
    }
    this.giftsRepo.update(gift.id, { replyCount: existing.length + Number(!replay) });
    return replay || reply;
  }
  async authorReply(slug, id, body, invite, token, grant) {
    const editing = id !== null;
    const fields = editing ? ['editKey', 'message', 'expectedRevision'] : ['editKey', 'intentId'];
    if (Object.keys(body).some(field => !fields.includes(field))) throw localizedError(422, 'errors.validation');
    const gift = await this.validatePublicSlug(slug, invite);
    if (gift.documentSnapshot && this.canvas && !this.canvas.flags.read) throw localizedError(503, 'errors.gift.canvasReadDisabled');
    requireGiftPermission(gift, invite, editing ? 'canSend' : 'canOpen');
    requireGiftGrant(gift, grant, this.config.jwtSecret);
    const target = editing ? id : authoredReplyId(gift, invite, token, body);
    const apply = (current, reply) => authorOperation(current, reply, invite, token, body, editing);
    if (gift.documentSnapshot && this.canvas?.profile.mode === 'json') return this.canvas.repository.authorReply(gift.id, target, apply);
    if (this.giftsRepo.authorReply) return this.giftsRepo.authorReply(gift.id, target, apply);
    // Legacy JSON uses one process. Read, check and write synchronously after the final await.
    const current = this.giftsRepo.all().find(item => item.id === gift.id);
    if (!current) throw localizedError(404, 'errors.gift.notFound');
    const reply = this.repliesRepo.all().find(item => item.giftId === gift.id && item.id === target);
    const { changed, response } = apply(current, reply);
    if (changed) this.repliesRepo.update(target, { message: response.reply.message, editRevision: response.author.revision });
    return response;
  }
}
