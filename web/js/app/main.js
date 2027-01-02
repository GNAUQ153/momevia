import { createAdminSections } from './admin-sections.js';
import { mountReaderRoute } from './reader-route.js';
import { selectMarkup } from '../ui/select.js';
import { buttonMarkup, fieldMarkup, inputMarkup, textareaMarkup } from '../ui/controls.js';
import { createActionDispatcher } from './action-dispatcher.js';
import { trackSiteVisit, trackVisit } from '../features/analytics/journey.js';
import { mountAuthEntry, setAuthPending } from '../features/auth/entry.js';
import { mountAuthShowcase } from '../features/auth/showcase.js';
import { authErrorField, clearAuthFieldError, showAuthFieldError } from '../features/auth/field-error.js';
import { registrationConsent } from '../shared/registration-consent.js';
import { mountRegistration, validateRegistrationForm, setRegistrationPending } from '../features/auth/registration.js';
import { mountOAuthPending } from '../features/auth/oauth-pending.js';
import { createShellActions } from './shell-actions.js';
import { createStudioActions } from './studio-actions.js';
import { mountCreateDialog, templateRedirect } from '../ui/create-dialog.js';
import { api, errorCopy, escapeHtml as e } from "../core/api.js";
import { trackSessionActivity } from '../core/session-activity.js';
import { mountCoverLoading } from '../core/cover-loading.js';
import { isModuleLoadError, reloadAfterModuleError } from '../core/module-load.js';
import { ensureFullStyles } from '../core/client-styles.js';
import { attr, currentLocale, initializeLocale, message, onLocaleChange, preferLocale, preferredLocale, selectLocale, setAttr, setText, t, text } from "../core/i18n.js";
import { cancelGuestReturn, clearAuthReturn, rememberAuthReturn, takeAuthReturn } from "../core/auth-return.js";
import { scrollBehavior } from "../core/motion.js";
import { canTransitionPage, createPageTransition, sameDocument } from '../core/page-transition.js';
import { icon } from "../ui/icons.js";
import { legalPages, legalPage, paymentAvailability } from "../pages/policies.js";
import { supportTopics, topicForRequest, topicKey } from "../features/support/topics.js";
import { confirmContact, contactData, contactFields, mountContact, receiptMarkup } from '../features/support/contact.js';
import { contactPhone } from '../shared/support-context.js';
import { withdrawalTopic } from "../shared/privacy-requests.js";
import { canonicalSeoPath, isFilteredExplore, legacyAliasTarget, localizedSeoPath, matchPageRoute, seoAlternates, seoPage,
  PRIVATE_GIFT_PREFIX, PRIVATE_GIFT_ROBOTS } from '../shared/seo-routes.js';
import { seoMetadata } from '../shared/seo-meta.js';
import { state } from "../core/state.js";
import { createToast } from "../ui/feedback.js";
import { focusDialog, trapDialogTab } from "../ui/dialog-focus.js";
import { createModalIsolation, skipToMain } from '../ui/accessibility.js';
import { mountBackToTop } from '../ui/back-to-top.js';
import { createLayout } from "../ui/layout.js";
import { createHomeViews } from "../pages/home.js";
import { mountMarketingMotion } from "../features/marketing/scene-motion.js";
import { mountSeasonTheme, seasonDateEvent } from '../features/marketing/season-theme.js';
import { mountColorMode } from '../core/color-mode.js';
import { mountOccasionCards } from '../features/marketing/occasion-cards.js';
import { mountOccasions } from '../features/marketing/occasions.js';
import { mountHomeSale } from '../features/marketing/home-sale.js';
import { mountHomeInteractive } from '../features/marketing/home-interactive.js';
import { mountHomeChoices } from "../features/marketing/home-choices.js";
import { cardTypePage, mountInitialExploreCatalog, mountDesignSets } from "../pages/design-sets.js";
import { exploreShell, renderNotFound } from '../shared/marketing/public-markup.js';
import { articlePage, occasionPage } from '../shared/marketing/occasion-markup.js';
import { createSystemViews } from "../pages/system.js";

// Tạo thiệp ngay / Tạo thiết kế mới / Dùng bộ này: mở popup chọn loại thiệp thay vì chuyển trang.
// Admin bấm Tạo mẫu/Tạo thiệp: popup hỏi loại rồi vào Studio mẫu (Xuất bản mẫu) thay vì tạo thiệp để gửi.
mountCreateDialog(document, { isAdmin: () => state.user?.role === 'admin' });
const main = document.getElementById("main");
const pageTransition = createPageTransition(main);
mountCoverLoading(main);
mountColorMode();
mountSeasonTheme(document);
// Nền Tết ở Trang chủ, Khám phá, Giới thiệu, Đăng nhập, Đăng ký, trang tổng quan Studio và các trang theo dịp/bài viết SEO
// chỉ bật trong khung Tết (data-tet-home, xem shared/marketing/tet-theme.js). Trang con của Studio (/studio/...) dùng khung
// .section nên chưa bật, tránh đổi nền nội dung.
const tetPublicPage = pathname => {
  if (!document.documentElement.hasAttribute('data-tet-home')) return false;
  const editorial = seoPage(pathname);
  return /^\/(?:explore|about|studio|login|register)?\/?$/.test(pathname) || Boolean(editorial?.style || editorial?.article);
};
// Qua nửa đêm hết khung Tết thì trang đang mở cũng đổi nền luôn, không cần tải lại.
window.addEventListener(seasonDateEvent, () => {
  if (document.body.classList.contains('is-designing')) return;
  document.body.classList.toggle('is-tet-public', tetPublicPage(location.pathname));
});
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
const { home, aboutPage } = createHomeViews();
const { refreshNav, mountEditorHeader } = createLayout({
  state, header, footer,
  loadExplorePreview: () => import('../features/card-studio/preview.js'),
});
async function mountFeaturedDesignSets(host, location, signal, homeCatalog) {
  if (!host || signal.aborted) return;
  // Explore always needs both lists. Only their final order depends on placements.
  const explore = location === 'explore';
  const sets = explore && api.get('/designs/studio-catalog?kind=set', { signal }).catch(() => null);
  const topics = explore && api.get('/designs/studio-catalog?kind=topic', { signal }).catch(() => null);
  const { placements } = await api.get(`/designs/studio-featured?location=${location}`, { signal }).catch(() => ({ placements: [] }));
  if (signal.aborted || (location === 'home' && !placements.length)) return;
  const viewer = state.user;
  const sender = explore && viewer?.role === 'sender';
  const features = sender ? api.get('/designs/creator/features', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
  }) : null;
  return mountDesignSets(host, signal, {
    loadSets: explore ? () => sets : async () =>
      (await homeCatalog) ?? api.get('/designs/studio-catalog?kind=set', { signal }),
    loadTopics: explore ? () => topics : undefined,
    discovery: location === 'explore' ? {
      ready: creatorFlags(features), api: creatorApi(viewer), user: viewer, navigate, requireLogin,
    } : null,
    featuredOnly: location === 'home',
    creatorEntry: sender ? creatorAccess(viewer, { signal, features }).catch(() => null) : null,
    // Admin không có Studio nên không hiện mục Thiệp đang chỉnh sửa (link Xem tất cả dẫn vào Studio).
    showDrafts: location === 'explore' && Boolean(state.user) && state.user.role !== 'admin',
    onUrlChange: location === 'explore' ? updateExploreUrl : undefined,
    featuredIds: placements.map(row => row.setId),
    featuredGroups: Object.fromEntries(placements.map(row => [row.setId, row.groupName])),
  });
}
let successPage, renderReplies, dashboard, studioCreatorActions, studioDrafts, studioGifts, studioPlans, studioTrash, mountStudioSpace, giftViewsLoad;
function loadGiftViews() {
  return giftViewsLoad ??= Promise.all([import('../pages/gifts.js'), import('../features/studio/studio-space.js')]).then(([gifts, studio]) => {
    ({ successPage, renderReplies, dashboard, studioCreatorActions, studioDrafts, studioGifts, studioPlans, studioTrash } = gifts.createGiftViews(viewContext)); ({ mountStudioSpace } = studio);
  }).catch(error => { giftViewsLoad = null; throw error; });
}
const adminSections = createAdminSections({ setUser, render });
function creatorApi(user) {
  return {
    async get(path, options) {
      const data = await api.get(path, options);
      if (data.viewerId !== (user?.id ?? null)) throw new Error(t('errors.forbidden'));
      return data;
    },
    post: (path, body, options) => api.post(path, { ...body, expectedOwnerId: user.id }, options),
  };
}
async function creatorAccess(user, { signal, features } = {}) {
  const timeout = AbortSignal.timeout(4000);
  const options = { signal: signal ? AbortSignal.any([signal, timeout]) : timeout };
  const flags = await (features ?? api.get('/designs/creator/features', options));
  if (user?.role !== 'sender' || (!flags.profiles && !flags.assets)) return { flags };
  return creatorApi(user).get('/designs/creator/me', options);
}
async function creatorLibrary(user) {
  const client = creatorApi(user);
  try {
    const { flags, canUsePersonalAssets } = await creatorAccess(user);
    if (!flags.assets && !flags.publish) return null;
    return { ...client, personal: canUsePersonalAssets === true, community: flags.publish,
      access: options => creatorAccess(user, options) };
  } catch { /* Library downtime must not prevent opening a personal draft. */ }
  return null;
}
async function creatorFlags(features) {
  const timeout = AbortSignal.timeout(2500);
  if (!features) return api.get('/designs/creator/features', { signal: timeout }).catch(() => ({}));
  // Discovery may time out while the Sender entry still needs the same request.
  return new Promise(resolve => {
    const fallback = () => resolve({});
    timeout.addEventListener('abort', fallback, { once: true });
    features.then(resolve, fallback).finally(() => timeout.removeEventListener('abort', fallback));
  });
}
let adminWorkspace, mountAdminChrome, selectAdminDestination, refreshAdminBadges, roleViewsLoad, adminChrome;
function loadRoleViews() {
  return roleViewsLoad ??= import('../pages/admin/admin-workspace.js').then(workspace => {
    ({ adminWorkspace, mountAdminChrome, selectAdminDestination, refreshAdminBadges } = workspace);
  }).catch(error => { roleViewsLoad = null; throw error; });
}
let authPage, recoveryPage, providerOptions, mountRecovery, authViewsLoad;
function loadAuthViews() {
  return authViewsLoad ??= Promise.all([import('../pages/auth.js'), import('../features/auth/recovery.js')])
    .then(([auth, recovery]) => {
      ({ authPage, recoveryPage, providerOptions } = auth.createAuthViews(viewContext));
      ({ mountRecovery } = recovery);
    }).catch(error => { authViewsLoad = null; throw error; });
}
const { errorPage, loadingPage } = createSystemViews(viewContext);
const readerEntry = PRIVATE_GIFT_PREFIX.test(location.pathname) ? location.pathname : null;

function updatePageMetadata() {
  const { pathname, search } = location;
  for (const tag of document.head.querySelectorAll('[data-seo-head], meta[name="description"]')) tag.remove();
  if (readerEntry && readerEntry !== pathname) {
    // These tags came from the original reader response and only apply there.
    for (const tag of document.head.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')) tag.remove();
  }
  const query = new URLSearchParams(search);
  if (readerEntry === pathname && (query.has('invite') || query.has('r'))) document.head.querySelector('meta[property="og:url"]')?.remove();
  const seo = seoMetadata(pathname, { filtered: isFilteredExplore(pathname, query),
    locale: currentLocale(), translate: t });
  if (seo) {
    document.title = seo.title;
    document.head.insertAdjacentHTML('beforeend', seo.html);
    return;
  }
  const [route, id] = pathname.split("/").filter(Boolean);
  const kind = matchPageRoute(pathname);
  const robots = PRIVATE_GIFT_PREFIX.test(pathname) ? PRIVATE_GIFT_ROBOTS
    : kind === 'utility' || kind === 'not-found' ? 'noindex' : '';
  if (robots) {
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = robots;
    tag.dataset.seoHead = '';
    document.head.append(tag);
  }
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
    || { support: 'admin.workspace.support', journey: 'journey.title', community: 'creator.review' }[id]);
  const page = adminTitle ? t(adminTitle) : key ? t(`shell.pages.${key}`) : route === "policies" ? legalPages[id]?.title : null;
  document.title = kind === 'not-found' ? t('system.error.notFound')
    : page ? t("shell.meta.routeTitle", { page }) : 'Momevia';
  const description = document.createElement('meta');
  description.name = 'description';
  description.content = t('shell.meta.description');
  document.head.append(description);
}
onLocaleChange(updatePageMetadata);

function syncExploreIntro() {
  const cardType = new URLSearchParams(location.search).get('cardType');
  const filtered = cardType === 'greeting' || cardType === 'invitation';
  const header = main.querySelector('.design-sets-page__header');
  if (!header) return;
  header.classList.toggle('design-sets-page__header--filtered', filtered);
  setText(header.querySelector('h1'), filtered ? message(`shell.nav.exploreMenu.${cardType}`) : message('designSets.title'));
}

function updateExploreUrl({ cardTypeChanged } = {}) {
  syncExploreIntro();
  activeUrl = location.pathname + location.search + location.hash;
  updatePageMetadata();
  if (cardTypeChanged) refreshNav();
}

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
  // Admin không có Studio: đăng nhập xong vào thẳng Quản trị.
  const target = intent?.path || (defaultTarget === '/studio' && user.role === 'admin' ? '/admin' : defaultTarget);
  navigate(target, { replace: true, guest: intent?.guest });
  return true;
}
function mountHome() {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const disposeMarketingMotion = mountMarketingMotion(main, { signal });
  const identity = loadIdentity().catch(() => {});
  const disposeChoices = mountHomeChoices(main, { ready: identity, isAdmin: () => state.user?.role === 'admin' });
  mountOccasions(main, signal);
  void mountHomeSale(main, api, signal);
  const drum = main.querySelector('.tet-hero__drum');
  const heroReady = drum?.decode?.().catch(() => {}) ?? Promise.resolve();
  const catalog = api.get('/designs/studio-catalog?kind=set', { signal }).catch(() => null);
  mountHomeInteractive(main, signal, catalog);
  const tetCollection = main.querySelector('[data-tet-collection]');
  void import('../features/marketing/tet-collection.js')
    .then(({ mountTetCollection }) => mountTetCollection(tetCollection, catalog, signal))
    .catch(() => {
      if (!signal.aborted && tetCollection?.hidden) tetCollection.remove();
    });
  const heroProduct = main.querySelector('[data-tet-hero-product]');
  void Promise.all([catalog, heroReady]).then(async ([result]) => {
    const template = result?.sets?.find(set => set.id === '60a4e904-6d3f-4e25-9e3b-0805407fe943' && set.definition?.authored);
    if (signal.aborted || !heroProduct || !template) return;
    const { mountTetHeroProduct } = await import('../features/marketing/tet-hero.js');
    if (!signal.aborted) await mountTetHeroProduct(heroProduct, template, signal);
  }).catch(() => {});
  mountOccasionCards(main, signal, catalog, { editCatalog: identity.then(() => state.user?.role === 'admin') });
  void mountFeaturedDesignSets(main.querySelector('[data-home-featured]'), 'home', signal, catalog);
  void identity.then(() => {
    if (state.user && !signal.aborted && location.pathname === '/') refreshNav();
  });
  return {
    dispose() {
      lifetime.abort();
      disposeMarketingMotion();
      disposeChoices();
    }
  };
}
async function render({ transition = false, resetScroll = false, leaveConfirmed = false, openingNames, inboxIntent } = {}) {
  const canonical = canonicalSeoPath(location.pathname);
  if (canonical && canonical !== location.pathname) {
    activeUrl = canonical + location.search + location.hash;
    history.replaceState(history.state, '', activeUrl);
  }
  const isHome = location.pathname === '/';
  const isAuth = /^\/(login|register|recover|verify-email)\/?$/.test(location.pathname);
  if (!isHome) loadAppFonts();
  const generation = ++renderGeneration;
  // Trang SEO cố định ngôn ngữ mà không ghi đè lựa chọn của người dùng; rời trang đó thì về lại ngôn ngữ đã chọn.
  const pinnedLocale = seoPage(location.pathname)?.locale;
  const routeLocale = pinnedLocale ?? preferredLocale();
  if (currentLocale() !== routeLocale) {
    const localized = await selectLocale(routeLocale, { persist: false, isCurrent: () => generation === renderGeneration });
    if (generation !== renderGeneration) return;
    if (!localized && pinnedLocale) {
      // The explicit URL still serves its localized HTML if the client dictionary is unavailable.
      location.reload();
      return;
    }
  }
  const keepAdmin = state.user?.role === 'admin' && adminChrome?.userId === state.user.id &&
    adminChrome.root.isConnected && /^\/admin(?:\/[a-z0-9-]+)?\/?$/.test(location.pathname) ? adminChrome : null;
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
    if (!keepAdmin) {
      adminChrome?.life.abort();
      adminChrome = null;
    }
    updatePageMetadata();
    if (keepAdmin) return;
    updatePageType(isHome);
    document.body.classList.remove('is-designing', 'is-playing-gift');
    document.body.classList.toggle('is-home', isHome);
    document.body.classList.toggle('is-tet-public', tetPublicPage(location.pathname));
    document.body.classList.toggle('is-about', /^\/about\/?$/.test(location.pathname));
    document.body.classList.toggle('is-auth', isAuth);
    document.body.classList.toggle("is-auth-entry", /^\/(login|register)\/?$/.test(location.pathname));
    document.documentElement.classList.toggle('m-enter', isHome);
    const announcement = document.getElementById('announcement');
    announcement.hidden = location.pathname.startsWith('/g/');
    const tetHome = document.documentElement.hasAttribute('data-tet-home');
    setText(announcement, message(tetHome && isHome ? 'home.tet.announcement' : tetHome ? 'shell.announcementTet' : 'shell.announcement'));
    refreshNav();
  }
  function showPage(html) {
    if (generation !== renderGeneration) return;
    commitPage();
    delete main.dataset.seoPage;
    main.innerHTML = html;
  }
  function showPublicPage(key, markup) {
    commitPage();
    if (main.dataset.seoPage !== key) main.innerHTML = markup();
    delete main.dataset.seoPage;
    if (key === 'explore') main.querySelector('[data-explore-content]')?.setAttribute('aria-busy', 'true');
  }
  function replaceAdminPanel(content) {
    const panel = document.createElement('div');
    panel.className = 'admin-workspace__content';
    panel.innerHTML = content;
    keepAdmin.root.querySelector('.admin-workspace__content').replaceWith(panel);
    return panel;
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
    if (keepAdmin) {
      selectAdminDestination(keepAdmin.root, location.pathname.replace(/\/+$/, ''));
      replaceAdminPanel(loadingPage());
      keepAdmin.badges?.abort();
    } else if (!seoPage(location.pathname) && !main.dataset.seoPage) main.innerHTML = loadingPage();
  }
  try {
    if (matchPageRoute(location.pathname) === 'not-found') {
      showPage(renderNotFound(text));
      return;
    }
    // Link mẫu/tạo từ mẫu Canvas cũ (đã gỡ): đổi URL ngay trong lần render này, không lồng thêm lần render khác.
    // Kho mẫu, Yêu thích, Creator và Bảng giá theo mẫu đã gỡ: link cũ về trang Khám phá (bộ thiết kế).
    const legacy = legacyAliasTarget(location.pathname);
    if (legacy) {
      history.replaceState(history.state, "", legacy);
      activeUrl = location.pathname + location.search + location.hash;
      updatePageMetadata();
    }
    if (/^\/admin\/?$/.test(location.pathname) && location.hash === '#admin-support') {
      history.replaceState(history.state, '', `/admin/support${location.search}#admin-support`);
      activeUrl = location.pathname + location.search + location.hash;
      if (keepAdmin) selectAdminDestination(keepAdmin.root, '/admin/support');
      updatePageMetadata();
    }
    if (/^\/community\/?$/.test(location.pathname)) {
      const query = new URLSearchParams(location.search);
      query.set('source', 'community');
      if (query.has('mode')) query.set('cardType', query.get('mode'));
      if (query.has('offset')) query.set('page', String(1 + Math.floor(Number(query.get('offset')) / 9)));
      for (const key of ['mode', 'offset', 'from']) query.delete(key);
      history.replaceState(history.state, '', '/explore?' + query);
      activeUrl = location.pathname + location.search;
      updatePageMetadata();
    }
    const segments = location.pathname.split("/").filter(Boolean);
    const [route, id] = segments;
    const editorial = seoPage(location.pathname);
    if (!isAuth && !(route === 'studio' && new URLSearchParams(location.search).get('login') === 'success')) cancelGuestReturn();
    if (!route || ['explore', 'template', 'create', 'design'].includes(route)) trackVisit();
    trackSiteVisit(route);
    if (!route) showPublicPage('home', home);
    else if (route === 'explore') {
      showPublicPage('explore', () => exploreShell(text));
      syncExploreIntro();
    }
    else if (route === 'about') showPublicPage('about', aboutPage);
    else if (editorial?.style) showPublicPage(editorial.key, () => occasionPage(editorial, text, t));
    else if (editorial?.article) showPublicPage(editorial.key, () => articlePage(editorial, text, t));
    await ensureFullStyles({ reader: route === 'g' && Boolean(id), home: !route }); if (generation !== renderGeneration) return;
    if (route === 'admin') { await loadRoleViews(); if (generation !== renderGeneration) return; }
    if (['studio', 'success'].includes(route)) { await loadGiftViews(); if (generation !== renderGeneration) return; }
    if (['login', 'register', 'recover', 'verify-email'].includes(route)) { await loadAuthViews(); if (generation !== renderGeneration) return; }
    const loginProviders = route === 'login' ? loadProviders().then(() => null, error => error) : null;
    if (route && route !== "g") {
      const results = await loadPageData(route);
      if (generation !== renderGeneration) return;
      if (!deferred && !keepAdmin) refreshNav();
      const failure = results.find(result => result.status === "rejected");
      if (failure) toast(failure.reason.message, "error");
    }
    if (!route) {
      commitPage();
      routeController = mountHome();
    }
    else if ((route === 'community' && id === 'works' && segments.length === 3) ||
        (route === 'authors' && segments.length === 2)) {
      const { mountCommunity } = await import('../features/creator/community.js');
      if (generation !== renderGeneration) return;
      const life = new AbortController();
      showPage('<div data-community></div>');
      routeController = { dispose: () => life.abort() };
      const user = state.user;
      await mountCommunity(main.querySelector('[data-community]'), {
        api: creatorApi(user), user, navigate, signal: life.signal, requireLogin,
        handle: route === 'authors' ? id : null, id: segments[2] || null,
      });
    }
    else if (route === "explore") {
      // Both sources share Explore. Creator cards keep their reviewed version and ownership checks.
      // Gắn routeController sau showPage: commitPage huỷ controller cũ, nếu gắn trước thì bản xem trước bị huỷ ngay.
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      const explore = main.querySelector('[data-explore-root]');
      mountInitialExploreCatalog(explore, lifetime.signal, updateExploreUrl);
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
      // Admin không tạo thiệp để gửi: link tạo thiệp có sẵn loại mở Studio mẫu.
      // Bản nháp khách vừa đăng nhập để giữ lại (history.state.guest) vẫn được lưu như thường.
      const template = id === 'new' && state.user?.role === 'admin' && !history.state?.guest
        ? templateRedirect(location.search) : null;
      if (template) {
        navigate(template, { replace: true });
        return;
      }
      const designer = import("../pages/designer.js");
      const catalogLife = new AbortController();
      chromeDisposers.push(() => catalogLife.abort());
      const catalogs = new Map(['set', 'resource', 'topic', 'sticker'].map(kind => [
        kind, api.get('/designs/studio-catalog?kind=' + kind, { signal: catalogLife.signal }).catch(() => null),
      ]));
      const { mountDesigner } = await designer;
      if (generation !== renderGeneration) return;
      document.body.classList.add("is-designing");
      const selectedSet = id === "new" ? search.get("selectedSet") : null;
      const designUser = state.user;
      routeController = mountDesigner(main, {
        id: route === "design" && id !== "new" ? id : null,
        cardSet: selectedSet,
        catalogs,
        creatorLibrary: designUser?.role === 'sender' ? creatorLibrary(designUser) : null,
        creator: designUser?.role === 'sender' ? { api: creatorApi(designUser), access: options => creatorAccess(designUser, options) } : null,
        inboxIntent: id === 'new' && state.user ? inboxIntent : null,
        guestIntent: id === "new" ? history.state?.guest : null,
        authenticateGuest: (path, intent, entry) => {
          rememberAuthReturn(path, intent);
          navigate(entry === 'register' ? '/register' : '/login');
        },
        // Loại thiệp chỉ lấy từ ?type=; thiếu thì Studio hỏi người dùng trước khi tạo.
        cardMode: search.get("type"),
        user: designUser,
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
      const mounted = await mountReaderRoute({
        id, main, modal, isCurrent: () => generation === renderGeneration,
        showClosedGift, render, openModal, navigate,
        // Admin mở thiệp để kiểm tra: chỉ xem, không gửi phản hồi thay người nhận.
        isAdmin: () => loadIdentity().then(() => state.user?.role === 'admin', () => false),
        setController: controller => { routeController = controller; },
        setModalDisposer: dispose => { disposeModal = dispose; },
      });
      if (!mounted) return;
    } else if (route === "success" && id) {
      if (!requireLogin(location.pathname)) return;
      const result = await api.get(`/gifts/gifts/mine/${encodeURIComponent(id)}`);
      if (generation !== renderGeneration) return;
      main.innerHTML = successPage(result.gift, history.state?.inboxDelivery);
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      if (main.querySelector('.share-menu')) {
        void import('../features/gifts/share-menu.js')
          .then(({ mountShareMenus }) => { if (!lifetime.signal.aborted) mountShareMenus(main, lifetime.signal); })
          .catch(() => {});
      }
      const story = main.querySelector('[data-action="story-share"]');
      if (story && navigator.share && navigator.canShare) {
        void import('../features/gifts/social-share.js')
          .then(({ prepareStory }) => prepareStory(story, api, lifetime.signal))
          .catch(() => { story.hidden = false; }); // The button can still render on demand.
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
      showPage(sessionPage({ admin: state.user?.role === 'admin' }));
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
    } else if (route === 'studio' && state.user?.role === 'admin'
      && !(segments.length === 1 && new URLSearchParams(location.search).get('login') === 'success')) {
      // Admin không có Studio (/studio và các trang con): chuyển về Quản trị.
      return navigate('/admin', { replace: true });
    } else if (route === 'studio' && id === 'creator' && segments[2] === 'statement' && segments.length === 3) {
      if (!requireLogin(location.pathname)) return;
      const flags = await creatorFlags();
      if (generation !== renderGeneration) return;
      if (!flags.simulation || state.user.role !== 'sender') return navigate('/studio', { replace: true });
      const { mountStatement } = await import('../features/creator/market.js');
      if (generation !== renderGeneration) return;
      showPage('<div data-statement></div>');
      const life = new AbortController();
      routeController = { dispose: () => life.abort() };
      await mountStatement(main.querySelector('[data-statement]'), { api: creatorApi(state.user), signal: life.signal, navigate });
    } else if (route === 'studio' && id === 'creator' && (segments.length === 2 || (segments.length === 3 && segments[2] === 'works'))) {
      if (!requireLogin(location.pathname)) return;
      const flags = await creatorFlags();
      if (generation !== renderGeneration) return;
      if (!flags.profiles || state.user.role !== 'sender') return navigate('/studio', { replace: true });
      const mountCreator = segments[2] === 'works' && flags.assets
        ? (await import('../features/creator/works.js')).mountWorks
        : (await import('../features/creator/profile.js')).mountCreator;
      if (generation !== renderGeneration) return;
      const life = new AbortController();
      chromeDisposers.push(() => life.abort());
      showPage('<div data-creator-root></div>');
      await mountCreator(main.querySelector('[data-creator-root]'), { api: creatorApi(state.user), user: state.user, navigate, signal: life.signal });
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
        if (state.user.role === 'admin') return navigate('/admin', { replace: true });
        const studioUser = state.user;
        if (generation !== renderGeneration) return;
        // Admin không mua gói nên Studio không hiện dải sale.
        const buyer = studioUser.role !== 'admin';
        main.innerHTML = dashboard(false, false, { sale: buyer });
        const studioLife = new AbortController();
        chromeDisposers.push(() => studioLife.abort());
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
        const { signal } = studioLife;
        if (buyer) mountHomeSale(main, api, signal, 'studio');
        if (studioUser.role === 'sender') void creatorAccess(studioUser, { signal }).then(record => {
          if (signal.aborted || generation !== renderGeneration || state.user !== studioUser) return;
          const flags = record.flags ?? {};
          const actions = studioCreatorActions(flags.profiles, flags.simulation, {
            join: record.profile === null && flags.accepting !== false && flags.profileIntake !== false,
            library: record.canUsePersonalAssets === true,
          });
          main.querySelector('.studio-space__hero-actions a[href="/studio/inbox"]')?.insertAdjacentHTML('beforebegin', actions);
          main.querySelector('[data-studio-library]')?.addEventListener('click', async () => {
            const { openLibrary } = await import('../features/creator/library.js');
            if (state.user !== studioUser || signal.aborted) return;
            openLibrary({ api: { ...creatorApi(studioUser), access: options => creatorAccess(studioUser, options) }, signal });
          }, { signal });
        }).catch(() => { /* Personal Studio remains available without Creator. */ });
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
      const sections = [...adminSections, {
        href: '/admin/community', labelKey: 'creator.review', iconName: 'user',
        async mount(host, options) {
          const { mountCommunityAdmin } = await import('../features/creator/admin.js');
          if (!options.isCurrent()) return;
          const life = new AbortController();
          chromeDisposers.push(() => life.abort());
          await mountCommunityAdmin(host, { api: creatorApi(options.user), user: options.user, signal: life.signal });
        },
      }];
      const enabled = sections.find(section => section.href === path);
      let adminContent, badgeReads;
      const renderAdmin = content => {
        if (generation !== renderGeneration) return;
        if (keepAdmin && state.user?.id === keepAdmin.userId && state.user.role === 'admin') adminContent = replaceAdminPanel(content);
        else {
          showPage(adminWorkspace(path, content, { enabled: sections }));
          adminContent = main.querySelector('.admin-workspace__content');
          const life = new AbortController();
          const root = main.querySelector('.admin-workspace');
          adminChrome = { life, root, userId: state.user.id };
          mountAdminChrome(root, { api, navigate, enabled: sections, signal: life.signal });
        }
        adminChrome.badges = new AbortController();
        badgeReads = refreshAdminBadges(adminChrome.root, api,
          AbortSignal.any([adminChrome.life.signal, adminChrome.badges.signal]));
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
        const { mountAdminJourney } = await import('../pages/admin/admin-journey.js');
        if (generation !== renderGeneration) return;
        renderAdmin('');
        routeController = mountAdminJourney(main.querySelector('.admin-workspace__content'), { api });
        await routeController.ready;
      } else if (enabled) {
        renderAdmin('');
        const controller = await enabled.mount(adminContent, {
          api, navigate, user: state.user, isCurrent: () => generation === renderGeneration,
          reviewOrders: id === 'plan-orders' ? badgeReads.orders : undefined,
        });
        if (generation !== renderGeneration) controller?.dispose?.();
        else {
          routeController = controller;
          await controller?.ready;
        }
      } else {
        renderAdmin('');
        const { mountAdminDashboard } = await import('../pages/admin/admin-dashboard.js');
        if (generation !== renderGeneration) return;
        routeController = mountAdminDashboard(adminContent, { api, summary: badgeReads.overview });
        await routeController.ready;
      }
    } else if (route === "about") {
      routeController = { dispose: mountMarketingMotion(main) };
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
      showPage(authPage(route, { loadingProviders: Boolean(loginProviders), oauthConsent: oauthReason === "consent" && !oauthPending, oauthPending,
        oauthError: oauthReason && oauthReason !== "consent" ? { reason: oauthReason, provider: authQuery.get("provider") } : null }));
      if (oauthPending) mountOAuthPending(main, {
        onComplete: user => finishAuthentication(user, message("auth.register.done")),
        onCancel: () => navigate("/register", { replace: true }),
      });
      else if (route === "register") mountRegistration(main);
      else mountAuthEntry(main);
      if (loginProviders) void loginProviders.then(error => {
        if (generation !== renderGeneration) return;
        const group = main.querySelector('.auth-oauth');
        if (group) group.innerHTML = providerOptions(false);
        if (error) toast(error.message, 'error');
      });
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
    } else if (editorial?.style || editorial?.article) {
      // Trang theo dịp và bài viết SEO: hàng mẫu gợi ý và nút sao chép lời chúc, tải sau khi nội dung đã hiện.
      const lifetime = new AbortController();
      routeController = { dispose: () => lifetime.abort() };
      void import('../pages/seo-page.js')
        .then(({ mountSeoPage }) => lifetime.signal.aborted ? null : mountSeoPage(main, lifetime.signal))
        .catch(() => { /* Nội dung bài vẫn đọc được khi không tải được mẫu gợi ý. */ });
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
    else if (keepAdmin?.root.isConnected && state.user?.role === 'admin' && state.user.id === keepAdmin.userId)
      replaceAdminPanel(errorPage(errorCopy(error, message("system.error.unknown"))));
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
    // Liên kết tới trang SEO có bản theo ngôn ngữ đang xem thì mở bản đó. Nút đổi ngôn ngữ (có hreflang)
    // giữ nguyên đích và được tính là người dùng chọn ngôn ngữ đó, như chọn ở ô ngôn ngữ trên header.
    const switchLocale = link.getAttribute("hreflang");
    if (switchLocale) preferLocale(switchLocale);
    const path = switchLocale ? url.pathname : localizedSeoPath(url.pathname, currentLocale());
    navigate(path + url.search + url.hash);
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
  if (["register", "recover", "verify-email", "studio"].includes(route)) loads.push(loadProviders());
  return Promise.allSettled(loads);
}
const localizedPage = () => seoPage(canonicalSeoPath(location.pathname) ?? location.pathname);
const localeReady = await initializeLocale({
  routeLocale: () => localizedPage()?.locale,
  localeDestination: value => {
    const page = localizedPage();
    return page?.locale && value !== page.locale ? seoAlternates(page).find(other => other.locale === value)?.path : undefined;
  },
});
if (localeReady || !localizedPage()?.locale) render();
