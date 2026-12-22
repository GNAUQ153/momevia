import { selectMarkup } from '../../ui/select.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';
import { text, t } from '../../core/i18n.js';
import { escapeHtml as e } from '../../core/api.js';
import { eventTimeFromLocal, localEventTime } from '../../shared/canvas/interactions.js';
import { INVITATION_VENUE_LIMIT } from '../../shared/canvas/scene/invitation.js';

export function openEventCorrection({ gift, api, openModal, modal, render }) {
  const { invitation, eventVersion } = gift;
  if (!invitation || gift.status !== 'active' || Date.parse(invitation.eventAt) <= Date.now())
    throw new Error(t('gift.correction.closed'));
  const zones = [...new Set([invitation.timeZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])];
  const choices = gift.clockChoices || [];
  const clockField = choices.length ? `<fieldset data-clock-links hidden><legend>${text('gift.correction.clocks')}</legend>
    <p>${text('gift.correction.clockHint')}</p>
    ${choices.map(layer => `<label class="field"><span><input type="checkbox" data-clock-id="${e(layer.id)}"> ${text('gift.correction.clockLayer', { sceneNumber: layer.sceneNumber, scene: layer.scene, layerNumber: layer.layerNumber, layer: layer.label })}</span></label>`).join('')}
    <label class="field"><span><input type="checkbox" data-no-clocks> ${text('gift.correction.noClocks')}</span></label></fieldset>` : '';
  openModal(`<h2>${text('gift.correction.edit')}</h2><form data-event-correction>
    ${fieldMarkup(text('invitation.date'), inputMarkup({ required: true, type: 'datetime-local', name: 'date', value: localEventTime(invitation.eventAt, invitation.timeZone) }))}
    <label class="field"><span>${text('invitation.zone')}</span>${selectMarkup({ name: 'zone' }, zones.map(zone => `<option>${e(zone)}</option>`).join(''))}</label>
    ${fieldMarkup(text('invitation.venue'), inputMarkup({ required: true, name: 'venue', maxlength: INVITATION_VENUE_LIMIT, value: invitation.venue }))}
    ${clockField}${gift.canConfirmClockLinks ? `<label class="field" data-verified-clocks><span><input type="checkbox" name="confirmClockLinks"> ${text('gift.correction.confirmClocks')}</span></label>` : ''}
    <p role="status"></p>${buttonMarkup({ type: 'submit', class: 'btn btn--dark' }, text('gift.correction.save'))}</form>`);
  const form = modal.querySelector('[data-event-correction]');
  const button = form.querySelector('[type=submit]');
  const status = form.querySelector('[role=status]');
  const initialLocalTime = form.elements.date.value;
  const field = form.querySelector('[data-clock-links]');
  const none = field?.querySelector('[data-no-clocks]');
  const confirm = form.elements.confirmClockLinks;
  const selectedClocks = () => [...(field?.querySelectorAll('[data-clock-id]:checked') || [])].map(item => item.dataset.clockId);
  let attempt, pending = false, closed = false, previousZone = invitation.timeZone;
  function updateButton() {
    const rescheduled = form.elements.date.value !== initialLocalTime || form.elements.zone.value !== invitation.timeZone;
    const locationChanged = form.elements.venue.value.trim() !== invitation.venue;
    const resolvePrevious = Boolean(field && gift.canResolvePrevious && !locationChanged);
    if (field) field.hidden = !rescheduled && !resolvePrevious;
    if (confirm) confirm.closest('label').hidden = rescheduled || locationChanged;
    const confirmPrevious = confirm && !rescheduled && !locationChanged && confirm.checked;
    const missingChoice = field && !field.hidden && !none.checked && !selectedClocks().length;
    button.disabled = pending || closed || missingChoice || (!rescheduled && !locationChanged && !resolvePrevious && !confirmPrevious);
  }
  field?.addEventListener('input', evt => {
    if (evt.target === none && none.checked) {
      field.querySelectorAll('[data-clock-id]').forEach(item => { item.checked = false; });
    } else if (evt.target.hasAttribute('data-clock-id') && evt.target.checked) none.checked = false;
  });
  form.elements.zone.addEventListener('change', () => {
    const nextZone = form.elements.zone.value;
    try {
      const instant = eventTimeFromLocal(form.elements.date.value, previousZone);
      form.elements.date.value = localEventTime(instant, nextZone);
    } catch { /* An incomplete wall time can be finished in the selected zone. */ }
    previousZone = nextZone;
    updateButton();
  });
  form.addEventListener('input', updateButton);
  updateButton();
  form.addEventListener('submit', async evt => {
    evt.preventDefault();
    evt.stopPropagation();
    if (button.disabled) return;
    let instant;
    try { instant = eventTimeFromLocal(form.elements.date.value, form.elements.zone.value); }
    catch { status.textContent = t('gift.correction.invalid'); return; }
    const event = { eventAt: instant, timeZone: form.elements.zone.value, venue: form.elements.venue.value.trim() };
    if (field && !field.hidden) event.selectedClockIds = selectedClocks();
    if (confirm?.checked && !confirm.closest('label').hidden) event.confirmClockLinks = true;
    const key = JSON.stringify(event);
    if (key !== attempt?.key) attempt = { key, mutationId: crypto.randomUUID() };
    pending = true;
    updateButton();
    try {
      await api.post(`/gifts/gifts/mine/${encodeURIComponent(gift.slug)}/event`, { ...event, expectedVersion: eventVersion, mutationId: attempt.mutationId });
      if (form.isConnected) await render();
    } catch (error) {
      status.textContent = error.message;
      closed = [404, 409, 410].includes(error.status);
    } finally {
      pending = false;
      if (form.isConnected) updateButton();
    }
  });
}
