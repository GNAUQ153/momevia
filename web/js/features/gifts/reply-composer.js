import { message, onLocaleChange, setAttr, setText } from '../../core/i18n.js';
import { mountReplyPages } from './reply-pages.js';

export function mountReplyComposer(form, launcherHost, { signal, draft = {}, privacy }) {
  if (!form || form.hidden) return;
  const area = form.elements.namedItem('message');
  const name = form.elements.namedItem('name');
  if (!area || !name) return;
  const submit = form.querySelector('[type=submit]');
  const media = matchMedia('(max-width: 900px), (max-height: 500px)');
  const button = key => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn btn--outline';
    setText(el, message(key));
    return el;
  };
  const launch = button('gift.reply.compose');
  launch.classList.add('reply-step-launch');
  launch.setAttribute('aria-haspopup', 'dialog');
  launcherHost.append(launch);
  if (draft.value !== undefined) {
    name.value = draft.name;
    area.value = draft.value;
    area.setSelectionRange(draft.start, draft.end, draft.direction);
  }
  let session, finish;
  function syncMode() {
    if (!media.matches) finish?.();
    launch.hidden = !media.matches || form.hidden;
    form.classList.toggle('reply-step-source', media.matches && !session);
  }
  function open() {
    if (session || form.hidden) return;
    session = new AbortController();
    const active = session.signal;
    const legacyPosition = form.id === 'reply-form' ? { left: scrollX, top: scrollY } : null;
    const dialog = document.createElement('dialog');
    dialog.className = 'reply-compose';
    setAttr(dialog, 'aria-label', message('gift.reply.compose'));
    const header = document.createElement('header');
    const back = button('gift.event.backToCard');
    const description = document.createElement('p');
    if (privacy) {
      description.id = 'reply-compose-privacy';
      dialog.setAttribute('aria-describedby', description.id);
      const showPrivacy = () => { description.textContent = privacy.textContent; };
      showPrivacy();
      active.addEventListener('abort', onLocaleChange(showPrivacy), { once: true });
    }
    header.append(back, description);
    const nav = document.createElement('div');
    nav.className = 'reply-page-navigation';
    const marker = document.createComment('reply form');
    form.before(marker);
    const selection = [area.selectionStart, area.selectionEnd, area.selectionDirection];
    dialog.append(header, form);
    document.body.append(dialog);
    form.classList.remove('reply-step-source');
    form.classList.add('reply-compose-form');
    name.closest('label').classList.add('reply-author');
    area.closest('label').classList.add('reply-message');
    submit.before(nav);
    const viewport = window.visualViewport;
    const size = () => {
      if (!viewport || viewport.scale !== 1) return;
      dialog.style.setProperty('--reply-height', viewport.height + 'px');
      dialog.style.setProperty('--reply-top', viewport.offsetTop + 'px');
      dialog.toggleAttribute('data-short-keyboard', viewport.height < 240 && viewport.width > viewport.height);
      document.body.style.setProperty('--active-reply-height', viewport.height + 'px');
    };
    size();
    viewport?.addEventListener('resize', size, { signal: active });
    viewport?.addEventListener('scroll', size, { signal: active });
    dialog.showModal();
    document.body.classList.add('is-editing-reply');
    const layout = mountReplyPages(area, nav, active);
    area.focus({ preventScroll: true });
    area.setSelectionRange(...selection);
    layout();
    const feedback = form.querySelector('[role=status]');
    const observer = new MutationObserver(() => {
      if (form.hidden) finish?.();
      else layout();
    });
    observer.observe(form, { attributes: true, attributeFilter: ['hidden'] });
    if (feedback) observer.observe(feedback, { childList: true, subtree: true });
    finish = () => {
      const positions = [area.selectionStart, area.selectionEnd, area.selectionDirection];
      observer.disconnect();
      session.abort();
      session = finish = null;
      dialog.close();
      document.body.classList.remove('is-editing-reply');
      document.body.style.removeProperty('--active-reply-height');
      marker.replaceWith(form);
      nav.remove();
      form.classList.remove('reply-compose-form');
      name.closest('label').classList.remove('reply-author');
      area.closest('label').classList.remove('reply-message');
      dialog.remove();
      area.setSelectionRange(...positions);
      syncMode();
      if (!signal.aborted && !launch.hidden) launch.focus({ preventScroll: true });
      if (legacyPosition && !signal.aborted) window.scrollTo({ ...legacyPosition, behavior: 'instant' });
    };
    back.addEventListener('click', finish, { signal: active });
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(); }, { signal: active });
  }
  launch.addEventListener('click', open, { signal });
  const visibility = new MutationObserver(syncMode);
  visibility.observe(form, { attributes: true, attributeFilter: ['hidden'] });
  media.addEventListener('change', syncMode, { signal });
  signal.addEventListener('abort', () => {
    visibility.disconnect();
    finish?.();
    Object.assign(draft, { value: area.value, name: name.value, start: area.selectionStart, end: area.selectionEnd, direction: area.selectionDirection });
    form.classList.remove('reply-step-source');
    launch.remove();
  }, { once: true });
  syncMode();
}
