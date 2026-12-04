import { attr, text } from "../core/i18n.js";
import { escapeHtml as e } from "../core/api.js";
import { storedTopicText } from "../features/support/topics.js";
import { roleHeader, roleMetric } from "../ui/role-workspace.js";

export function createAdminViews() {
  function adminPage(requests = [], user) {
    const date = value => value ? text('common.values.date', { date: { format: 'date', value, options: { dateStyle: 'short', timeStyle: 'medium' } } }) : '';
    return `<section class="section role-workspace role-workspace--admin"><div class="container">
      ${roleHeader({
        eyebrowKey: 'role.admin.eyebrow',
        titleKey: 'admin.workspace.support',
        introKey: 'role.admin.intro',
        links: [
          { href: '#admin-support', labelKey: 'role.admin.supportLink', iconName: 'message-circle' },
          { href: '/admin/payments', labelKey: 'admin.moderation.payments', iconName: 'shield' },
          { href: '/admin/journey', labelKey: 'journey.title', iconName: 'layers' },
        ],
      })}
      <div class="role-workspace__metrics" role="group" ${attr('aria-label', 'role.workspace.loadedSummary')}>
        ${roleMetric('role.admin.supportLoaded', Array.isArray(requests) ? requests.length : null)}
      </div>
      <p class="role-workspace__disclaimer">${text('role.workspace.loadedDisclaimer')}</p>
      <section class="support-admin role-workspace__section" id="admin-support" aria-labelledby="admin-support-heading"><h2 class="admin-title" id="admin-support-heading">${text('admin.support.queue', { count: requests ? ` (${requests.length})` : '' })}</h2>
        ${requests?.length
        ? `<div class="support-admin__list">${requests
          .map(
            (t) => `<article class="support-admin__item">
          <strong>${e(t.code)} - ${storedTopicText(t.topic) ?? e(t.topic)}</strong><span>${e(t.name)} - ${e(t.email)}</span>
          <p>${e(t.message)}</p><small>${date(t.createdAt)}</small>
          ${t.reportKind ? `<p>${text(t.reportKind === 'gift' ? 'admin.support.report.gift' : 'admin.support.report.template', { target: t.reportTarget })}</p>` : ''}
          <p>${text('admin.support.state', { status: ['new', 'in_progress', 'resolved'].includes(t.status) ? { format: 'message', key: `admin.support.state.${t.status}` } : t.status })}</p>
          ${t.assignedTo ? `<p>${text('admin.support.assignee', { assignee: t.assignedTo === (user?.id || user?.sub) ? user.name : t.assignedTo })}</p>` : ''}
          ${t.resolution ? `<p>${text('admin.support.resolution', { resolution: t.resolution })}</p>` : ''}
          ${t.status === "new" ? `<button class="btn btn--outline" data-action="claim-report" data-id="${e(t.id)}">${text("admin.support.claim")}</button>` : ''}
          ${t.status === "in_progress" && t.assignedTo === (user?.id || user?.sub) ? `<button class="btn btn--dark" data-action="resolve-report" data-id="${e(t.id)}">${text("admin.support.resolve")}</button>` : ''}
        </article>`,
          )
          .join("")}</div>`
        : requests ? `<p class="helper-text">${text("admin.support.empty")}</p>` : `<p role="alert">${text("admin.support.unavailable")}</p>`
      }
      </section>
    </div></section>`;
  }

  return { adminPage };
}
