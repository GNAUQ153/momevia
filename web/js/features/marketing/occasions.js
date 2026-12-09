import { attr, t, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';

const occasions = [
  { id: 'birthday', filter: 'birthday', motifs: ['gift', 'heart', 'star', 'sparkles'] },
  { id: 'graduation', filter: 'graduation', motifs: ['star', 'calendar', 'layers', 'gift'] },
  { id: 'christmas', filter: 'christmas', motifs: ['gift', 'star', 'sparkles', 'calendar'] },
  { id: 'meetup', filter: 'meetup', motifs: ['heart', 'calendar', 'send', 'sparkles'] },
  { id: 'anniversary', filter: 'wedding,vintage', motifs: ['heart', 'gift', 'calendar', 'star'] },
  { id: 'other', filter: '', motifs: ['sparkles', 'image', 'mail', 'heart'] },
];

const occasionPath = filter => filter ? '/explore?style=' + filter : '/explore';

function renderCardFace(motif, index) {
  return `<span class="landing-occasion-card landing-occasion-card--${index + 1}">
    <span class="landing-occasion-card__frame">
      <span class="landing-occasion-card__motif">${icon(motif, 22)}</span>
      <span class="landing-occasion-card__rules"><i></i><i></i></span>
      <span class="landing-occasion-card__seal">${icon('sparkles', 10)}</span>
    </span>
  </span>`;
}

export function renderOccasions() {
  return `<section class="landing-section landing-occasions" aria-labelledby="home-occasions" data-occasions>
    <div class="container wrap">
      <div class="landing-heading landing-occasions__heading">
        <h2 id="home-occasions">${text('home.landing.occasions')}</h2>
        <p>${text('home.landing.occasionsLead')}</p>
      </div>
      <ul class="landing-occasions__list" role="list">${occasions.map(({ id, filter, motifs }, index) => `<li class="landing-occasions__item landing-occasions__item--${id}" data-occasion="${id}" data-mkt-reveal>
        <a class="landing-occasion" href="${occasionPath(filter)}" data-link><span>${text(`home.landing.occasion.${id}`)}</span></a>
        <button type="button" class="landing-occasion__preview" aria-pressed="${index === 0}"
          ${attr('aria-label', 'home.landing.occasionPreview', { occasion: t(`home.landing.occasion.${id}`) })}>
          ${text(`home.landing.occasion.${id}`)}
        </button>
        <span class="landing-occasion__art" aria-hidden="true">
          <span class="landing-occasion__side">${motifs.map(renderCardFace).join('')}</span>
          <span class="landing-occasion__side">${[...motifs].reverse().map(renderCardFace).join('')}</span>
        </span>
      </li>`).join('')}</ul>
      <a class="landing-occasions__browse" href="${occasionPath(occasions[0].filter)}" data-link>${text('shell.nav.explore')}</a>
    </div>
  </section>`;
}

export function mountOccasions(root, signal) {
  const section = root.querySelector('[data-occasions]');
  if (!section) return;
  const browse = section.querySelector('.landing-occasions__browse');
  const select = preview => {
    const current = section.querySelector('.landing-occasion__preview[aria-pressed="true"]');
    if (current === preview) return;
    current?.setAttribute('aria-pressed', 'false');
    preview.setAttribute('aria-pressed', 'true');
    if (browse) browse.href = preview.parentElement.querySelector('.landing-occasion').href;
  };
  section.addEventListener('click', event => {
    const preview = event.target.closest('.landing-occasion__preview');
    if (preview) select(preview);
  }, { signal });
  // Mobile/tablet: lướt trang thì dịp nằm gần giữa màn hình tự được chọn và hiện thẻ mẫu hai bên.
  const compact = matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)');
  const view = section.ownerDocument.defaultView;
  let frame = 0;
  const follow = () => {
    frame = 0;
    if (!compact.matches) return;
    const middle = view.innerHeight / 2;
    const box = section.querySelector('.landing-occasions__list').getBoundingClientRect();
    if (box.bottom < 0 || box.top > view.innerHeight) return;
    let nearest = null;
    let distance = Infinity;
    for (const preview of section.querySelectorAll('.landing-occasion__preview')) {
      const { top, height } = preview.getBoundingClientRect();
      const gap = Math.abs(top + height / 2 - middle);
      if (gap < distance) [nearest, distance] = [preview, gap];
    }
    if (!nearest || nearest.getAttribute('aria-pressed') === 'true') return;
    select(nearest);
    nearest.dispatchEvent(new CustomEvent('occasionselect', { bubbles: true }));
  };
  view.addEventListener('scroll', () => { frame ||= view.requestAnimationFrame(follow); }, { passive: true, signal });
  signal.addEventListener('abort', () => view.cancelAnimationFrame(frame), { once: true });
}
