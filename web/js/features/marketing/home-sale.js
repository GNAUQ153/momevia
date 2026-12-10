// Dải đợt sale đầu trang chủ: chỉ hiện khi Gói thiệp đang bán và có đợt sale đang diễn ra.
import { t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { salePrice, saleTimeLeft } from '../card-plan/sale.js';

export async function mountHomeSale(main, api, signal) {
  const host = main.querySelector('[data-home-sale]');
  if (!host) return;
  const config = await api.get('/designs/card-plan/config', { signal }).catch(() => null);
  const sale = config?.active && !config.purchasePaused ? config.sale : null;
  if (signal.aborted || !sale || Date.parse(sale.endsAt) <= Date.now()) return;
  const time = document.createElement('span');
  time.className = 'landing-sale__time';
  const badge = document.createElement('span');
  badge.className = 'landing-sale__badge';
  badge.textContent = t('cardPlan.sale.badge', { percent: sale.percent });
  const name = document.createElement('strong');
  name.className = 'landing-sale__name';
  name.textContent = sale.name;
  const lead = document.createElement('span');
  lead.className = 'landing-sale__lead';
  lead.append(t('home.sale.lead'), ' ', salePrice(sale.basePriceVnd, sale.listBasePriceVnd));
  const action = document.createElement('span');
  action.className = 'landing-sale__action';
  action.append(t('home.sale.action'));
  action.insertAdjacentHTML('beforeend', icon('arrow-up-right', 16));
  const link = document.createElement('a');
  link.className = 'landing-sale';
  link.href = '/explore';
  link.dataset.link = '';
  link.append(badge, name, lead, time, action);
  host.replaceChildren(link);
  host.hidden = false;
  // Cập nhật thời gian còn lại mỗi phút; hết đợt thì ẩn dải.
  const tick = () => {
    if (Date.parse(sale.endsAt) <= Date.now()) {
      host.hidden = true;
      clearInterval(timer);
      return;
    }
    time.textContent = t('cardPlan.sale.endsIn', { time: saleTimeLeft(sale.endsAt) });
  };
  const timer = setInterval(tick, 60_000);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });
  tick();
}
