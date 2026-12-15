import { t, onLocaleChange } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { saleOffer } from '../../shared/card-plan.js';
import { offerBadge, salePrice, saleClock } from '../card-plan/sale.js';
import { watchPlan } from '../card-plan/sale-watch.js';
import { trackSale } from '../analytics/journey.js';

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
  if (explore) link.type = 'button';
  else if (!preview) {
    link.href = '/explore';
    link.dataset.link = '';
  }
  const recipients = offer.addon ? settings.addonRecipients : settings.baseRecipients;
  const lead = part('lead', t(offer.addon ? 'home.sale.extra' : 'home.sale.base', { count: recipients }));
  lead.append(' ', salePrice(offer.price, offer.list));
  const saving = part('saving', t('home.sale.save', { amount: { format: 'currency', value: offer.list - offer.price } }));
  const time = part('time');
  if (!preview) saleClock(time, sale, serverNow);
  const action = part('action', t(explore ? 'home.sale.details' : 'home.sale.action'));
  action.insertAdjacentHTML('beforeend', icon(explore ? 'chevron-down' : 'arrow-up-right', 16));
  link.append(part('badge', offerBadge(offer)), part('name', sale.name), lead);
  if (offer.percent) link.append(saving);
  if (!preview) link.append(time);
  link.append(action);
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
      benefits.hidden = true;
      benefits.textContent = t('home.sale.benefits', { count: settings.baseRecipients });
      link.setAttribute('aria-expanded', 'false');
      link.setAttribute('aria-controls', benefits.id);
      link.addEventListener('click', () => {
        benefits.hidden = !benefits.hidden;
        link.setAttribute('aria-expanded', String(!benefits.hidden));
      });
      host.append(benefits);
    }
    host.hidden = false;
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
