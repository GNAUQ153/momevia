import { randomUUID } from 'node:crypto';
import { publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { publicInvitation } from '../../../../web/js/shared/canvas/scene/invitation.js';
import { runtimeVersionFor } from '../../../../web/js/shared/canvas/schema.js';
import { designView, repairDraftTitle } from '../design-views.mjs';
import { hash } from '../document-hash.mjs';
import { requireLocalVideo } from '../local-video.service.mjs';

// Gifts decides when to create or apply an edit. These operations never read or write storage.
export const publishedEditDocument = Object.freeze({
  requestHash: giftId => hash({ editPublishedGift: giftId }),
  view: designView,
  draft(ownerId, snapshot, { title, paidCommunity, publishedEdit }) {
    const document = validateDocument(snapshot);
    const now = new Date().toISOString();
    return {
      id: randomUUID(), ownerId, title: repairDraftTitle(title), source: { kind: 'blank' },
      provenance: { adapter: 'blank', artworkIds: document.assets.map(ref => ref.assetId),
        ...(paidCommunity && { paidCommunity: true }), publishedEdit },
      policy: { kind: 'sender-basic', lockedElements: {} }, revision: 1, document, documentHash: hash(document),
      createdAt: now, updatedAt: now, archivedAt: null,
    };
  },
  samePersonalization: (document, original) => hash(document.personalization ?? null) === hash(original.personalization ?? null),
  sameInvitation: (document, original) => hash(publicInvitation(document) ?? null) === hash(publicInvitation(original) ?? null),
  requireLocalVideo,
  sameContent: (document, original) => hash(document) === hash(publicDocument(original)),
  version(design, document) {
    const runtimeVersion = runtimeVersionFor(document);
    return { id: randomUUID(), designId: design.id, revision: design.revision, schemaVersion: document.schemaVersion,
      runtimeVersion, documentHash: design.documentHash, document, createdAt: new Date().toISOString() };
  },
});
