import { escapeHtml } from '../../core/api.js';
import { designSetUrl } from '../../core/design-set-url.js';
import { attr, currentLocale, onLocaleChange, text } from '../../core/i18n.js';

const gallerySize = 8;
// Khung hiện tối đa 4 thiệp cùng lúc (landing.css). Nối thêm chừng ấy bản sao phía sau
// để khi trượt hết một vòng, vị trí ở bản sao trông y hệt đầu danh sách và nhảy về được mà không thấy giật.
const loopCloneCount = 4;
// Dự phòng khi admin chưa xuất bản mẫu nào trong bộ sưu tập Tết.
const tetSetIds = ['60a4e904-6d3f-4e25-9e3b-0805407fe943', 'tet-homecoming'];

export async function mountTetCollection(section, catalog, signal) {
  if (!section) return;
  const result = await catalog;
  const sets = result?.sets ?? [];
  if (signal.aborted) return;
  // Mẫu admin chọn ở Danh mục Card Studio > Bộ thiết kế, đã xếp theo Thứ tự trong danh mục công khai.
  const chosen = sets.filter(set => set.collections?.includes('tet'));
  const byId = new Map(sets.map(set => [set.id, set]));
  const selected = (chosen.length ? chosen : tetSetIds.map(id => byId.get(id)).filter(Boolean)).slice(0, gallerySize);
  if (!selected.length) return;
  const [{ setPreviewSample }, { openCardPreview }, { CardView, fitCard }, { cardText }] = await Promise.all([
    import('../card-studio/preview.js'),
    import('../card-studio/preview-dialog.js'),
    import('../card-studio/render/card.js'),
    import('../card-studio/card-text.js'),
  ]);
  if (signal.aborted) return;

  const track = section.querySelector('.tet-collection__track');
  const previous = section.querySelector('[data-tet-previous]');
  const next = section.querySelector('[data-tet-next]');
  // Từ hai mẫu trở lên thì băng chuyền xoay vòng; một mẫu thì đứng yên ở giữa.
  const loop = selected.length > 1;
  const slides = loop
    ? [...selected, ...Array.from({ length: loopCloneCount }, (_, index) => selected[index % selected.length])]
    : selected;
  const pitch = () => {
    const [first, second] = track.children;
    return second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
  };
  // Độ dài đúng một vòng mẫu thật; dời đúng khoảng này thì khung nhìn không đổi.
  const lap = () => pitch() * selected.length;
  const jump = left => track.scrollTo({ left, behavior: 'instant' });
  // Lùi từ mẫu đầu phải đứng tạm ở bản sao rồi mới trượt về mẫu cuối, nên bỏ qua lần đưa về ngay sau cú nhảy đó.
  let keepClone = false;
  // Đang đứng ở phần bản sao thì đưa về mẫu thật tương ứng.
  const settle = () => {
    if (keepClone) {
      keepClone = false;
      return;
    }
    const width = lap();
    if (loop && width && track.scrollLeft >= width - 1) jump(track.scrollLeft - width);
  };
  const sync = () => {
    if (loop) {
      previous.disabled = next.disabled = track.scrollWidth <= track.clientWidth + 1;
      return;
    }
    previous.disabled = track.scrollLeft < 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  };
  const move = direction => {
    const step = pitch();
    if (!step) return;
    if (loop) {
      const width = lap();
      if (direction > 0 && track.scrollLeft >= width - 1) jump(track.scrollLeft - width);
      else if (direction < 0 && track.scrollLeft <= 1) {
        keepClone = true;
        jump(track.scrollLeft + width);
      }
    }
    track.scrollBy({ left: direction * step });
  };
  previous.addEventListener('click', () => move(-1), { signal });
  next.addEventListener('click', () => move(1), { signal });
  track.addEventListener('scroll', sync, { signal, passive: true });
  // Vuốt tay tới phần bản sao cũng được đưa về, để vuốt tiếp vẫn xoay vòng.
  track.addEventListener('scrollend', settle, { signal });
  const resize = new ResizeObserver(sync);
  resize.observe(track);

  const rotationDelay = 4500;
  const reducedMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let lastInteraction = 0;
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }, { threshold: .5 });
  visibility.observe(section);
  section.addEventListener('pointerdown', () => {
    lastInteraction = Date.now();
  }, { signal, passive: true });
  const timer = setInterval(() => {
    if (!visible || section.ownerDocument.hidden || reducedMotion.matches ||
        section.matches(':hover, :focus-within') || Date.now() - lastInteraction < rotationDelay ||
        previous.disabled && next.disabled) return;
    if (!loop && next.disabled) jump(0);
    else move(1);
  }, rotationDelay);

  let rendering;
  function render() {
    rendering?.abort();
    rendering = new AbortController();
    const lifetime = AbortSignal.any([signal, rendering.signal]);
    const offset = track.scrollLeft;
    track.innerHTML = slides.map((set, index) => {
      const name = set.name?.[currentLocale()] || set.name?.vi || set.id;
      // Bản sao vẫn bấm được bằng chuột, nhưng trình đọc màn hình và phím Tab chỉ đi qua mẫu thật.
      const clone = index >= selected.length;
      return `<article class="tet-collection__card"${clone ? ' data-clone aria-hidden="true"' : ''}>
        <div class="tet-collection__art" aria-hidden="true"></div>
        <h3>${escapeHtml(name)}</h3>
        <div class="tet-collection__actions">
          <a href="${designSetUrl(set.id)}" data-link>${text('designSets.use')}</a>
          <button type="button" aria-haspopup="dialog" ${attr('aria-label', 'catalog.detail.previewLabel', { title: name })}>${text('home.tet.collection.preview')}</button>
        </div>
      </article>`;
    }).join('');
    slides.forEach((set, index) => {
      const card = track.children[index];
      if (card.hasAttribute('data-clone')) for (const control of card.querySelectorAll('a, button')) control.tabIndex = -1;
      const use = card.querySelector('a');
      const art = card.querySelector('.tet-collection__art');
      const sample = setPreviewSample(set);
      const view = new CardView({ assetUrl: sample.assetUrl, thumbnail: true, text: element => cardText(sample.document, element) });
      const face = view.render(sample.document.cardStudio);
      art.inert = true;
      art.append(face);
      const fit = new ResizeObserver(([{ contentRect }]) => {
        if (!contentRect.width || !contentRect.height) return;
        fitCard(face, contentRect);
      });
      fit.observe(art);
      lifetime.addEventListener('abort', () => fit.disconnect(), { once: true });
      card.querySelector('button[aria-haspopup]').addEventListener('click', () => openCardPreview({
        ...setPreviewSample(set),
        signal: lifetime,
        catalogPreview: { name: card.querySelector('h3').textContent, onUse: () => use.click() },
      }), { signal: lifetime });
    });
    section.hidden = false;
    track.scrollTo({ left: offset, behavior: 'instant' });
    sync();
  }
  render();
  const clearLocale = onLocaleChange(render);
  signal.addEventListener('abort', () => {
    clearInterval(timer);
    visibility.disconnect();
    resize.disconnect();
    clearLocale();
  }, { once: true });
}