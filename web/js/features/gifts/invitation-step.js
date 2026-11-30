import { message, setText, t } from '../../core/i18n.js';
import { displayLayerText } from '../../shared/recipient-naming.js';
import { textPager } from './scene-reading.js';

// The dialog belongs to the recipient shell. Opening it leaves the active
// scene, transition history and RSVP form instance in place.
export function mountInvitationStep(root, panel, { snapshot, version, venue, signal }) {
  const shell = root.closest('.recipient-shell');
  if (!shell || !snapshot) return;
  const media = matchMedia('(orientation: landscape) and (max-height: 500px), (max-width: 480px) and (max-height: 700px)');
  const mobile = matchMedia('(max-width: 900px)');
  const makeButton = key => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--outline';
    setText(button, message(key));
    return button;
  };
  const bar = document.createElement('div');
  bar.className = 'recipient-event-actions';
  const details = makeButton('originals.eventDetails');
  details.setAttribute('aria-haspopup', 'dialog');
  const dialog = document.createElement('dialog');
  dialog.className = 'recipient-event-step';
  const back = makeButton('gift.event.backToCard');
  const part = makeButton('gift.page.next');
  part.hidden = true;
  const navigation = document.createElement('div');
  navigation.className = 'recipient-event-navigation';
  navigation.append(back, part);
  const notice = document.createElement('p');
  notice.className = 'recipient-event-correction';
  notice.hidden = !version;
  if (version) setText(notice, message('gift.correction.notice'));
  dialog.append(navigation, notice);
  const address = textPager(venue, dialog, signal);
  const reading = document.createElement('section');
  reading.className = 'recipient-scene-reading';
  reading.hidden = true;
  const paragraph = document.createElement('p');
  reading.append(paragraph);
  const reader = textPager(paragraph, dialog, signal);
  root.append(reading);
  root.append(bar, dialog);
  const elements = new Map(snapshot.elements.map(model => [model.id, model]));
  const attendanceScenes = new Set(snapshot.scenes.filter(scene => scene.elementIds.some(id =>
    elements.get(id)?.props.replyMode === 'attendance')).map(scene => scene.id));
  let sceneId, movedSurface, marker;
  function restoreSurface() {
    if (marker) marker.replaceWith(movedSurface);
    movedSurface?.classList.remove('recipient-step-form', 'recipient-step-surface');
    movedSurface = marker = null;
    reading.hidden = true;
    part.hidden = true;
    dialog.removeAttribute('data-rsvp-part');
    panel.hidden = false;
    notice.hidden = !version;
    address.reset();
  }
  function close() {
    if (dialog.open) dialog.close();
    restoreSurface();
  }
  function show(surface, trigger = details) {
    if (dialog.open) return;
    if (surface) {
      marker = document.createComment('return to scene');
      surface.before(marker);
      movedSurface = surface;
      dialog.append(surface);
      surface.classList.add('recipient-step-surface');
      if (surface === reading) reading.hidden = false;
      if (surface.matches('.gift-garden-rsvp, [data-rsvp-host]')) surface.classList.add('recipient-step-form');
      panel.hidden = notice.hidden = true;
      if (surface.querySelector('.garden-rsvp-form')) {
        dialog.dataset.rsvpPart = 'guests';
        setText(part, message('gift.page.next'));
        part.hidden = false;
      }
    }
    dialog.setAttribute('aria-label', trigger.textContent);
    dialog.showModal();
    if (!surface) address.fit();
    if (surface === reading) reader.fit();
    back.focus({ preventScroll: true });
  }
  details.addEventListener('click', () => show(), { signal });
  back.addEventListener('click', close, { signal });
  part.addEventListener('click', () => {
    const guests = dialog.dataset.rsvpPart !== 'guests';
    dialog.dataset.rsvpPart = guests ? 'guests' : 'answer';
    setText(part, message(guests ? 'gift.page.next' : 'gift.page.previous'));
  }, { signal });
  dialog.addEventListener('close', () => { if (!dialog.open) restoreSurface(); }, { signal });

  function setScene(id) {
    close();
    sceneId = id;
    const shortcuts = [];
    const scene = snapshot.scenes.find(item => item.id === id);
    const content = shell.querySelector('.gift-runtime-stage > .gift-scene-content:not([aria-hidden=true])');
    const paragraphs = [];
    for (const node of content?.querySelectorAll('.gift-scene-body [data-runtime-element]') || []) {
      const model = elements.get(node.dataset.runtimeElement);
      if (!model || !scene?.elementIds.includes(model.id)) continue;
      const action = model.actions?.[0];
      if (model.type === 'text' && !model.accessibility?.decorative && model.visible !== false && model.opacity !== 0) {
        const copy = displayLayerText(model, snapshot, t);
        if (copy.trim()) paragraphs.push(copy);
      } else if (node.matches('.gift-runtime-scratch-progress')) {
        const button = makeButton('gift.event.openSecret');
        button.dataset.showScratch = '';
        button.setAttribute('aria-haspopup', 'dialog');
        button.onclick = () => show(node, button);
        shortcuts.push(button);
        node.dataset.eventEquivalent = '';
      } else if (model.type === 'button' && ['openEventMap', 'saveEventCalendar'].includes(action?.type)) {
        node.dataset.eventEquivalent = '';
      } else if (model.type === 'button' && attendanceScenes.has(action?.targetSceneId)) {
        // Forward the authored action, including its sound and transition.
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn--outline';
        button.textContent = node.getAttribute('aria-label') || node.textContent;
        button.onclick = () => node.click();
        shortcuts.push(button);
        node.dataset.eventEquivalent = '';
      }
    }
    if (paragraphs.length) {
      const button = makeButton('gift.event.readScene');
      button.dataset.readScene = '';
      button.setAttribute('aria-haspopup', 'dialog');
      button.onclick = () => { reader.setText(paragraphs.join('\n\n')); show(reading, button); };
      shortcuts.push(button);
    }
    const form = content?.querySelector('.gift-garden-rsvp') || shell.querySelector('[data-rsvp-host]:not([hidden])');
    if (form?.childElementCount) {
      form.dataset.eventEquivalent = '';
      const button = makeButton('rsvp.title');
      button.dataset.showRsvp = '';
      button.setAttribute('aria-haspopup', 'dialog');
      button.onclick = () => show(form, button);
      shortcuts.push(button);
    }
    bar.replaceChildren(details, ...shortcuts);
  }
  function syncMode() {
    close();
    shell.toggleAttribute('data-short-invitation', media.matches);
    shell.toggleAttribute('data-mobile-invitation', mobile.matches || media.matches);
    details.hidden = !media.matches;
    bar.hidden = !mobile.matches && !media.matches;
    if (media.matches) dialog.append(panel);
    else root.prepend(panel);
    if (sceneId) setScene(sceneId);
  }
  media.addEventListener('change', syncMode, { signal });
  mobile.addEventListener('change', syncMode, { signal });
  const refitAddress = () => {
    if (!dialog.open) return;
    if (movedSurface === reading) reader.fit();
    else if (!movedSurface) address.fit();
  };
  window.addEventListener('resize', refitAddress, { signal });
  window.visualViewport?.addEventListener('resize', refitAddress, { signal });
  document.fonts?.addEventListener('loadingdone', refitAddress, { signal });
  signal.addEventListener('abort', () => {
    close();
    shell.removeAttribute('data-short-invitation');
    shell.removeAttribute('data-mobile-invitation');
    dialog.remove();
  }, { once: true });
  syncMode();
  return { setScene };
}
