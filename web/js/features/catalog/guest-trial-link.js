import { setText } from '../../core/i18n.js';
import { validTrialText } from '../../shared/guest-trial.js';
import { trialPath } from './guest-trial-store.js';

async function guestTrialAvailable(api, templateId, signal) {
  try {
    const result = await api.get(`/designs/template-trial?templateId=${encodeURIComponent(templateId)}`, { signal });
    return result?.templateId === templateId;
  } catch (error) {
    if (signal?.aborted || ![404, 405].includes(error.status) || error.code === 'TRIAL_SOURCE_UNAVAILABLE') return false;
    // A compatible older server only exposes the read-only preview POST.
    const result = await api.post('/designs/template-trial', { templateId }, { signal });
    const { source, document, trialPreview } = result ?? {};
    return source?.kind === 'template' && source.templateId === templateId &&
      typeof source.templateVersionId === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(source.templateVersionId) &&
      ['en', 'vi'].includes(trialPreview?.locale) && typeof trialPreview.documentHash === 'string' &&
      /^sha256:[\da-f]{64}$/.test(trialPreview.documentHash) &&
      validTrialText(Object.fromEntries(Object.entries(document?.bindings ?? {}).map(([key, binding]) =>
        [key, binding?.type === 'text' ? binding.value : undefined])));
  }
}

export async function mountGuestTrialLink(slot, { api, templateId, label, signal }) {
  if (!slot) return;
  try {
    if (!await guestTrialAvailable(api, templateId, signal) || signal?.aborted || !slot.isConnected) return;
    const link = slot.ownerDocument.createElement('a');
    link.className = 'btn btn--outline';
    link.href = trialPath(templateId);
    link.dataset.link = '';
    setText(link, label);
    slot.append(link);
  } catch {
    // Catalog and preview stay usable when the trial is unavailable.
  }
}
