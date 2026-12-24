import { currentLocale, onLocaleChange, text } from '../../core/i18n.js';
import { openCreateDialog } from '../../ui/create-dialog.js';
import { watchSeasonMotion } from './season-theme.js';
import { animateWallRow } from './wall-row.js';

// Alternate paper, photo and illustrated designs across both rows.
const highlights = [
  'christmas-snowglobe', 'birthday-cherry-cake', 'wedding-vermilion', 'grad-yearbook',
  'wedding-evening', 'march-bouquet', 'tet-homecoming', 'anniversary-swans',
  'y2k-starlight', 'christmas-classic', 'cherry-post', 'grad-afterparty',
  'new-year-ticket', 'valentine-post', 'birthday-photo-keepsake', 'wedding-garden',
  'mid-autumn-table', 'anniversary-velvet', 'grad-tassel', 'christmas-photo-album',
  'october-flower-cart', 'meetup-rooftop-garden', 'teachers-keepsake', 'birthday-disco-ticket',
];

export function wallSamples(sets) {
  const byId = new Map(sets.map(set => [set.id, set]));
  const featured = highlights.map(id => byId.get(id)).filter(Boolean);
  return [...new Set([...featured, ...byId.values()])].slice(0, 24);
}

function wallCard(set, { setPreviewSample, CardView, cardText, preview }) {
  const button = document.createElement('button');
  const name = set.name[currentLocale()] || set.name.vi;
  button.type = 'button';
  button.className = 'hz-sample';
  button.dataset.wallSet = set.id;
  button.dataset.designSetName = name;
  button.setAttribute('aria-label', name);
  button.setAttribute('aria-haspopup', 'dialog');
  const paper = document.createElement('span');
  paper.className = 'hz-paper';
  paper.inert = true;
  const { document: sample, assetUrl } = setPreviewSample(set);
  const card = new CardView({ assetUrl, text: element => cardText(sample, element), thumbnail: true });
  paper.append(card.render(sample.cardStudio));
  button.append(paper);
  button.addEventListener('click', () => preview(button, set));
  return button;
}

export function mountCardWall(section, signal, catalog) {
  const wall = section.querySelector('[data-wall]');
  const view = section.ownerDocument.defaultView;
  let visible = false;
  let reduced = false;
  let hidden = false;
  let previewing = false;
  let rows = [];
  let started = false;

  function sync() {
    for (const row of rows) row.update(reduced, hidden || !visible || previewing);
  }

  async function load() {
    started = true;
    try {
      const [published, { setPreviewSample }, { CardView }, { cardText }, { openCardPreview }] = await Promise.all([
        catalog, import('../card-studio/preview.js'), import('../card-studio/render/card.js'),
        import('../card-studio/card-text.js'),
        import('../card-studio/preview-dialog.js'),
      ]);
      if (signal.aborted) return;
      const sets = wallSamples(published?.sets ?? []);
      if (!sets.length) throw new Error('Empty catalog');
      function preview(button, set) {
        previewing = true;
        sync();
        openCardPreview({
          ...setPreviewSample(set), signal,
          catalogPreview: {
            name: button.getAttribute('aria-label'),
            onUse: () => openCreateDialog(button, set.id),
          },
          onClose: () => {
            previewing = false;
            sync();
          },
        });
      }
      function render() {
        for (const row of rows) row.dispose();
        const groups = sets.length >= 18 ? [sets.filter((_, i) => i % 2 === 0), sets.filter((_, i) => i % 2)] : [sets];
        const tracks = groups.map(group => {
          const track = document.createElement('div');
          track.className = 'hz-row';
          for (const set of group) track.append(wallCard(set, { setPreviewSample, CardView, cardText, preview }));
          return track;
        });
        wall.replaceChildren(...tracks);
        rows = tracks.map((track, index) => animateWallRow(track, index, reduced));
        sync();
      }
      render();
      signal.addEventListener('abort', onLocaleChange(render), { once: true });
    } catch {
      wall.innerHTML = `<p>${text('home.horizon.wall.unavailable')}</p>`;
    } finally {
      wall.setAttribute('aria-busy', 'false');
    }
  }

  watchSeasonMotion(view, state => {
    ({ reduced, hidden } = state);
    sync();
  }, { signal });
  // Một lần gọi có thể gom nhiều bản ghi (ví dụ cuộn tới trước khi trình duyệt kịp báo lần đầu).
  // Bản ghi cuối là trạng thái mới nhất; đọc bản đầu thì bức tường kẹt ở "chưa thấy" và không bao giờ tải.
  const observer = new view.IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting;
    if (visible && !started) void load();
    sync();
  });
  observer.observe(section);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    for (const row of rows) row.dispose();
  }, { once: true });
}
