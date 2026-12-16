import { selectMarkup } from '../ui/select.js';
import { buttonMarkup, fieldMarkup, inputMarkup, textareaMarkup } from '../ui/controls.js';
import { escapeHtml as e } from '../core/api.js';
import { text } from '../core/i18n.js';
import { storedTopicText } from '../features/support/topics.js';
import { contextMarkup, threadMarkup } from '../features/support/thread.js';
import { mountMailSettings } from '../features/support/mail-settings.js';
import { contactPhone } from '../shared/support-context.js';

const titles = {
  support: 'admin.workflow.support',
  privacy: 'admin.workflow.privacy',
  reports: 'admin.workflow.reports',
};
const statuses = {
  new: 'admin.support.state.new',
  in_progress: 'admin.support.state.in_progress',
  resolved: 'admin.support.state.resolved',
};
const reasons = {
  requested_by_user: 'admin.workflow.reason.requested_by_user',
  policy_violation: 'admin.workflow.reason.policy_violation',
  security_review: 'admin.workflow.reason.security_review',
  operational_correction: 'admin.workflow.reason.operational_correction',
  resolved: 'admin.workflow.reason.resolved',
  reopened: 'admin.workflow.reason.reopened',
  scheduled: 'admin.workflow.reason.scheduled',
  other: 'admin.workflow.reason.other',
};
const eventLabels = {
  claimed: 'admin.workflow.event.claimed',
  assigned: 'admin.workflow.event.assigned',
  result_recorded: 'admin.workflow.event.result_recorded',
  replied: 'admin.workflow.event.replied',
  resolved: 'admin.workflow.event.resolved',
  reopened: 'admin.workflow.event.reopened',
  moderation_blocked: 'admin.workflow.moderation.blockedEvent',
  moderation_restored: 'admin.workflow.moderation.restoredEvent',
};
const giftStatuses = {
  active: 'studio.gifts.active',
  expired: 'studio.gifts.expired',
  revoked: 'studio.gifts.revoked',
};
const date = value => value ? text('common.values.date', { date: {
  format: 'date', value, options: { dateStyle: 'short', timeStyle: 'short' },
} }) : '';
const state = value => statuses[value] ? text(statuses[value]) : e(value);
const reasonOptions = Object.entries(reasons).map(([value, key]) => ({ value, key }));
const ticketPath = id => '/support/admin/work-items/' + encodeURIComponent(id);
const button = (key, attributes, type = 'button') => `<button type="${type}" class="btn btn--outline" ${attributes}>${text(key)}</button>`;
const actionButton = (key, value) => buttonMarkup({ class: 'btn btn--outline', type: 'submit', name: 'action', value }, text(key));
const assigneeName = (users, id) => users.find(item => item.id === id)?.name || id;
const field = (key, value) => `<div><dt>${text(key)}</dt><dd>${value}</dd></div>`;
const auditLink = (targetType, targetId) => `<a href="/admin/audit?targetType=${targetType}&amp;targetId=${encodeURIComponent(targetId)}" data-link>${text('admin.accounts.relatedAudit')}</a>`;

function listView(items, pagination, users) {
  if (!items.length) return `<p role="status">${text('admin.support.empty')}</p>`;
  return `<div class="support-admin__list admin-record-list">${items.map(ticket => `<article class="support-admin__item admin-record admin-record--support">
    <div class="admin-record__primary"><strong>${storedTopicText(ticket.topic) ?? e(ticket.topic)}</strong>
      <small>${e(ticket.code)} · ${e(ticket.name)}</small>
      ${ticket.lastAuthor === 'customer' && ticket.status !== 'resolved' ? `<strong>${text('support.waiting')}</strong>` : ''}</div>
    <span class="admin-status" data-status="${e(ticket.status)}">${state(ticket.status)}</span>
    <div class="admin-record__primary">
      <time datetime="${e(ticket.updatedAt)}">${date(ticket.updatedAt)}</time>
      <small>${ticket.assignedTo ? text('admin.support.assignee', { assignee: assigneeName(users, ticket.assignedTo) })
        : text('admin.workflow.unassigned')}</small>
    </div>
    ${button('admin.workflow.open', `data-work-open="${e(ticket.id)}"`)}
  </article>`).join('')}</div>
  <div class="admin-module__toolbar">
    <p role="status">${text('admin.workflow.pages', { page: pagination.page, pages: pagination.totalPages, count: pagination.total })}</p>
    ${pagination.totalPages > 1 ? `${button('admin.workflow.previous', `data-work-page="${pagination.page - 1}" ${pagination.page <= 1 ? 'disabled' : ''}`)}
    ${button('admin.workflow.next', `data-work-page="${pagination.page + 1}" ${pagination.page >= pagination.totalPages ? 'disabled' : ''}`)}` : ''}
  </div>`;
}

function reasonSelect() {
  return `<label class="field"><span>${text('admin.workflow.reason')}</span>${selectMarkup({ name: 'reason', required: true }, `
    <option value="">${text('admin.workflow.selectReason')}</option>
    ${reasonOptions.map(({ value, key }) => `<option value="${value}">${text(key)}</option>`).join('')}
  `)}</label>`;
}

function responseForm(ticket) {
  if (!ticket.messages) return '';
  const { mailMode, userId } = ticket;
  if (mailMode === 'off' && !userId) return `<p>${text('support.manualContact')}</p>`;
  return `<form class="support-form support-response" data-work-action>
    ${fieldMarkup(text('support.publicReply'), textareaMarkup({ name: 'body', required: true, rows: 4, maxlength: 2000 }))}
    ${fieldMarkup(text('support.channel'), selectMarkup({ name: 'mode', required: true }, `
      ${userId ? `<option value="web">${text('support.onlyWeb')}</option>` : ''}
      ${mailMode !== 'off' ? `<option value="notice">${text('support.notify')}</option>` : ''}
      ${mailMode === 'full' ? `<option value="full">${text('support.include')}</option>` : ''}`))}
    <small>${mailMode === 'off' ? text('support.mailOff') : text('support.recipient', { email: ticket.email })}</small>
    ${buttonMarkup({ type: 'submit', class: 'btn btn--dark', name: 'action', value: 'reply' }, text('support.reply'))}
  </form>`;
}

function ticketActions(ticket, user, users) {
  if (ticket.status === 'resolved') return `<form data-work-action class="admin-filter-bar">${reasonSelect()}${actionButton('admin.workflow.reopen', 'reopen')}</form>`;
  const otherAssignees = users.filter(item => item.id !== ticket.assignedTo);
  const assign = otherAssignees.length ? `<form data-work-action class="admin-filter-bar">
    <label class="field"><span>${text('admin.workflow.assignee')}</span>${selectMarkup({ name: 'assigneeId', required: true }, `
      ${otherAssignees.map(item => `<option value="${e(item.id)}">${e(item.name)}</option>`).join('')}
    `)}</label>${reasonSelect()}${actionButton('admin.workflow.assign', 'assign')}</form>` : '';
  const claim = ticket.status === 'new'
    ? `<form data-work-action>${actionButton('admin.support.claim', 'claim')}</form>` : '';
  const owned = ticket.status === 'in_progress' && (user.id || user.sub) === ticket.assignedTo;
  const process = owned ? `${responseForm(ticket)}<form data-work-action>
    ${fieldMarkup(text('admin.workflow.result'), textareaMarkup({ name: 'resolution', rows: 3, maxlength: 500, required: true }, ticket.resolution))}
    <div class="admin-module__toolbar">${actionButton('admin.workflow.record', 'record')}${actionButton('admin.support.resolve', 'resolve')}</div></form>` : '';
  return claim + process + assign;
}

function eventList(history, name) {
  return history.length ? `<ol>${history.map(event => {
    const action = event.action.split('.').at(-1);
    const label = eventLabels[action];
    const assignee = event.after?.assigneeId;
    return `<li>${label ? text(label) : e(event.action)} · ${e(name(event.actorId))} · ${date(event.at)}
      ${reasons[event.reason] ? ` · ${text(reasons[event.reason])}` : ''}
      ${action === 'assigned' && assignee ? ` · ${text('admin.support.assignee', { assignee: name(assignee) })}` : ''}
    </li>`;
  }).join('')}</ol>` : `<p>${text('admin.workflow.noHistory')}</p>`;
}

function moderationPanel(moderation, name) {
  if (!moderation) return '';
  const title = `<h3>${text('admin.workflow.moderation.title')}</h3>`;
  if (moderation.error) return title + `<p role="alert">${text(moderation.error)}</p>`;
  const blocked = moderation.state.status === 'blocked';
  const { giftId, giftStatus, changedAt, revision } = moderation.state;
  return `${title}<dl class="admin-record-fields">
    ${field('admin.workflow.moderation.decision', text(blocked ? 'admin.workflow.moderation.blocked' : 'admin.workflow.moderation.active'))}
    ${field('admin.workflow.moderation.giftStatus', text(giftStatuses[giftStatus] || 'common.values.noData'))}
    ${changedAt ? field('admin.workflow.updatedAt', date(changedAt)) : ''}
    ${field('admin.studioCatalog.revision', e(revision))}
  </dl>
    <div class="admin-module__toolbar">${auditLink('gift', giftId)}</div>
    <form data-work-moderation class="admin-filter-bar">${reasonSelect()}${blocked
      ? actionButton('admin.workflow.moderation.restore', 'restore')
      : actionButton('admin.workflow.moderation.block', 'block')}</form>
    ${eventList(moderation.state.history, name)}`;
}

function ticketDetail(ticket, user, { users, failed }, moderation) {
  const name = id => assigneeName(users, id);
  const phone = contactPhone(ticket.phone);
  const accountLink = ticket.userId ? `<a href="/admin/accounts?id=${encodeURIComponent(ticket.userId)}" data-link>${e(ticket.userId)}</a>`
    : text('admin.workflow.guest');
  return `<article class="support-admin__item admin-detail-panel">
    <header class="admin-module-heading">
      <div><h2 tabindex="-1" data-work-heading>${storedTopicText(ticket.topic) ?? e(ticket.topic)}</h2>
        <small>${e(ticket.code)}</small></div>
      ${button('common.actions.close', 'data-work-close')}
    </header>
    <p>${e(ticket.name)}</p>
    <div class="support-contact-links">
      <a href="mailto:${encodeURIComponent(ticket.email)}">${e(ticket.email)}</a>
      ${phone ? `<a href="tel:${e(phone)}">${text('support.call', { phone })}</a>` : ''}
    </div>
    <dl class="admin-record-fields">
      ${field('admin.orders.account', accountLink)}
      ${field('admin.workflow.createdAt', date(ticket.createdAt))}
      ${field('admin.workflow.updatedAt', date(ticket.updatedAt))}
      ${field('admin.studioCatalog.revision', e(ticket.revision))}
      ${field('admin.workflow.assignee', ticket.assignedTo ? e(name(ticket.assignedTo)) : text('admin.workflow.unassigned'))}
    </dl>
    <p>${e(ticket.message)}</p><p>${text('admin.support.state', { status: statuses[ticket.status]
      ? { format: 'message', key: statuses[ticket.status] } : ticket.status })}</p>
    ${contextMarkup(ticket)}
    ${threadMarkup(ticket.messages || [], true)}
    ${ticket.resolution ? `<p>${text('support.internal', { resolution: ticket.resolution })}</p>` : ''}
    ${ticket.reportKind ? `<p>${text(ticket.reportKind === 'gift' ? 'admin.support.report.gift' : 'admin.support.report.template',
      { target: ticket.reportTarget })}</p>` : ''}
    ${ticketActions(ticket, user, users)}
    ${failed && ticket.status !== 'resolved' ? `<div class="admin-module__toolbar"><p role="alert">${text('admin.workflow.assigneesUnavailable')}</p>
      ${button('common.actions.retry', 'data-work-retry-assignees')}</div>` : ''}
    ${moderationPanel(moderation, name)}
    <h3>${text('admin.workflow.history')}</h3>
    ${eventList(ticket.history, name)}
    <div class="admin-module__toolbar">${auditLink(ticket.category === 'privacy' ? 'privacy_request' : 'support_ticket', ticket.id)}</div>
  </article>`;
}

export function mountAdminSupport(host, { api, user, category = 'support', isCurrent = () => true }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const active = () => !signal.aborted && isCurrent();
  let page = 1, listRequest = 0, detailRequest = 0, selected = null, selectedModeration = null, busy = false;
  const requested = new URLSearchParams(globalThis.location?.search);
  host.innerHTML = `<section class="support-admin admin-module-ui">
    <h1 class="admin-title">${text(titles[category])}</h1>
    ${category === 'support' ? '<div data-support-settings></div>' : ''}
    <form data-work-filter>
      <div class="admin-filter-bar">
      ${fieldMarkup(text('admin.workflow.search'), inputMarkup({ name: 'q', type: 'search', maxlength: 100 }))}
      <label class="field"><span>${text('admin.workflow.status')}</span>${selectMarkup({ name: 'status' }, `
        <option value="">${text('admin.workflow.all')}</option>
        ${Object.entries(statuses).map(([value, key]) => `<option value="${value}">${text(key)}</option>`).join('')}
      `)}</label>${button('admin.workflow.filter', '', 'submit')}
      </div>
      <details data-work-filter-extra>
        <summary>${text('admin.workflow.additionalFilters')}</summary>
        <div class="admin-filter-bar">
          <label class="field"><span>${text('admin.workflow.assignee')}</span>${selectMarkup({ name: 'assignment' }, `
            <option value="">${text('admin.accounts.all')}</option>
            <option value="unassigned">${text('admin.workflow.unassigned')}</option>
            <option value="me">${text('admin.workflow.assignedToMe')}</option>
          `)}</label>
          ${[['from', 'admin.orders.from'], ['to', 'admin.orders.to']].map(([name, key]) => fieldMarkup(text(key), inputMarkup({
            name, type: 'date', min: '1000-01-01', max: '9999-12-31'
          }))).join('')}
        </div>
      </details>
    </form>
    <div data-work-notice aria-live="polite"></div>
    <div data-work-detail></div>
    <div data-work-list></div>
  </section>`;
  const filter = host.querySelector('[data-work-filter]');
  const list = host.querySelector('[data-work-list]');
  const detail = host.querySelector('[data-work-detail]');
  const notice = host.querySelector('[data-work-notice]');
  for (const fieldName of ['q', 'status', 'assignment', 'from', 'to']) {
    const field = filter.elements[fieldName];
    field.value = requested.get(fieldName) ?? '';
    if (field.selectedIndex === -1) field.value = '';
  }
  filter.querySelector('[data-work-filter-extra]').open =
    ['assignment', 'from', 'to'].some(fieldName => Boolean(filter.elements[fieldName].value));
  let applied = new URLSearchParams(new FormData(filter));
  let assigneeRequest;
  function loadAssignees() {
    assigneeRequest ??= api.get('/support/admin/assignees', { signal }).catch(() => ({ users: [], failed: true }));
    return assigneeRequest;
  }
  function failure(error) {
    if (error.code === 'SUPPORT_WORKFLOW_MIGRATION_REQUIRED') return text('admin.workflow.needsMigration');
    return text(error.status === 400 ? 'errors.validation' : 'admin.support.unavailable');
  }

  async function refresh() {
    const request = ++listRequest;
    list.setAttribute('aria-busy', 'true');
    list.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    const params = new URLSearchParams(applied);
    params.set('category', category);
    params.set('page', String(page));
    try {
      const [{ items, pagination }, { users }] = await Promise.all([
        api.get(`/support/admin/work-items?${params}`, { signal }), loadAssignees(),
      ]);
      if (active() && request === listRequest) {
        page = pagination.page;
        list.innerHTML = listView(items, pagination, users);
      }
    } catch (error) {
      if (active() && request === listRequest) list.innerHTML = `<p role="alert">${failure(error)}</p>
        ${button('common.actions.retry', 'data-work-retry')}`;
    } finally {
      if (active() && request === listRequest) list.removeAttribute('aria-busy');
    }
  }

  async function open(id, { focus = true } = {}) {
    const request = ++detailRequest;
    selected = null;
    selectedModeration = null;
    detail.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    try {
      const [{ ticket }, assignees] = await Promise.all([
        api.get(ticketPath(id), { signal }),
        loadAssignees(),
      ]);
      const moderation = ticket.reportKind === 'gift'
        ? await api.get(ticketPath(id) + '/moderation', { signal }).then(result => ({ state: result.moderation })).catch(error => ({
          error: error.code === 'GIFT_MODERATION_UNAVAILABLE' ? 'admin.workflow.moderation.unconfigured' : 'admin.workflow.moderation.unavailable',
        })) : null;
      if (active() && request === detailRequest) {
        selected = ticket;
        selectedModeration = moderation?.state ?? null;
        detail.innerHTML = ticketDetail(ticket, user, assignees, moderation);
        if (focus) detail.querySelector('[data-work-heading]').focus();
      }
    } catch (error) {
      if (active() && request === detailRequest) detail.innerHTML = `<p role="alert">${failure(error)}</p>
        ${button('common.actions.retry', `data-work-open="${e(id)}"`)}`;
    }
  }

  async function transition(form, action) {
    if (!selected || busy) return;
    const moderating = form.hasAttribute('data-work-moderation');
    if (moderating && !selectedModeration) return;
    const { id } = selected;
    const revision = moderating ? selectedModeration.revision : selected.revision;
    const fields = Object.fromEntries(new FormData(form));
    const buttons = detail.querySelectorAll('button');
    buttons.forEach(item => { item.disabled = true; });
    busy = true;
    notice.replaceChildren();
    try {
      const endpoint = ticketPath(id) + (moderating ? '/moderation' : action === 'reply' ? '/reply' : '/transition');
      const result = await api.post(endpoint, { ...fields, action, expectedRevision: revision }, { signal });
      if (!active()) return;
      const state = result.moderation?.status;
      const outcome = result.delivery ? 'support.delivery.' + result.delivery
        : state === 'blocked' ? 'admin.workflow.moderation.blockedEvent'
        : state === 'active' ? 'admin.workflow.moderation.restoredEvent' : 'admin.workflow.saved';
      notice.innerHTML = `<p role="status">${text(outcome)}</p>`;
      if (selected?.id === id) await open(id);
      await refresh();
    } catch (error) {
      if (!active()) return;
      notice.innerHTML = `<p role="alert">${error.status === 409 ? text('errors.support.stale') : e(error.message)}</p>`;
      if (error.status === 409 && selected?.id === id) await Promise.all([open(id), refresh()]);
    } finally {
      busy = false;
      if (active()) buttons.forEach(item => { item.disabled = false; });
    }
  }

  host.addEventListener('click', event => {
    const openButton = event.target.closest('[data-work-open]');
    const pageButton = event.target.closest('[data-work-page]');
    if (openButton) {
      notice.replaceChildren();
      assigneeRequest = null;
      void open(openButton.dataset.workOpen);
    } else if (event.target.closest('[data-work-close]')) {
      const id = selected?.id;
      detailRequest++;
      selected = selectedModeration = null;
      detail.replaceChildren();
      const source = [...list.querySelectorAll('[data-work-open]')].find(item => item.dataset.workOpen === id);
      (source ?? filter.elements.q).focus();
    } else if (event.target.closest('[data-work-retry-assignees]') && selected) {
      assigneeRequest = null;
      void Promise.all([open(selected.id), refresh()]);
    } else if (pageButton) {
      page = Number(pageButton.dataset.workPage);
      void refresh();
    } else if (event.target.closest('[data-work-retry]')) void refresh();
  }, { signal });
  host.addEventListener('submit', event => {
    if (event.target === filter) {
      event.preventDefault();
      applied = new URLSearchParams(new FormData(filter));
      const url = new URL(location.href);
      for (const [field, value] of applied) {
        if (value) url.searchParams.set(field, value);
        else url.searchParams.delete(field);
      }
      history.replaceState(history.state, '', url);
      page = 1;
      void refresh();
    } else if (event.target.matches('[data-work-action], [data-work-moderation]')) {
      event.preventDefault();
      if (event.submitter?.value) void transition(event.target, event.submitter.value);
    }
  }, { signal });
  const settings = host.querySelector('[data-support-settings]');
  return { ready: Promise.all([refresh(), settings && mountMailSettings(settings, api, signal)]),
    dispose() { lifetime.abort(); } };
}
