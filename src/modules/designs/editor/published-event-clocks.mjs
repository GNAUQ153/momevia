import { hash } from '../document-hash.mjs';
import { eventClockIds } from '../../gifts/event-corrections.mjs';
import { publicDocument } from '../../../../web/js/shared/canvas/index.js';

// Version.document is the public projection. Version.documentHash fingerprints
// the original editor document, including clockSource and the original roster.
export function verifiedClockIds(gift, version, design, includeDraft) {
  if (!version?.document || !design || gift.designVersionId !== version.id ||
    design.ownerId !== gift.userId || version.designId !== design.id) return null;
  const expectedSnapshot = hash(gift.documentSnapshot);
  const versionHash = hash(version.document);
  if (versionHash === version.documentHash) {
    // Some stored versions can still prove the entire original authoring document.
    if (versionHash === expectedSnapshot) return eventClockIds({ document: version.document });
    const publicCopy = publicDocument(version.document);
    if (hash(publicCopy) === expectedSnapshot) return eventClockIds({ document: version.document });
    if (publicCopy.personalization && publicCopy.personalization.mode !== 'manual') publicCopy.bindings.recipientName.value = '';
    if (hash(publicCopy) === expectedSnapshot) return eventClockIds({ document: version.document });
    return null;
  }
  if (!includeDraft || !design.document || versionHash !== expectedSnapshot ||
    version.revision !== design.revision || version.documentHash !== design.documentHash ||
    hash(design.document) !== version.documentHash) return null;
  return eventClockIds(design);
}
