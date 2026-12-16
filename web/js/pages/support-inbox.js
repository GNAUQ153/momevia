import { escapeHtml as e } from '../core/api.js';
import { text } from '../core/i18n.js';
import { buttonMarkup, fieldMarkup, inputMarkup, textareaMarkup } from '../ui/controls.js';
import { storedTopicText } from '../features/support/topics.js';
import { contextMarkup, supportDate, threadMarkup } from '../features/support/thread.js';

const submit = key => buttonMarkup({ type: 'submit', class: 'btn btn--dark' }, text(key));
const action = (key, name) => buttonMarkup({ class: 'support-link', 'data-inbox-action': name }, text(key));
const topic = item => storedTopicText(item.topic) ?? e(item.topic);
const status = item => text('admin.support.state.' + item.status);
const path = id => '/support/inbox/' + encodeURIComponent(id);

function lookup() {
  return `<form class="support-form" data-inbox-form="lookup">
    ${fieldMarkup(text('support.reference'), inputMarkup({ name: 'code', required: true, maxlength: 80 }))}
    ${fieldMarkup(text('support.email'), inputMarkup({ name: 'email', type: 'email', required: true, maxlength: 254 }))}
    ${submit('support.requestPin')}
  </form>`;
}

function list(items, page, more) {
  return items.length ? `${items.map(item => `<button type="button" class="support-row" data-ticket="${e(item.id)}">
    <strong>${topic(item)}</strong><span>${status(item)}</span>
    <small>${e(item.code)}</small><small>${supportDate(item.updatedAt)}</small>
  </button>`).join('')}
  <div class="support-tools">${page > 1 ? action('admin.workflow.previous', 'previous') : ''}
    ${more ? action('admin.workflow.next', 'next') : ''}</div>` : `<p>${text('support.empty')}</p>`;
}

function thread(ticket) {
  return `${action('support.back', 'back')}
    <h2>${topic(ticket)}</h2><p>${e(ticket.code)} · ${status(ticket)}</p>
    ${contextMarkup(ticket)}
    ${threadMarkup([{ author: 'customer', body: ticket.message, createdAt: ticket.createdAt }, ...ticket.messages])}
    ${ticket.status === 'resolved' ? `<p>${text('support.closed')}</p>` : `<form class="support-form" data-inbox-form="reply">
      ${fieldMarkup(text('support.followup'), textareaMarkup({ name: 'body', rows: 4, maxlength: 2000, required: true }))}
      <small>${text('support.privacy')}</small>${submit('support.reply')}
    </form>`}`;
}

export function mountSupportInbox(root, { api, user, login }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let page = 1, busy = false, challenge, token, current;
  root.innerHTML = `<header class="support-tools"><h1 tabindex="-1">${text('support.inbox')}</h1>
    <button type="button" class="btn btn--outline" data-action="support">${text('support.new')}</button></header>
    <div data-panel></div><p role="alert"></p>`;
  const panel = root.querySelector('[data-panel]');
  const error = root.querySelector('[role="alert"]');
  const post = (url, data) => api.post('/support/guest/' + url, data, { signal });

  async function home() {
    current = token = challenge = undefined;
    panel.innerHTML = `<div data-items></div><details ${user ? '' : 'open'}><summary>${text('support.guest')}</summary>
      ${lookup()}</details>`;
    const items = panel.querySelector('[data-items]');
    if (user) {
      items.innerHTML = `<p role="status">${text('system.loading')}</p>`;
      const data = await api.get('/support/inbox?page=' + page, { signal });
      items.innerHTML = list(data.items, page, data.more);
    } else {
      items.innerHTML = `<p>${text('support.signInHint')} ${action('shell.pages.login', 'login')}</p>`;
    }
  }

  async function read(id) {
    const { ticket } = await api.post(path(id) + '/read', { token }, { signal });
    current = ticket;
    panel.innerHTML = thread(ticket);
    root.querySelector('h1').focus();
  }

  async function run(task) {
    if (busy || signal.aborted) return;
    busy = true;
    error.replaceChildren();
    panel.setAttribute('aria-busy', 'true');
    try { await task(); }
    catch (failure) {
      if (signal.aborted) return;
      panel.querySelector('[role="status"]')?.remove();
      error.innerHTML = e(failure.message) + ' ' + action('support.back', 'back');
      error.scrollIntoView({ block: 'nearest' });
    } finally {
      panel.removeAttribute('aria-busy');
      busy = false;
    }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { ticket, inboxAction } = button.dataset;
    if (ticket) void run(() => read(ticket));
    if (inboxAction === 'login') login();
    if (['back', 'previous', 'next'].includes(inboxAction)) void run(() => {
      page += inboxAction === 'next' ? 1 : inboxAction === 'previous' ? -1 : 0;
      return home();
    });
  }, { signal });
  panel.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    const fields = Object.fromEntries(new FormData(form));
    void run(async () => {
      switch (form.dataset.inboxForm) {
        case 'lookup': {
          ({ challenge } = await post('challenge', fields));
          panel.innerHTML = `${action('support.back', 'back')}<p>${text('support.pinHint')}</p>
            <form class="support-form" data-inbox-form="verify">
            ${fieldMarkup(text('support.pin'), inputMarkup({ name: 'pin', required: true, inputmode: 'numeric',
              autocomplete: 'one-time-code', maxlength: 8, pattern: '[0-9]{8}' }))}${submit('support.open')}</form>`;
          panel.querySelector('input').focus();
          break;
        }
        case 'verify': {
          const grant = await post('verify', { challenge, pin: fields.pin });
          token = grant.token;
          await read(grant.id);
          break;
        }
        case 'reply': {
          await api.post(path(current.id) + '/reply', { body: fields.body, expectedRevision: current.revision, token }, { signal });
          form.remove();
          await read(current.id);
          panel.lastElementChild.scrollIntoView({ block: 'nearest' });
          break;
        }
      }
    });
  }, { signal });
  return { ready: run(home), dispose() { lifetime.abort(); token = challenge = current = undefined; } };
}
