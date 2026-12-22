export function createAdminSections({ setUser, render }) {
  const adminWorkItems = category => async (host, options) => {
    const { mountAdminSupport } = await import('../pages/admin/admin-support.js');
    if (!options.isCurrent()) return;
    if (category === 'support') host.id = 'admin-support';
    return mountAdminSupport(host, { ...options, category });
  };
  return [
    { href: '/admin/support', labelKey: 'admin.workspace.support', iconName: 'message-circle', mount: adminWorkItems('support') },
    { href: '/admin/privacy', labelKey: 'admin.workflow.privacy', iconName: 'lock', mount: adminWorkItems('privacy') },
    { href: '/admin/reports', labelKey: 'admin.workflow.reports', iconName: 'flag', mount: adminWorkItems('reports') },
    {
      href: '/admin/accounts', labelKey: 'admin.accounts.title', iconName: 'user', mount: async (host, { api, user, isCurrent }) => {
        const { adminAccountsPage, mountAdminAccounts } = await import('../pages/admin/admin-accounts.js');
        if (!isCurrent()) return;
        host.innerHTML = adminAccountsPage();
        return mountAdminAccounts(host.querySelector('[data-admin-accounts]'), {
          api, isCurrent, userId: user.id, async onIdentityChanged() {
            const { user: latest } = await api.get('/auth/me');
            if (!isCurrent()) return;
            setUser(latest);
            await render();
          },
        });
      }
    },
    {
      href: '/admin/studio-catalog', labelKey: 'admin.studioCatalog.title', iconName: 'layers', mount: async (host, options) => {
        const { mountAdminStudioCatalog } = await import('../pages/admin/admin-studio-catalog.js');
        return mountAdminStudioCatalog(host, options);
      }
    },
    {
      href: '/admin/studio-resources', labelKey: 'admin.studioResources.title', iconName: 'image', mount: async (host, options) => {
        const { mountAdminStudioResources } = await import('../pages/admin/admin-studio-resources.js');
        return mountAdminStudioResources(host, options);
      }
    },
    {
      href: '/admin/featured', labelKey: 'admin.featured.title', iconName: 'star', mount: async (host, options) => {
        const { mountAdminFeatured } = await import('../pages/admin/admin-featured.js');
        return mountAdminFeatured(host, options);
      }
    },
    {
      href: '/admin/card-plan', labelKey: 'admin.cardPlan.title', iconName: 'crown', mount: async (host, options) => {
        const { mountAdminCardPlan } = await import('../pages/admin-card-plan.js');
        return mountAdminCardPlan(host, options);
      }
    },
    {
      href: '/admin/vouchers', labelKey: 'admin.vouchers.title', iconName: 'ticket', mount: async (host, options) => {
        const { mountAdminVouchers } = await import('../pages/admin-vouchers.js');
        return mountAdminVouchers(host, options);
      }
    },
    {
      href: '/admin/plan-orders', labelKey: 'admin.planOrders.title', iconName: 'receipt', mount: async (host, options) => {
        const { mountAdminPlanOrders } = await import('../pages/admin-plan-orders.js');
        return mountAdminPlanOrders(host, options);
      }
    },
    {
      href: '/admin/gifts', labelKey: 'admin.gifts.title', iconName: 'send', mount: async (host, options) => {
        const { mountAdminGifts } = await import('../pages/admin/admin-gifts.js');
        return mountAdminGifts(host, options);
      }
    },
    {
      href: '/admin/operations', labelKey: 'admin.operations.title', iconName: 'activity', mount: async (host, options) => {
        const { mountAdminOperations } = await import('../pages/admin/admin-operations.js');
        return mountAdminOperations(host, options);
      }
    },
    {
      href: '/admin/audit', labelKey: 'admin.audit.title', iconName: 'shield', mount: async (host, options) => {
        const { mountAdminAudit } = await import('../pages/admin/admin-audit.js');
        return mountAdminAudit(host, options);
      }
    },
  ];
}
