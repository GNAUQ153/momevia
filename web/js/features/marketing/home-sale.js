import { t, onLocaleChange } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { saleOffer } from '../../shared/card-plan.js';
import { offerBadge, salePrice, saleTimeLeft } from '../card-plan/sale.js';
import { watchPlan } from '../card-plan/sale-watch.js';
import { trackSale } from '../analytics/journey.js';

// Đồng hồ đếm ngược từng giây theo giờ máy chủ (ngày · giờ · phút · giây). Trình đọc màn hình đọc câu tóm tắt,
// cập nhật theo phút, không đọc từng giây.
function saleTimer(sale, serverNow, part) {
  const end = Date.parse(sale.endsAt);
  const offset = (Date.parse(serverNow) || Date.now()) - Date.now();
  const timer = part('timer');
  const digits = part('digits');
  digits.setAttribute('aria-hidden', 'true');
  const spoken = part('spoken');
  spoken.classList.add('visually-hidden');
  const units = [t('home.sale.unit.days'), t('home.sale.unit.hours'), t('home.sale.unit.minutes'), t('home.sale.unit.seconds')]
    .map(label => {
      const cell = part('unit');
      const value = part('value');
      cell.append(value, part('unit-label', label));
      digits.append(cell);
      return { cell, value };
    });
  timer.append(digits, spoken);
  const tick = () => {
    const now = Date.now() + offset;
    const left = end - now;
    if (!(left > 0)) {
      timer.closest('.landing-sale__time')?.setAttribute('hidden', '');
      return;
    }
    const seconds = Math.floor(left / 1000);
    const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
    units.forEach(({ value }, index) => {
      const text = String(values[index]).padStart(2, '0');
      if (value.textContent !== text) value.textContent = text;
    });
    units[0].cell.hidden = values[0] === 0;
    const summary = t('cardPlan.sale.endsIn', { time: saleTimeLeft(sale.endsAt, now) });
    if (spoken.textContent !== summary) spoken.textContent = summary;
    setTimeout(() => { if (timer.isConnected) tick(); }, left % 1000 || 1000);
  };
  tick();
  return timer;
}

export function saleBanner(sale, settings, placement, serverNow) {
  const offer = saleOffer(sale);
  if (!offer) return null;
  const part = (kind, copy) => {
    const item = document.createElement('span');
    item.className = 'landing-sale__' + kind;
    if (copy) item.textContent = copy;
    return item;
  };
  const preview = placement === 'preview';
  const explore = placement === 'explore';
  const link = document.createElement(preview ? 'div' : explore ? 'button' : 'a');
  link.className = 'landing-sale';
  link.classList.toggle('landing-sale--public', !preview);
  if (explore) link.type = 'button';
  else if (!preview) {
    link.href = '/explore';
    link.dataset.link = '';
  }
  // Tem giảm giá: chữ "Giảm" nhỏ và % lớn; đợt sale không có % thì ghi số tiền tiết kiệm.
  const badge = part('badge');
  if (offer.percent) badge.append(part('off', t('home.sale.off')), part('percent', `${offer.percent}%`));
  else badge.textContent = offerBadge(offer);
  // Tên đợt sale, câu giá chính và lợi ích của gói.
  const headline = part('headline');
  headline.append(part('label', offer.addon ? t('home.sale.extra', { count: settings.addonRecipients }) : t('home.sale.headline')),
    salePrice(offer.price, offer.list));
  const copy = part('copy');
  copy.append(part('name', sale.name), headline);
  if (!offer.addon) copy.append(part('lead', t('home.sale.pitch', { count: settings.baseRecipients })));
  const controls = part('controls');
  if (!preview) {
    const time = part('time');
    time.append(part('time-label', t('home.sale.endsIn')), saleTimer(sale, serverNow, part));
    controls.append(time);
  }
  const action = part('action');
  action.append(part('action-label', t(explore ? 'home.sale.details' : 'home.sale.action')));
  action.insertAdjacentHTML('beforeend', icon(explore ? 'chevron-down' : 'arrow', 16));
  controls.append(action);
  link.append(badge, copy, controls);
  return link;
}

export function mountHomeSale(main, api, signal, placement = 'home') {
  const host = main.querySelector('[data-home-sale]');
  if (!host) return;
  let current, observer;
  const hide = () => {
    current = null;
    observer?.disconnect();
    host.hidden = true;
    host.replaceChildren();
  };
  function render(config) {
    const previous = host.querySelector('.landing-sale');
    const wasFocused = previous && previous === document.activeElement;
    const wasExpanded = previous?.getAttribute('aria-expanded') === 'true' && current?.sale?.id === config.sale?.id;
    hide();
    const { sale, settings, serverNow } = config;
    if (!config.active || config.purchasePaused || !sale ||
        Date.parse(sale.endsAt) <= (Date.parse(serverNow) || Date.now())) return;
    const link = saleBanner(sale, settings, placement, serverNow);
    if (!link) return;
    current = config;
    host.append(link);
    if (placement === 'explore') {
      const benefits = document.createElement('p');
      benefits.className = 'landing-sale-benefits';
      benefits.id = 'sale-benefits';
      benefits.hidden = !wasExpanded;
      benefits.textContent = t('home.sale.benefits', { count: settings.baseRecipients });
      link.setAttribute('aria-expanded', String(wasExpanded));
      link.setAttribute('aria-controls', benefits.id);
      link.addEventListener('click', () => {
        benefits.hidden = !benefits.hidden;
        link.setAttribute('aria-expanded', String(!benefits.hidden));
      });
      host.append(benefits);
    }
    host.hidden = false;
    if (wasFocused) link.focus({ preventScroll: true });
    if (globalThis.IntersectionObserver) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(item => item.intersectionRatio >= 0.5) && link.isConnected) {
          trackSale('sale_seen', sale.id);
          observer.disconnect();
        }
      }, { threshold: 0.5 });
      observer.observe(link);
    }
    link.addEventListener('click', () => {
      trackSale('sale_seen', sale.id);
      trackSale('sale_clicked', sale.id);
    });
  }
  const unsubscribe = onLocaleChange(() => { if (current) render({ ...current, serverNow: null }); });
  signal.addEventListener('abort', () => { unsubscribe(); observer?.disconnect(); }, { once: true });
  watchPlan({ signal, read: options => api.get('/designs/card-plan/config', options), onChange: render, onExpire: hide });
}
