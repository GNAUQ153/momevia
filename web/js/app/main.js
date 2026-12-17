import { selectMarkup } from '../ui/select.js';
import { buttonMarkup, fieldMarkup, inputMarkup, textareaMarkup } from '../ui/controls.js';
import { createActionDispatcher } from './action-dispatcher.js';
import { trackSiteVisit, trackVisit, trackRecipientOpen } from '../features/analytics/journey.js';
import { readRecipientSession, requestReader } from '../features/gifts/reader-request.js';
import { mountAuthEntry, setAuthPending } from '../features/auth/entry.js';
import { mountAuthShowcase } from '../features/auth/showcase.js';
import { authErrorField, clearAuthFieldError, showAuthFieldError } from '../features/auth/field-error.js';
import { registrationConsent } from '../shared/registration-consent.js';
import { mountRegistration, validateRegistrationForm, setRegistrationPending } from '../features/auth/registration.js';
import { mountOAuthPending } from '../features/auth/oauth-pending.js';
import { createShellActions } from './shell-actions.js';
import { createStudioActions } from './studio-actions.js';
import { mountCreateDialog } from '../ui/create-dialog.js';
import { api, errorCopy, escapeHtml as e } from "../core/api.js";
import { trackSessionActivity } from '../core/session-activity.js';
import { mountCoverLoading } from '../core/cover-loading.js';
import { isModuleLoadError, reloadAfterModuleError } from '../core/module-load.js';
import { ensureFullStyles } from '../core/client-styles.js';
import { attr, initializeLocale, message, onLocaleChange, setAttr, setText, t, text } from "../core/i18n.js";
import { cancelGuestReturn, clearAuthReturn, rememberAuthReturn, takeAuthReturn } from "../core/auth-return.js";
import { scrollBehavior } from "../core/motion.js";
import { canTransitionPage, createPageTransition, sameDocument } from '../core/page-transition.js';
import { icon } from "../ui/icons.js";
import { legalPages, legalPage, paymentAvailability } from "../pages/policies.js";
import { supportTopics, topicForRequest, topicKey } from "../features/support/topics.js";
import { confirmContact, contactData, contactFields, mountContact, receiptMarkup } from '../features/support/contact.js';
import { contactPhone } from '../shared/support-context.js';
import { withdrawalTopic } from "../shared/privacy-requests.js";
import { state } from "../core/state.js";
import { createToast } from "../ui/feedback.js";
import { focusDialog, trapDialogTab } from "../ui/dialog-focus.js";
import { createModalIsolation, skipToMain } from '../ui/accessibility.js';
import { mountBackToTop } from '../ui/back-to-top.js';
import { createLayout } from "../ui/layout.js";
import { createHomeViews } from "../pages/home.js";
import { mountMarketingMotion } from "../features/marketing/scene-motion.js";
import { mountSeasonTheme } from '../features/marketing/season-theme.js';
import { mountColorMode } from '../core/color-mode.js';
import { mountPurposeShowcase } from '../features/marketing/purpose-showcase.js';
import { mountSeasonSnow } from '../features/marketing/season-campaign.js';
import { mountHomeGuide } from '../features/marketing/guide.js';
import { mountOccasionCards } from '../features/marketing/occasion-cards.js';
import { mountOccasions } from '../features/marketing/occasions.js';
import { mountHomeSale } from '../features/marketing/home-sale.js';
import { mountHorizon } from '../features/marketing/horizon.js';
import { mountHomeChoices } from "../features/marketing/home-choices.js";
import { cardTypePage, explorePage, mountDesignSetFilters, mountDesignSets, mountHeroCard } from "../pages/design-sets.js";
import { createSystemViews } from "../pages/system.js";

// Tạo thiệp ngay / Tạo thiết kế mới / Dùng bộ này: mở popup chọn loại thiệp thay vì chuyển trang.
// Admin bấm Tạo mẫu/Tạo thiệp: popup hỏi loại rồi vào Studio mẫu (Xuất bản mẫu) thay vì tạo thiệp để gửi.
mountCreateDialog(document, { isAdmin: () => state.user?.role === 'admin' });
const main = document.getElementById("main");
const pageTransition = createPageTransition(main);
mountCoverLoading(main);
mountColorMode();
mountSeasonTheme(document);
const modal = document.getElementById("modal-root");
const toast = createToast(document.getElementById("toast-host"));
const header = document.getElementById("site-header");
const footer = document.getElementById("site-footer");
mountBackToTop(document.querySelector('.floating-tool--top'), { main });
const modalIsolation = createModalIsolation(() => [main, header, footer,
  document.querySelector('.site-tools')]);
let routeController = null,
  renderGeneration = 0,
  disposeModal = null;
// Phím tắt và yêu cầu của khung quản trị; gỡ khi rời trang.
const chromeDisposers = [];
let historyIndex = 0,
  activeUrl = location.pathname + location.search + location.hash,
  restoringHistory = false,
  resumeHistory = null;
history.replaceState(
  { ...history.state, momeviaIndex: historyIndex },
  "",
  location.href,
);

const viewContext = { state, buttonLink, requireLogin };
const { home, aboutPage } = createHomeViews(viewContext);
const { refreshNav, mountEditorHeader } = createLayout({ state, header, footer });
async function mountFeaturedDesignSets(host, location, signal) {
  if (!host) return;
  const { placements } = await api.get(`/designs/studio-featured?location=${location}`, { signal }).catch(() => ({ placements: [] }));
  if (signal.aborted || (location === 'home' && !placements.length)) return;
  return mountDesignSets(host, signal, {
    featuredOnly: location === 'home',
    showDrafts: location === 'explore' && Boolean(state.user),
    featuredIds: placements.map(row => row.setId),
    featuredGroups: Object.fromEntries(placements.map(row => [row.setId, row.groupName])),
  });
}
let successPage, renderReplies, dashboard, studioDrafts, studioGifts, studioPlans, studioTrash, mountStudioSpace, giftViewsLoad;
function loadGiftViews() {
  return giftViewsLoad ??= Promise.all([import('../pages/gifts.js'), import('../features/studio/studio-space.js')]).then(([gifts, studio]) => {
    ({ successPage, renderReplies, dashboard, studioDrafts, studioGifts, studioPlans, studioTrash } = gifts.createGiftViews(viewContext)); ({ mountStudioSpace } = studio);
  }).catch(error => { giftViewsLoad = null; throw error; });
}
const adminWorkItems = category => async (host, options) => {
  const { mountAdminSupport } = await import('../pages/admin-support.js');
  if (!options.isCurrent()) return;
  if (category === 'support') host.id = 'admin-support';
  return mountAdminSupport(host, { ...options, category });
};
const adminSections = [
  { href: '/admin/support', labelKey: 'admin.workspace.support', iconName: 'message-circle', mount: adminWorkItems('support') },
  { href: '/admin/privacy', labelKey: 'admin.workflow.privacy', iconName: 'lock', mount: adminWorkItems('privacy') },
  { href: '/admin/reports', labelKey: 'admin.workflow.reports', iconName: 'flag', mount: adminWorkItems('reports') },
  {
    href: '/admin/accounts', labelKey: 'admin.accounts.title', iconName: 'user', mount: async (host, { api, user, isCurrent }) => {
      const { adminAccountsPage, mountAdminAccounts } = await import('../pages/admin-accounts.js');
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
      const { mountAdminStudioCatalog } = await import('../pages/admin-studio-catalog.js');
      return mountAdminStudioCatalog(host, options);
    }
  },
  {
    href: '/admin/studio-resources', labelKey: 'admin.studioResources.title', iconName: 'image', mount: async (host, options) => {
      const { mountAdminStudioResources } = await import('../pages/admin-studio-resources.js');
      return mountAdminStudioResources(host, options);
    }
  },
  {
    href: '/admin/featured', labelKey: 'admin.featured.title', iconName: 'star', mount: async (host, options) => {
      const { mountAdminFeatured } = await import('../pages/admin-featured.js');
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
    href: '/admin/plan-orders', labelKey: 'admin.planOrders.title', iconName: 'receipt', mount: async (host, options) => {
      const { mountAdminPlanOrders } = await import('../pages/admin-plan-orders.js');
      return mountAdminPlanOrders(host, options);
    }
  },
  {
    href: '/admin/gifts', labelKey: 'admin.gifts.title', iconName: 'send', mount: async (host, options) => {
      const { mountAdminGifts } = await import('../pages/admin-gifts.js');
      return mountAdminGifts(host, options);
    }
  },
  {
    href: '/admin/operations', labelKey: 'admin.operations.title', iconName: 'activity', mount: async (host, options) => {
      const { mountAdminOperations } = await import('../pages/admin-operations.js');
      return mountAdminOperations(host, options);
    }
  },
  {
    href: '/admin/audit', labelKey: 'admin.audit.title', iconName: 'shield', mount: async (host, options) => {
      const { mountAdminAudit } = await import('../pages/admin-audit.js');
      return mountAdminAudit(host, options);
    }
  },
];
let adminWorkspace, mountAdminChrome, roleViewsLoad;
function loadRoleViews() {
  return roleViewsLoad ??= import('../pages/admin-workspace.js').then(workspace => {
    ({ adminWorkspace, mountAdminChrome } = workspace);
  }).catch(error => { roleViewsLoad = null; throw error; });
}
let authPage, recoveryPage, mountRecovery, authViewsLoad;
function loadAuthViews() {
  return authViewsLoad ??= Promise.all([import('../pages/auth.js'), import('../features/auth/recovery.js')])
    .then(([auth, recovery]) => {
      ({ authPage, recoveryPage } = auth.createAuthViews(viewContext));
      ({ mountRecovery } = recovery);
    }).catch(error => { authViewsLoad = null; throw error; });
}
const { errorPage, loadingPage } = createSystemViews(viewContext);

function updatePageMetadata() {
  const [route, id] = location.pathname.split("/").filter(Boolean);
  const routes = {
    explore: "catalog",
    login: "login", register: "register",
    studio: "studio", to: "inbox", "privacy-center": "privacyCenter", about: "about", create: "design", design: "design", g: "gift",
    "account-sessions": "accountSessions", support: "support",
    success: "success", recover: "recover", "verify-email": "verify",
    admin: "admin",
  };
  const key = Object.hasOwn(routes, route) ? routes[route] : null;
  const adminTitle = route === 'admin' && (adminSections.find(section => section.href === `/admin/${id}`)?.labelKey
    || { support: 'admin.workspace.support', journey: 'journey.title' }[id]);
  const page = adminTitle ? t(adminTitle) : key ? t(`shell.pages.${key}`) : route === "policies" ? legalPages[id]?.title : null;
  document.title = page ? t("shell.meta.routeTitle", { page }) : t("shell.meta.homeTitle");
  setAttr(document.querySelector('meta[name="description"]'), 'content',
    message(route ? 'shell.meta.description' : 'shell.meta.homeDescription'));
}
onLocaleChange(updatePageMetadata);

function updatePageType(isHome) {
  const { dataset } = document.documentElement;
  const attributes = { type: 'software', radius: 'round', buttons: 'tonal' };
  for (const [key, value] of Object.entries(attributes)) {
    if (isHome) dataset[key] = value;
    else delete dataset[key];
  }
  for (const name of ["page-type", "site-kind"]) {
    const current = document.head.querySelector(`meta[name="${name}"]`);
    if (isHome && !current) {
      const meta = document.createElement("meta");
      meta.name = name;
      meta.content = "software";
      document.head.append(meta);
    } else if (!isHome) current?.remove();
  }
}

function loadAppFonts() {
  if (document.getElementById('app-fonts')) return;
  const fonts = document.createElement('link');
  fonts.id = 'app-fonts';
  fonts.rel = 'stylesheet';
  fonts.href = '/css/app-fonts.css';
  document.head.append(fonts);
}

function buttonLink(path, label, style = "btn--dark", trailing = true) {
  return `<a class="btn ${style}" href="${path}" data-link>${label} ${trailing ? icon("arrow-up-right", 17) : ""}</a>`;
}
function navigate(path, { replace = false, guest, openingNames, inboxDelivery, inboxIntent } = {}) {
  const target = new URL(path, location.origin);
  const withinPage = sameDocument(activeUrl, target.href) && location.hash !== target.hash;
  if (!withinPage && routeController?.beforeLeave && !routeController.beforeLeave(() => navigate(path, { replace, guest, openingNames, inboxDelivery, inboxIntent }), target.pathname))
    return false;
  const previousPath = location.pathname;
  // Chỉ giữ kết quả giao trên lượt điều hướng này. Không ghi tên, mã hộp thư hoặc danh sách khách.
  const entry = { momeviaIndex: replace ? historyIndex : ++historyIndex, ...(guest && { guest }),
    ...(inboxDelivery && { inboxDelivery }) };
  if (replace) history.replaceState(entry, "", path);
  else history.pushState(entry, "", path);
  activeUrl = location.pathname + location.search + location.hash;
  closeNavigationMenus();
  if (withinPage) {
    scrollToPageAnchor();
    return;
  }
  render({ transition: canTransitionPage(previousPath) && canTransitionPage(target.pathname), resetScroll: true, leaveConfirmed: true, openingNames, inboxIntent });
}
function closeNavigationMenus() {
  setAccountMenu(false);
  const menu = document.getElementById('mobile-nav');
  const trigger = header.querySelector('[data-action="toggle-menu"]');
  if (menu && trigger && !menu.hidden) setMobileMenu(trigger, menu, false);
}
function scrollToPageAnchor() {
  const target = document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView({ behavior: scrollBehavior() });
  else if (!location.hash) window.scrollTo({ top: 0, behavior: scrollBehavior() });
}
function requireLogin(path) {
  if (state.user) return true;
  rememberAuthReturn(path);
  navigate("/login");
  return false;
}

async function finishAuthentication(user, notice, { defaultTarget = "/studio" } = {}) {
  if (!user) return false;
  if (state.user !== user) setUser(user);
  const intent = takeAuthReturn();
  if (!intent && !defaultTarget) return false;
  const generation = renderGeneration;
  if (generation !== renderGeneration || state.user !== user) return true;
  if (notice) toast(notice);
  navigate(intent?.path || defaultTarget, { replace: true, guest: intent?.guest });
  return true;
}
function mountHome() {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  main.innerHTML = home();
  const disposeMarketingMotion = mountMarketingMotion(main, { signal });
  const disposeChoices = mountHomeChoices(main);
  mountHomeGuide(main, signal);
  mountOccasions(main, signal);
  void mountHomeSale(main, api, signal);
  mountOccasionCards(main, signal);
  mountHorizon(main, { signal });
  mountPurposeShowcase(main, signal);
  const heroEnvelope = main.querySelector('[data-hero-card]');
  void api.get('/designs/studio-catalog?kind=set', { signal })
    .catch(() => null)
    .then(catalog => mountHeroCard(heroEnvelope, signal, catalog?.sets?.find(set => set.id === 'cherry-post') ?? 'cherry-post'))
    .catch(() => { });
  mountSeasonSnow(main.querySelector('.landing-season'), signal);
  const seasonEnvelope = main.querySelector('[data-season-envelope]');
  void mountHeroCard(seasonEnvelope, signal, seasonEnvelope?.dataset.seasonEnvelope).catch(() => { });
  void mountFeaturedDesignSets(main.querySelector('[data-home-featured]'), 'home', signal);
  loadIdentity().then(() => {
    if (state.user && !signal.aborted && location.pathname === '/') refreshNav();
  }, () => { });
  return {
    dispose() {
      lifetime.abort();
      disposeMarketingMotion();
      disposeChoices();
    }
  };
}
async function render({ transition = false, resetScroll = false, leaveConfirmed = false, openingNames, inboxIntent } = {}) {
  const isHome = location.pathname === '/';
  const isAuth = /^\/(login|register|recover|verify-email)\/?$/.test(location.pathname);
  if (!isHome) loadAppFonts();
  const generation = ++renderGeneration;
  const deferred = transition && main.hasChildNodes() && canTransitionPage(location.pathname);
  const finishTransition = pageTransition.begin(deferred);
  let committed = false;
  let focusAfterRender;
  function commitPage() {
    if (committed || generation !== renderGeneration) return;
    committed = true;
    closeModal();
    routeController?.dispose?.({ leaveConfirmed });
    routeController = null;
    for (const dispose of chromeDisposers.splice(0)) dispose();
    updatePageMetadata();
    updatePageType(isHome);
    document.body.classList.remove('is-designing', 'is-playing-gift');
    document.body.classList.toggle('is-home', isHome);
    document.body.classList.toggle('is-about', /^\/about\/?$/.test(location.pathname));
    document.body.classList.toggle('is-auth', isAuth);
    document.body.classList.toggle("is-auth-entry", /^\/(login|register)\/?$/.test(location.pathname));
    document.documentElement.classList.toggle('m-enter', isHome);
    document.getElementById('announcement').hidden = location.pathname.startsWith('/g/');
    refreshNav();
  }
  function showPage(html) {
    if (generation !== renderGeneration) return;
    commitPage();
    main.innerHTML = html;
  }
  function showClosedGift(error) {
    routeController?.dispose();
    routeController = null;
    closeModal();
    document.body.classList.add('is-playing-gift');
    const reason = { GIFT_EXPIRED: 'errors.gift.expired', GIFT_MODERATED: 'errors.gift.moderated' }[error.code]
      || 'errors.gift.revoked';
    main.innerHTML = `<section class="recipient-closed"><h1 tabindex="-1">${text(reason)}</h1>${buttonLink('/', text('common.actions.home'))}</section>`;
    main.querySelector('h1').focus({ preventScroll: true });
  }
  if (!deferred) {
    commitPage();
    if (resetScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    if (!isHome) main.innerHTML = loadingPage();
  }
  try {
    // Link mẫu/tạo từ mẫu Canvas cũ (đã gỡ): đổi URL ngay trong lần render này, không lồng thêm lần render khác.
    // Kho mẫu, Yêu thích, Creator và Bảng giá theo mẫu đã gỡ: link cũ về trang Khám phá (bộ thiết kế).
    const legacy = { template: '/explore', create: '/design/new', favorites: '/explore', creator: '/explore', pricing: '/explore', 'payment-result': '/studio' }[location.pathname.split("/").filter(Boolean)[0]];
    if (legacy) {
      history.replaceState(history.state, "", legacy);
      activeUrl = location.pathname + location.search + location.hash;
    }
    if (/^\/admin\/?$/.test(location.pathname) && location.hash === '#admin-support') {
      history.replaceState(history.state, '', `/admin/support${location.search}#admin-support`);
      activeUrl = location.pathname + location.search + location.hash;
    }
    const segments = location.pathname.split("/").filter(Boolean);
    const [route, id] = segments;
    if (!isAuth && !(route === 'studio' && new URLSearchParams(location.search).get('login') === 'success')) cancelGuestReturn();
    if (!route || ['explore', 'template', 'create', 'design'].includes(route)) trackVisit();
    trackSiteVisit(route);
    await ensureFullStyles(); if (generation !== renderGeneration) return;
    if (route === 'admin') { await loadRoleViews(); if (generation !== renderGeneration) return; }
    if (['studio', 'success'].includes(route)) { await loadGiftViews(); if (generation !== renderGeneration) return; }
    if (['login', 'register', 'recover', 'verify-email'].includes(route)) { await loadAuthViews(); if (generation !== renderGeneration) return; }
    if (route && route !== "g") {
      const results = await loadPageData(route);
      if (generation !== renderGeneration) return;
      if (!deferred) refreshNav();
      const failure = results.find(result => result.status === "rejected");
      if (failure) toast(failure.reason.message, "error");
    }
    if (!route) {
      commitPage();
      routeController = mountHome();
    }
    else if (route === "explore") {
      // Khám phá chỉ còn các bộ thiết kế của Card Studio; kho mẫu Canvas đã gỡ.
      // Gắn routeController sau showPage: commitPage huỷ controller cũ, nếu gắn trước thì bản xem trước bị huỷ ngay.
      showPage('<div class="landing-sale-host sale-inset" data-home-sale hidden></div><div data-explore-root>' + explorePage() + '</div>');
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      const explore = main.querySelector('[data-explore-root]');
      mountDesignSetFilters(explore, lifetime.signal);
      mountHomeSale(main, api, lifetime.signal, 'explore');
      void mountFeaturedDesignSets(explore, 'explore', lifetime.signal);
    }
    else if (route === "design" && id === "new" && segments.length === 2 &&
      !["type", "set", "selectedSet"].some(key => new URLSearchParams(location.search).get(key))) {
      showPage(cardTypePage());
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      void mountDesignSets(main, lifetime.signal);
    }
    else if (
      route === "design" &&
      id &&
      segments.length === 2
    ) {
      const search = new URLSearchParams(location.search);
      if (!state.user && id !== "new") {
        requireLogin(location.pathname + location.search);
        return;
      }
      // Back to an old guest entry after login must not claim it again.
      if (state.user && id === 'new' && history.state?.guest && !history.state.guest.action) {
        navigate('/studio', { replace: true });
        return;
      }
      const { mountDesigner } = await import("../pages/designer.js");
      if (generation !== renderGeneration) return;
      document.body.classList.add("is-designing");
      const selectedSet = id === "new" ? search.get("selectedSet") : null;
      routeController = mountDesigner(main, {
        id: route === "design" && id !== "new" ? id : null,
        cardSet: selectedSet,
        inboxIntent: id === 'new' && state.user ? inboxIntent : null,
        guestIntent: id === "new" ? history.state?.guest : null,
        authenticateGuest: (path, intent, entry) => {
          rememberAuthReturn(path, intent);
          navigate(entry === 'register' ? '/register' : '/login');
        },
        // Loại thiệp chỉ lấy từ ?type=; thiếu thì Studio hỏi người dùng trước khi tạo.
        cardMode: search.get("type"),
        user: state.user,
        api,
        navigate,
        toast,
        mountEditorHeader,
        onRouteReplace: () => {
          activeUrl = location.pathname + location.search + location.hash;
          history.replaceState(
            { momeviaIndex: historyIndex },
            "",
            location.href,
          );
        },
      });
      await routeController.ready;
      if (generation !== renderGeneration) return;
    } else if (route === "g" && id) {
      const lifetime = new AbortController();
      const giftEndpoint = `/gifts/gifts/${encodeURIComponent(id)}`;
      const search = new URLSearchParams(location.search);
      const invite = search.get("invite");
      let query = invite ? `?invite=${encodeURIComponent(invite)}` : "";
      const shareQuery = query;
      routeController = { dispose: () => lifetime.abort() };
      const closed = error => {
        if (lifetime.signal.aborted || generation !== renderGeneration) return;
        if (error.status === 410) showClosedGift(error);
        else if (error.code === 'GIFT_PASSWORD_REQUIRED') void render();
      };
      const hasInitialReceipt = search.has('r');
      const initialReceipt = search.get('r');
      const receiptQuery = token => {
        const params = new URLSearchParams(query);
        params.set('r', token);
        return '?' + params;
      };
      let receipt = hasInitialReceipt ? initialReceipt : readRecipientSession(id).token;
      let retryWithoutSavedReceipt = !hasInitialReceipt && Boolean(receipt);
      if (hasInitialReceipt || receipt) query = receiptQuery(receipt);
      const loadGift = async () => {
        try {
          const result = await requestReader(api, giftEndpoint, query, lifetime.signal);
          retryWithoutSavedReceipt = false;
          return result;
        }
        catch (error) {
          if (!retryWithoutSavedReceipt || error.messageKey !== 'recipient.error.receipt') throw error;
          // Discard a stale implicit receipt for this request. Explicit recipient links stay authoritative.
          receipt = '';
          retryWithoutSavedReceipt = false;
          query = shareQuery;
          return requestReader(api, giftEndpoint, query, lifetime.signal);
        }
      };
      let { gift } = await loadGift().catch(async error => {
        if (error.code !== 'GIFT_PASSWORD_REQUIRED') throw error;
        const { openGiftPasswordGate } = await import('../features/gifts/password-gate.js');
        return openGiftPasswordGate(main, {
          signal: lifetime.signal,
          unlock: async password => {
            await api.post(`${giftEndpoint}/unlock${query}`, { password }, { signal: lifetime.signal });
            return loadGift();
          },
        });
      });
      let gateTools;
      if (gift.recipientMode === 'self' || gift.deliveryMode === 'roster' || gift.deliveryMode === 'single') {
        gateTools = await import('../features/gifts/recipient-gate.js');
        if (gift.nameRequired) {
          const roster = gift.deliveryMode === 'roster' ? gift : null;
          receipt = await gateTools.openRecipientGate(main, { slug: id,
            endpoint: `${giftEndpoint}${roster ? '/roster/open' : '/recipient'}${shareQuery}`, api, signal: lifetime.signal, roster });
          query = receiptQuery(receipt);
          ({ gift } = await loadGift());
        }
      }
      if (generation !== renderGeneration) return;
      let checking = false;
      const recheck = async () => {
        if (checking || document.visibilityState !== "visible" || lifetime.signal.aborted) return;
        checking = true;
        try {
          const status = await api.get(`${giftEndpoint}/status${query}`, { signal: lifetime.signal });
          if (!lifetime.signal.aborted && generation === renderGeneration && (status.eventVersion || 0) !== (gift.eventVersion || 0)) await render();
        } catch (error) { closed(error); }
        finally { checking = false; }
      };
      const trackOpen = event => {
        if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
        if (event.target.closest?.('.recipient-player-host, #recipient-card, [data-rsvp-host], [data-card-reply], .cs-reply-dialog')) trackRecipientOpen(event, giftEndpoint, query);
      };
      main.addEventListener('click', trackOpen, { signal: lifetime.signal, capture: true });
      main.addEventListener('keydown', trackOpen, { signal: lifetime.signal, capture: true });
      document.addEventListener("visibilitychange", recheck, { signal: lifetime.signal });
      const poll = setInterval(recheck, 15000);
      lifetime.signal.addEventListener("abort", () => clearInterval(poll), { once: true });
      if (generation !== renderGeneration || lifetime.signal.aborted) return;
      const { mountCardPlayer, mountRetiredPlayer } = await import('../features/card-studio/player.js');
      if (generation !== renderGeneration || lifetime.signal.aborted) return;
      document.body.classList.add("is-playing-gift");
      const correction = gift.eventVersion > 0 ? `<p role="status">${text('gift.correction.notice')}</p>` : '';
      const card = Boolean(gift.documentSnapshot?.cardStudio);
      const invitation = card && gift.documentSnapshot.cardStudio.mode === 'invitation';
      // Gửi qua hộp thoại quyền truy cập: lựa chọn lúc xuất bản quyết định có hiện biểu mẫu.
      // Thiệp cũ không dùng hộp thoại này giữ thiết lập trong bản thiết kế.
      const replyEnabled = card && !invitation &&
        (gift.deliveryMode || gift.recipientMode === 'self' || gift.documentSnapshot.cardStudio.event?.reply);
      const canSend = replyEnabled && gift.replyPermissions?.canSend;
      const canRead = replyEnabled && gift.replyPermissions?.canRead;
      // Thiệp Card Studio: lớp riêng để phông nền của thiệp phủ kín trang (CSS trong recipient-layout.css).
      main.innerHTML = `<section class="section recipient-section${card ? ' recipient-section--card' : ''}"><div class="container recipient-shell">${correction}<div id="canvas-public-player" class="recipient-player-host"></div></div></section>`;
      const host = document.getElementById("canvas-public-player");
      const [rsvpModule, replyModule] = await Promise.all([
        invitation && gift.rsvp && gift.replyPermissions?.canSend && gift.documentSnapshot.cardStudio.replyCard?.enabled !== false ? import('../features/gifts/rsvp.js') : null,
        canSend || canRead ? import('../features/gifts/card-reply.js') : null,
      ]);
      if (generation !== renderGeneration || lifetime.signal.aborted) return;
      const single = gift.deliveryMode === 'single';
      let responseToken = single ? new URLSearchParams(query).get('r') : null;
      const mountRsvpHere = rsvpModule ? container => {
        rsvpModule.mountRsvp(container, gift.rsvp, {
          config: gift.documentSnapshot.cardStudio.replyCard,
          recipientName: single ? gift.rsvpName : gift.recipientName, collectName: single,
          eventAt: gift.rsvpEventAt ?? gift.invitation?.eventAt,
          submit: async (status, note, name) => {
            const payload = { status, ...(note ? { note } : {}) };
            if (single) {
              responseToken ||= gateTools.recipientSession(id) || gateTools.newRecipientToken();
              gateTools.rememberRecipientToken(id, responseToken);
              Object.assign(payload, { token: responseToken, name });
            }
            const { rsvp } = await api.post(`${giftEndpoint}/rsvp${query}`, payload, { signal: lifetime.signal });
            if (single) query = receiptQuery(responseToken);
            return rsvp;
          },
          signal: lifetime.signal, onClosed: closed,
        });
        return true;
      } : undefined;
      // Giữ nguyên phạm vi link mời và mã từng người nhận khi đọc cũng như khi gửi.
      const replyEndpoint = giftEndpoint + '/replies' + (single ? shareQuery : query);
      let reloadReplies;
      const mountReplyHere = canSend ? container => replyModule.mountCardReply(container, { gift, config: gift.documentSnapshot.cardStudio.replyCard, signal: lifetime.signal, closed,
        send: payload => api.post(replyEndpoint, payload, { signal: lifetime.signal }),
        onSent: () => reloadReplies?.(),
      }) : undefined;
      const mountReplyList = canRead ? container => {
        reloadReplies = replyModule.mountReaderReplies(container, { signal: lifetime.signal, closed,
          load: () => api.get(replyEndpoint, { signal: lifetime.signal, cache: 'no-store' }),
        });
      } : undefined;
      // Thiệp phong thư (Card Studio): cùng bộ render với Studio. Thiệp từ mẫu/Canvas cũ: trình phát cũ đã gỡ.
      const player = card
        ? mountCardPlayer(host, {
          document: gift.documentSnapshot, mode: "public",
          reply: invitation ? mountRsvpHere : mountReplyHere,
          replyList: mountReplyList,
          assetUrl: assetId => `/api/gifts/gifts/${encodeURIComponent(id)}/assets/${encodeURIComponent(assetId)}${query}`,
        })
        : mountRetiredPlayer(host);
      routeController = { dispose: () => { lifetime.abort(); player.dispose(); } };
      // Người nhận chia sẻ thiệp lên story: chỉ với thiệp mở bằng link thường (server xác nhận qua cờ shareable).
      if (card && gift.shareable && gift.url) {
        const bar = document.createElement('div');
        // Thiệp mời cuộn để đọc chi tiết và RSVP: đặt nút ở cuối trang thay vì nổi đè lên nút RSVP.
        bar.className = 'recipient-share' + (invitation ? ' recipient-share--flow' : '');
        // Chỉ hiện sau lần chạm đầu vào thiệp, để lời nhắc mở phong thư vẫn là điểm chú ý đầu tiên.
        bar.hidden = true;
        const reveal = () => { bar.hidden = false; };
        host.addEventListener('click', reveal, { once: true, signal: lifetime.signal });
        host.addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key)) reveal(); }, { signal: lifetime.signal });
        bar.innerHTML = `<button type="button" class="btn btn--outline recipient-share__button">${icon('send', 18)}<span>${text('social.recipientLaunch')}</span></button>`;
        host.after(bar);
        const button = bar.querySelector('button');
        button.addEventListener('click', async () => {
          if (button.disabled) return;
          button.disabled = true;
          try {
            const { openSocialShare } = await import('../features/gifts/social-share.js');
            if (!button.isConnected || lifetime.signal.aborted) return;
            const dispose = openSocialShare({ openModal, modal, api, slug: id, id: gift.id, url: gift.url,
              recipient: { document: gift.documentSnapshot, statusQuery: query } });
            disposeModal = dispose;
          } finally { button.disabled = false; }
        }, { signal: lifetime.signal });
      }
      if (gift.recipientMode === 'self' || gift.deliveryMode === 'roster') {
        gateTools.addChangeRecipient(main, id, () => {
          if (!hasInitialReceipt) return void render();
          const url = new URL(location.href);
          url.searchParams.delete('r');
          navigate(url, { replace: true });
        }, { roster: gift.deliveryMode === 'roster' });
      }
    } else if (route === "success" && id) {
      if (!requireLogin(location.pathname)) return;
      const result = await api.get(`/gifts/gifts/mine/${encodeURIComponent(id)}`);
      if (generation !== renderGeneration) return;
      main.innerHTML = successPage(result.gift, history.state?.inboxDelivery);
      const story = main.querySelector('[data-action="story-share"]');
      if (story && navigator.share && navigator.canShare) {
        const lifetime = new AbortController();
        routeController = { dispose: () => lifetime.abort() };
        void import('../features/gifts/social-share.js')
          .then(({ prepareStory }) => prepareStory(story, api, lifetime.signal))
          .catch(() => {}); // The button can still render on demand.
      }
      const resultsHost = main.querySelector('[data-recipient-results-host]');
      if (resultsHost) {
        const { mountRecipientResults } = await import('../features/gifts/recipient-results.js');
        if (generation !== renderGeneration) return;
        await mountRecipientResults(resultsHost, result.gift.slug, openingNames);
      }
    } else if (route === "account-sessions" && !id) {
      if (!requireLogin("/account-sessions")) return;
      const user = state.user;
      const { sessionPage, mountSessionInventory } = await import('../features/account/session-inventory.js');
      if (generation !== renderGeneration || state.user !== user) return;
      showPage(sessionPage());
      routeController = mountSessionInventory(main.querySelector('[data-session-inventory]'), {
        api, isCurrent: () => generation === renderGeneration && state.user === user,
      });
      await routeController.ready;
    } else if (route === "to" && id && segments.length === 2) {
      // Hộp thư thiệp ẩn danh: bạn bè mở link từ story để viết thiệp gửi chủ hộp thư.
      const { mountInboxLanding } = await import('../features/inbox/inbox-landing.js');
      if (generation !== renderGeneration) return;
      routeController = mountInboxLanding(main, { api, code: id, user: () => state.user, requireLogin, navigate });
      await routeController.ready;
    } else if (route === "studio" && id === "inbox" && segments.length === 2) {
      if (!requireLogin(location.pathname)) return;
      const { mountInboxStudio } = await import('../features/inbox/inbox-studio.js');
      if (generation !== renderGeneration) return;
      routeController = mountInboxStudio(main, { api, user: () => state.user, toast, openModal, modal,
        setDisposeModal: dispose => { disposeModal = dispose; } });
      await routeController.ready;
    } else if (route === "studio" && id === "card-plan" && segments.length === 3) {
      // Quay về từ payOS: trạng thái đơn luôn đọc từ máy chủ.
      if (!requireLogin(location.pathname)) return;
      const { mountCardPlanResult } = await import('../features/card-plan/plan-result.js');
      if (generation !== renderGeneration) return;
      routeController = mountCardPlanResult(main, { api, orderId: segments[2], signIn: () => {
        setUser(null);
        requireLogin(location.pathname);
      } });
      await routeController.ready;
    } else if (route === "studio") {
      if (!state.user) {
        requireLogin("/studio");
      } else {
        if (new URLSearchParams(location.search).get("login") === "success" &&
          await finishAuthentication(state.user, null, { defaultTarget: null })) return;
        main.innerHTML = '<div class="landing-sale-host sale-inset" data-home-sale hidden></div>' + dashboard();
        const saleLife = new AbortController();
        chromeDisposers.push(() => saleLife.abort());
        mountHomeSale(main, api, saleLife.signal, 'studio');
        const studioUser = state.user;
        routeController = mountStudioSpace(main, {
          ownerId: studioUser.sub || studioUser.id,
          recoverDraft: ({ id, cardMode, cardSet }) => {
            if (state.user !== studioUser) return;
            const params = new URLSearchParams({ type: cardMode });
            if (cardSet) params.set('selectedSet', cardSet);
            navigate('/design/new?' + params, { guest: { id, action: 'recover' } });
          },
          get: (endpoint, options) => api.get(endpoint, options),
          views: { drafts: studioDrafts, gifts: studioGifts, plans: studioPlans, trash: studioTrash },
        });
        await routeController.ready;
        if (generation !== renderGeneration) return;
      }
    } else if (route === 'support' && !id) {
      // Admin xử lý yêu cầu ở trang Quản trị > Hỗ trợ, không dùng hộp thư của khách.
      if (state.user?.role === 'admin') {
        navigate('/admin/support', { replace: true });
        return;
      }
      const { mountSupportInbox } = await import('../pages/support-inbox.js');
      if (generation !== renderGeneration) return;
      showPage('<section class="container support-inbox" data-support-inbox></section>');
      routeController = mountSupportInbox(main.querySelector('[data-support-inbox]'), {
        api, user: state.user, login: () => requireLogin('/support'),
      });
      await routeController.ready;
    } else if (route === 'privacy-center' && !id) {
      if (!requireLogin('/privacy-center')) return;
      const user = state.user;
      const [{ privacyPage }, { mountPrivacyCenter }] = await Promise.all([
        import('../pages/privacy.js'), import('../features/privacy/privacy-center.js'),
      ]);
      if (generation !== renderGeneration || state.user !== user) return;
      showPage(privacyPage(user));
      routeController = mountPrivacyCenter(main, { api, isCurrent: () => generation === renderGeneration && state.user === user });
      await routeController.ready;
    } else if (route === "admin") {
      const path = `/${segments.join('/')}`;
      const enabled = adminSections.find(section => section.href === path);
      let adminContent;
      const renderAdmin = content => {
        if (generation !== renderGeneration) return;
        if (adminContent) adminContent.innerHTML = content;
        else {
          showPage(adminWorkspace(path, content, { enabled: adminSections }));
          adminContent = main.querySelector('.admin-workspace__content');
          // Khung quản trị sống cùng lượt hiển thị này: đổi trang thì gỡ phím tắt và yêu cầu đang chờ.
          const chrome = new AbortController();
          chromeDisposers.push(() => chrome.abort());
          mountAdminChrome(main.querySelector('.admin-workspace'), { api, navigate, enabled: adminSections, signal: chrome.signal });
        }
      };
      if (state.user?.role !== "admin") {
        showPage(errorPage(message("admin.access")));
      } else if (id === 'studio-catalog' && segments.length === 5 && segments[2] === 'set' && ['edit', 'new'].includes(segments[4])) {
        const { mountDesigner } = await import('../pages/designer.js');
        if (generation !== renderGeneration) return;
        commitPage();
        document.body.classList.add('is-designing');
        routeController = mountDesigner(main, {
          catalogSetId: segments[3], newCatalogSet: segments[4] === 'new',
          // Loại thiệp admin chọn ở popup tạo mẫu (?type=), chỉ dùng khi mẫu chưa tồn tại.
          cardMode: new URLSearchParams(location.search).get('type'),
          user: state.user, api, navigate, toast, mountEditorHeader
        });
        await routeController.ready;
      } else if (segments.length > 2 || (id && !enabled && !['support', 'payments', 'journey'].includes(id))) {
        renderAdmin(errorPage(message('system.error.notFound')));
      } else if (id === 'journey') {
        const { mountAdminJourney } = await import('../pages/admin-journey.js');
        if (generation !== renderGeneration) return;
        renderAdmin('');
        routeController = mountAdminJourney(main.querySelector('.admin-workspace__content'), { api });
        await routeController.ready;
      } else if (enabled) {
        renderAdmin('');
        const controller = await enabled.mount(adminContent, { api, navigate, user: state.user, isCurrent: () => generation === renderGeneration });
        if (generation !== renderGeneration) controller?.dispose?.();
        else {
          routeController = controller;
          await controller?.ready;
        }
      } else {
        renderAdmin('');
        const { mountAdminDashboard } = await import('../pages/admin-dashboard.js');
        if (generation !== renderGeneration) return;
        routeController = mountAdminDashboard(adminContent, { api });
        await routeController.ready;
      }
    } else if (route === "about") {
      showPage(aboutPage());
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      void mountDesignSets(main, lifetime.signal).catch(() => { });
    }
    else if (route === "recover" || route === "verify-email") {
      const verify = route === "verify-email";
      let pending;
      if (verify) {
        const identity = await api.get("/auth/me");
        if (generation !== renderGeneration) return;
        const accountChanged = state.user?.id !== identity.user?.id;
        setUser(identity.user);
        if (accountChanged && !deferred) refreshNav();
        if (!state.user) ({ pending } = await api.get("/auth/verify-email/pending"));
      }
      if (generation !== renderGeneration) return;
      showPage(recoveryPage({ verify, pending, googleUnlinked: new URLSearchParams(location.search).get("google") === "unlinked" }));
      routeController = mountRecovery(main, {
        verify, pending, account: state.user?.id, onComplete: async user => {
          await finishAuthentication(user, message(verify ? "auth.verify.flash" : "auth.recovery.flash"));
        }
      });
      if (verify) focusAfterRender = main.querySelector(pending?.codeActive ? '[name="code"]' : 'h1');
    }
    else if (route === "login" || route === "register") {
      if (state.user && await finishAuthentication(state.user, null, { defaultTarget: null })) return;
      if (generation !== renderGeneration) return;
      const authQuery = new URLSearchParams(location.search);
      const oauthReason = authQuery.get("oauth");
      // Google/Zalo vừa xác thực một tài khoản chưa có trên Momevia: lấy hồ sơ tạm để chỉ hỏi phần đồng ý.
      const oauthPending = route === "register" && oauthReason === "consent"
        ? (await api.get("/auth/oauth/pending").catch(() => null))?.pending || null : null;
      if (generation !== renderGeneration) return;
      showPage(authPage(route, { oauthConsent: oauthReason === "consent" && !oauthPending, oauthPending,
        oauthError: oauthReason && oauthReason !== "consent" ? { reason: oauthReason, provider: authQuery.get("provider") } : null }));
      if (oauthPending) mountOAuthPending(main, {
        onComplete: user => finishAuthentication(user, message("auth.register.done")),
        onCancel: () => navigate("/register", { replace: true }),
      });
      else if (route === "register") mountRegistration(main);
      else mountAuthEntry(main);
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      void mountAuthShowcase(main, lifetime.signal).catch(() => { });
    } else if (route === "policies" && Object.hasOwn(legalPages, id)) {
      showPage(legalPage(id, { admin: state.user?.role === 'admin' }));
      const paymentStatus = main.querySelector('[data-policy-payment]');
      if (paymentStatus) {
        const lifetime = new AbortController();
        routeController = { dispose: () => lifetime.abort() };
        void api.get('/designs/card-plan/config', { signal: lifetime.signal, cache: 'no-store' }).then(config => {
          if (!lifetime.signal.aborted) setText(paymentStatus, message(`policies.payment.availability.${paymentAvailability(config)}`));
        }).catch(() => { /* Keep the order-page guidance when status is unavailable. */ });
      }
    } else showPage(errorPage(message("system.error.notFound")));
    const anchor = location.hash.slice(1);
    if (anchor)
      requestAnimationFrame(() => {
        if (generation === renderGeneration) scrollToPageAnchor();
      });
  } catch (error) {
    if (generation !== renderGeneration || error.name === "AbortError") return;
    if (error.status === 410 && /^\/g\/[^/]+\/?$/.test(location.pathname)) showClosedGift(error);
    else if (isModuleLoadError(error)) {
      // Thiếu chunk JS: tự tải lại một lần để lấy bản mới; vẫn lỗi thì hiện nút tải lại (link thường, không qua router).
      if (reloadAfterModuleError()) return;
      showPage(errorPage(message("system.error.moduleLoad"),
        `<a class="btn btn--dark" href="${e(location.pathname + location.search)}">${icon("rotate-ccw", 17)} ${text("system.error.reload")}</a>`));
    }
    else showPage(errorPage(errorCopy(error, message("system.error.unknown"))));
  } finally {
    if (generation === renderGeneration && committed) {
      if (deferred && resetScroll) window.scrollTo({ top: 0, behavior: 'instant' });
      if (focusAfterRender) focusAfterRender.focus();
      else if (deferred) main.focus({ preventScroll: true });
      finishTransition();
    }
  }
}
let sessionActivity;
function setUser(user) {
  if (state.user?.id !== user?.id) {
    sessionActivity?.abort();
    if (user?.id) {
      sessionActivity = new AbortController();
      trackSessionActivity(document, api, user.id, sessionActivity.signal);
    }
  }
  state.user = user;
}
let modalReturnFocus = null;
function closeModal() {
  disposeModal?.();
  disposeModal = null;
  const wasOpen = modal.hasChildNodes();
  modal.replaceChildren();
  document.body.classList.remove("no-scroll");
  modalIsolation.restore();
  if (wasOpen && modalReturnFocus?.isConnected) modalReturnFocus.focus();
  modalReturnFocus = null;
}
function openModal(content) {
  disposeModal?.();
  disposeModal = null;
  if (!modal.hasChildNodes()) modalReturnFocus = document.activeElement;
  modal.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><div class="dialog" role="dialog" aria-modal="true" tabindex="-1" ${attr("aria-label", "shell.dialog")}><button type="button" class="icon-button dialog-close" data-action="close-modal" ${attr("aria-label", "common.actions.close")}>${icon("close", 21)}</button>${content}</div></div>`;
  const heading = modal.querySelector('.dialog h2');
  if (heading) {
    heading.id ||= 'site-dialog-title';
    modal.querySelector('.dialog').setAttribute('aria-labelledby', heading.id);
  }
  document.body.classList.add("no-scroll");
  modalIsolation.activate();
  focusDialog(modal.querySelector('.dialog'));
}
function openSupport(report, { withdrawal = false, topic } = {}) {
  if (withdrawal && !requireLogin("/privacy-center")) return;
  const displayName = state.user?.name || "";
  const displayEmail = state.user?.email || "";
  const locked = Boolean(displayEmail && state.user?.emailVerified);
  openModal(`<div class="support-modal">
    <span class="eyebrow">${text('support.eyebrow')}</span>
    <h2>${text(report ? 'gift.player.report' : withdrawal ? 'privacyCenter.withdrawalTopic' : 'support.title')}</h2>
    <p>${text(withdrawal ? 'privacyCenter.withdrawalNotice' : 'support.intro')}</p>
    ${!report && !withdrawal ? `<button type="button" class="support-link" data-action="support-inbox">${text('support.inbox')}</button>` : ''}
    <form id="support-form" class="support-form">
      ${report ? `<input type="hidden" name="reportKind" value="${e(report.kind)}"/><input type="hidden" name="reportId" value="${e(report.id)}"/><input type="hidden" name="invite" value="${e(report.kind === "gift" ? new URLSearchParams(location.search).get("invite") || "" : "")}"/>` : ''}
      ${fieldMarkup(text('support.name'), inputMarkup({ name: 'name', required: true, maxlength: 60, value: displayName, placeholder: message('gift.reply.name') }))}
      ${fieldMarkup(text('support.email'), inputMarkup({ type: 'email', name: 'email', required: true, maxlength: 254,
        value: displayEmail, readonly: locked, placeholder: message('support.emailExample') }))}
      ${locked ? `<small>${text('support.lockedEmail')}</small>` : !state.user ? `<small>${text('support.guestEmailHint')}</small>` : ''}
      ${withdrawal ? '' : fieldMarkup(text('support.phone'), inputMarkup({ type: 'tel', name: 'phone', autocomplete: 'tel',
        inputmode: 'tel', maxlength: 32, placeholder: message('support.phoneExample') }))}
      ${withdrawal ? `<input type="hidden" name="topic" value="${withdrawalTopic}"/>` : report ? '<input type="hidden" name="topic" value="report"/>' : `<label class="field"><span>${text('support.topic.label')}</span>${selectMarkup({ name: 'topic', required: true }, `
        ${supportTopics.map(id => `<option value="${id}"${id === topic ? ' selected' : ''}>${text(topicKey(id))}</option>`).join('')}
      `)}</label>`}
      ${fieldMarkup(text('support.body'), textareaMarkup({ name: 'message', required: true, minlength: 15, maxlength: 2000, rows: 4,
        placeholder: message(withdrawal ? 'privacyCenter.withdrawalHint' : 'support.bodyHint') }))}
      ${withdrawal ? '' : contactFields()}
      <p role="alert" class="auth-inline-error" hidden></p>
      ${buttonMarkup({ type: 'submit', class: 'btn btn--dark btn--wide' }, `${text('support.send')} ${icon("send", 17)}`)}
    </form>
    <p class="support-note">${text('support.privacy')}</p>
  </div>`);
  const form = modal.querySelector('#support-form');
  form.dataset.accountId = state.user?.id || state.user?.sub || '';
  const dispose = withdrawal ? null : mountContact(form);
  disposeModal = () => {
    modal.querySelector('[data-support-edit]')?.click();
    dispose?.();
  };
}
function setAccountMenu(open, restoreFocus = false) {
  const menu = document.getElementById("account-menu");
  const trigger = header.querySelector('[data-action="account-menu"]');
  if (!menu || !trigger) return;
  menu.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  if (open) menu.querySelector('a,button')?.focus();
  else if (restoreFocus) trigger.focus();
}
function setMobileMenu(trigger, menu, open) {
  menu.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
  setAttr(trigger, "aria-label", message(open ? "shell.nav.closeMenu" : "shell.nav.openMenu"));
}
// Khi rời breakpoint menu thu gọn, đóng menu và chuyển focus về nav desktop.
const desktopNavigation = window.matchMedia("(min-width: 1000px)");
desktopNavigation.addEventListener("change", ({ matches }) => {
  if (!matches) return;
  const menu = document.getElementById("mobile-nav");
  const trigger = header.querySelector('[data-action="toggle-menu"]');
  if (!menu || !trigger || menu.hidden) return;
  const focusWasInside = menu.contains(document.activeElement);
  setMobileMenu(trigger, menu, false);
  if (focusWasInside) header.querySelector('.nav-links a[aria-current="page"], .nav-links a')?.focus();
});

async function copyText(trigger) {
  const { value } = trigger.dataset;
  try {
    await navigator.clipboard.writeText(value);
    toast(message("gift.share.copied"));
    return true;
  } catch {
    if (!trigger.isConnected) return;
    const instruction = message("gift.share.manualCopy");
    let input = trigger.closest("[data-copy-container]")?.querySelector("[data-copy-value]");
    if (!input) {
      openModal(`<h2>${text('gift.share.manualCopyTitle')}</h2><p>${text(instruction.key)}</p>${
        fieldMarkup(text('gift.share.manualCopyField'), inputMarkup({ 'data-copy-value': true, readonly: true, value }))
      }`);
      input = modal.querySelector("[data-copy-value]");
    } else {
      input.closest("[data-copy-fallback]")?.removeAttribute("hidden");
      toast(instruction, "error");
    }
    input.focus();
    input.select();
  }
}
// Đọc trạng thái thay đổi và view lazy-load tại thời điểm hành động, không chụp giá trị lúc khởi tạo.
const handleAction = createActionDispatcher(
  createShellActions({
    api,
    toast,
    navigate,
    openSupport,
    closeModal,
    setAccountMenu,
    setMobileMenu,
    header,
    getRouteController: () => routeController,
    clearRouteController: () => { routeController = null; },
    setUser,
  }),
  createStudioActions({
    api,
    render,
    navigate,
    openModal,
    modal,
    getRenderGeneration: () => renderGeneration,
    setDisposeModal: dispose => { disposeModal = dispose; },
    renderReplies: (...args) => renderReplies(...args),
    refreshStudio: (...types) => routeController?.refresh?.(...types) ?? render(),
    copyText,
  }),
);

document.addEventListener("click", async (event) => {
  if (event.target.closest('a.skip-link[href="#main"]') && skipToMain(event, main)) return;
  if (!event.target.closest('#account-menu, [data-action="account-menu"]')) setAccountMenu(false);
  const actionEl = event.target.closest("[data-action]");
  if (actionEl && !actionEl.disabled) {
    // Chỉ đóng khi bấm trực tiếp vào nền modal, không chặn biểu mẫu và liên kết bên trong.
    if (
      actionEl.classList.contains("modal-backdrop") &&
      event.target !== actionEl
    )
      return;
    event.preventDefault();
    try {
      await handleAction(actionEl.dataset.action, actionEl);
    } catch (error) {
      toast(errorCopy(error, message("system.error.action")), "error");
    }
    return;
  }
  const link = event.target.closest("a[data-link]");
  if (link) {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      link.target === "_blank"
    )
      return;
    event.preventDefault();
    const url = new URL(link.href);
    if (link.classList.contains("auth-back")) clearAuthReturn();
    navigate(url.pathname + url.search + url.hash);
  }
});
document.addEventListener("input", (event) => {
  if (event.target.dataset?.authApiInvalid && event.target.form?.matches('#register-form, #email-login-form'))
    clearAuthFieldError(event.target.form);
});
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (
    ![
      "demo-login-form",
      "email-login-form",
      "register-form",
      "admin-login-form",
      "support-form",
    ].includes(form.id)
  )
    return;
  event.preventDefault();
  const authEntry = form.id === "register-form" || form.id === "email-login-form";
  if ((authEntry || form.id === "support-form") && form.getAttribute("aria-busy") === "true") return;
  const submit = form.querySelector("[type=submit]");
  if (form.id === 'reply-form' && submit?.disabled) return;
  const inlineError = form.querySelector(".auth-inline-error");
  if (inlineError) {
    inlineError.hidden = true;
    inlineError.textContent = "";
  }
  if (authEntry) {
    clearAuthFieldError(form);
    const help = form.querySelector('[data-existing-account]');
    if (help) help.hidden = true;
  }
  if (form.id === "register-form" && !validateRegistrationForm(form)) return;
  if (submit) submit.disabled = true;
  if (form.id === "register-form") setRegistrationPending(form, true);
  else if (authEntry) setAuthPending(form, true);
  else if (form.id === "support-form") form.setAttribute("aria-busy", "true");
  try {
    const data = Object.fromEntries(new FormData(form));
    if (authEntry) {
      const endpoint =
        form.id === "register-form" ? "/auth/register" : "/auth/login";
      if (form.id === "register-form") {
        data.consent = registrationConsent(form.querySelector('#auth-terms').checked,
          form.querySelector('#auth-privacy').checked);
      }
      const result = await api.post(endpoint, data);
      if (!form.isConnected || !/^\/(login|register)\/?$/.test(location.pathname)) return;
      if (result.status === "verification_required") {
        setUser(null);
        navigate("/verify-email", { replace: true });
        return;
      }
      await finishAuthentication(result.user,
        form.id === "register-form"
          ? message("auth.register.done")
          : message("auth.login.done"),
      );
    } else if (form.id === "demo-login-form") {
      let deviceId = crypto.randomUUID();
      try {
        deviceId = localStorage.getItem("momevia-demo-device") || deviceId;
        localStorage.setItem("momevia-demo-device", deviceId);
      } catch { /* A demo session can start without a persistent device ID. */ }
      const result = await api.post("/auth/demo", {
        name: data.name,
        deviceId,
      });
      closeModal();
      await finishAuthentication(result.user, message('auth.demo.greeting', { name: result.user.name }));
    } else if (form.id === "admin-login-form") {
      const result = await api.post("/auth/demo-admin", { code: data.code });
      setUser(result.user);
      toast(message("auth.demo.admin"));
      navigate("/admin");
    } else if (form.id === "support-form") {
      const submittingUser = state.user;
      const email = data.email.trim().toLowerCase();
      const phone = contactPhone(data.phone);
      if (phone === null) {
        form.elements.phone.focus();
        form.elements.phone.setAttribute('aria-invalid', 'true');
        form.elements.phone.addEventListener('input', () => {
          form.elements.phone.removeAttribute('aria-invalid');
          inlineError.hidden = true;
        }, { once: true });
        throw new Error(t('errors.support.phone'));
      }
      const options = await api.get('/support/contact-options', { cache: 'no-store' });
      if (!form.isConnected || state.user !== submittingUser) return;
      if (!await confirmContact(form, email, submittingUser, options, phone)) return;
      if (!form.isConnected || state.user !== submittingUser) return;
      const payload = await contactData(form, data);
      if (!form.isConnected || state.user !== submittingUser) return;
      const result = await api.post("/support/requests", { ...payload, accountId: form.dataset.accountId || null,
        topic: topicForRequest(data.topic), confirmedEmail: email, allowWithoutMail: !options.automaticReceipts });
      if (!form.isConnected || state.user !== submittingUser) return;
      if (data.topic === withdrawalTopic) {
        void routeController?.refreshPrivacyRequests?.();
      }
      openModal(`<div class="support-modal support-success">
        <span class="support-success__icon">${icon("check-circle", 38)}</span>
        <h2>${text('support.success.title')}</h2>
        <p>${text(data.topic === withdrawalTopic ? 'privacyCenter.withdrawalReceived' : 'support.success.keepCode')}</p>
        <div class="support-success__code"><strong>${e(result.ticket.code)}</strong>
          <button type="button" data-action="copy-link" data-value="${e(result.ticket.code)}" ${attr('aria-label', 'support.success.copyCode')}>${icon("copy", 18)} ${text('gift.share.copy')}</button></div>
        ${receiptMarkup(result.ticket.receipt, email)}
        <p class="support-note">${text(!options.emailEnabled && !submittingUser ? 'support.success.manual' : 'support.success.note')}</p>
        <button type="button" class="support-link" data-action="support-inbox">${text('support.inbox')}</button>
      </div>`);
    }
  } catch (error) {
    if (authEntry && !form.isConnected) return;
    if (authEntry && showAuthFieldError(form, authErrorField(error), errorCopy(error, message("system.error.submit")))) return;
    if (form.id === "register-form" && error.status === 409) form.querySelector('[data-existing-account]').hidden = false;
    if (inlineError) {
      setText(inlineError, errorCopy(error, message("system.error.submit")));
      inlineError.hidden = false;
      if (authEntry && form.isConnected) inlineError.focus({ preventScroll: true });
      inlineError.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
    } else toast(errorCopy(error, message("system.error.request")), "error");
  } finally {
    if (form.id === "register-form") setRegistrationPending(form, false);
    else if (authEntry) setAuthPending(form, false);
    else if (submit) submit.disabled = false;
    if (form.id === "support-form") form.removeAttribute("aria-busy");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented) return;
  if (event.key === 'Escape' && event.target.closest?.(':is(.app-select:open)')) return;
  if (!modal.hasChildNodes()) {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    const account = document.getElementById('account-menu');
    if (account && !account.hidden) return setAccountMenu(false, true);
    const menu = document.getElementById("mobile-nav");
    if (menu && !menu.hidden) {
      const trigger = header.querySelector('[data-action="toggle-menu"]');
      setMobileMenu(trigger, menu, false);
      trigger.focus();
    }
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    const editEmail = modal.querySelector('[data-support-edit]');
    if (editEmail) return editEmail.click();
    closeModal();
  }
  trapDialogTab(modal.querySelector('.dialog'), event);
});
window.addEventListener("popstate", (event) => {
  if (restoringHistory) {
    restoringHistory = false;
    const resume = resumeHistory;
    resumeHistory = null;
    resume?.();
    return;
  }
  const targetIndex = event.state?.momeviaIndex;
  const delta = targetIndex - historyIndex;
  const destination = location.pathname + location.search + location.hash;
  const withinPage = sameDocument(activeUrl, destination);
  if (!withinPage && routeController?.beforeLeave && !routeController.beforeLeave(() => {
    // Lưu có thể hoàn tất trước khi trình duyệt đưa lịch sử về vị trí của trình sửa.
    if (restoringHistory) resumeHistory = () => history.go(delta);
    else if (Number.isInteger(delta) && delta) history.go(delta);
    else navigate(destination);
  }, location.pathname)) {
    if (Number.isInteger(targetIndex) && targetIndex !== historyIndex) {
      restoringHistory = true;
      history.go(historyIndex - targetIndex);
    } else history.pushState({ momeviaIndex: historyIndex }, "", activeUrl);
    return;
  }
  const previous = new URL(activeUrl, location.origin);
  historyIndex = Number.isInteger(targetIndex) ? targetIndex : historyIndex;
  activeUrl = location.pathname + location.search + location.hash;
  closeNavigationMenus();
  if (withinPage) return;
  render({ transition: canTransitionPage(previous.pathname) && canTransitionPage(location.pathname), leaveConfirmed: true });
});
function loadOnce(load) {
  let pending;
  return () => pending ??= load().catch(error => {
    pending = null;
    throw error;
  });
}
const loadIdentity = loadOnce(async () => setUser((await api.get("/auth/me")).user));
const loadProviders = loadOnce(async () => { state.providers = await api.get("/auth/providers"); });
function loadPageData(route) {
  const identity = loadIdentity();
  const loads = [identity];
  if (["login", "register", "recover", "verify-email", "studio"].includes(route)) loads.push(loadProviders());
  return Promise.allSettled(loads);
}
await initializeLocale();
render();
