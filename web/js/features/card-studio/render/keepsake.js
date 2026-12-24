import { keepsakeBlocks } from '../../../shared/card-studio/details/keepsake-blocks.js';
import { graduationPassSvg } from '../../../shared/canvas/objects/drive-data.js';
import { html } from './paint.js';
import { t } from '../../../core/i18n.js';

// Measure the two local axes once: card zoom and layer rotation both affect screen pixels.
function screenToPullSpace(button) {
  const origin = button.getBoundingClientRect();
  button.style.translate = '32px 0';
  const x = button.getBoundingClientRect();
  button.style.translate = '0 32px';
  const y = button.getBoundingClientRect();
  button.style.translate = '';
  return new DOMMatrix([(x.left - origin.left) / 32, (x.top - origin.top) / 32,
    (y.left - origin.left) / 32, (y.top - origin.top) / 32, 0, 0]).inverse();
}

function pull(button, activate) {
  let drag = null;
  let skipClick = false;
  button.style.touchAction = 'none';
  button.style.cursor = 'grab';
  button.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    skipClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, inverse: screenToPullSpace(button), moved: false };
    button.setPointerCapture(event.pointerId);
    button.style.cursor = 'grabbing';
  };
  button.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) >= 5) drag.moved = true;
    const point = drag.inverse.transformPoint({ x: dx, y: dy });
    button.style.translate = `${point.x}px ${point.y}px`;
  };
  const end = event => {
    if (drag?.id !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
    const tapped = !drag.moved && distance < 5;
    const completed = event.type === 'pointerup' && (tapped || distance >= 30);
    // Touch capture can deliver pointerup without a click. Handle the release once.
    skipClick = true;
    drag = null;
    button.style.translate = '';
    button.style.cursor = 'grab';
    if (completed) activate();
  };
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = end;
  button.onclick = event => {
    if (!skipClick || event.detail === 0) activate();
  };
}

function mountTicket(root, event) {
  const ticket = root.querySelector('#ticket');
  const name = root.querySelector('#guestName [data-copy]');
  const guest = root.querySelector('#guest');
  guest.placeholder = t('cardStudio.keepsake.guest');
  const defaultName = name.textContent;
  const eventAt = event?.date && event?.time ? event.date + 'T' + event.time + ':00+07:00' : undefined;
  const [when, where] = ticket.querySelectorAll('p [data-copy]');
  if (eventAt) {
    const end = when.textContent.match(/\s[–-]\s\d\d?:\d\d$/u)?.[0] || '';
    when.textContent = event.date.split('-').reverse().join('.') + ' • ' + event.time + end;
  }
  if (event?.place) where.textContent = event.place;
  pull(root.querySelector('#pull'), () => {
    name.textContent = guest.value.trim() || defaultName;
    ticket.classList.remove('hidden');
    requestAnimationFrame(() => ticket.classList.add('out'));
  });
  pull(root.querySelector('#tear'), () => { root.querySelector('#stub').textContent = t('drive.ticketTorn'); });
  root.querySelector('#saveTicket').onclick = () => {
    const svg = graduationPassSvg({ title: ticket.querySelector('small').textContent, name: name.textContent,
      eventAt, timeZone: 'Asia/Ho_Chi_Minh', venue: where.textContent });
    const link = html('a');
    link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    link.download = 'graduation-pass.svg';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
}

function mountAlbum(root, props, assetUrl, editing, recipientGift) {
  const album = root.querySelector('#album');
  const camera = root.querySelector('#albumBtn');
  camera.querySelector('img').alt = t('cardStudio.keepsake.openAlbum');
  const intro = root.querySelector('[data-copy="1"]').parentElement;
  const hasPhotos = Boolean(props.photoAssetIds?.length);
  camera.hidden = !hasPhotos;
  camera.setAttribute('aria-controls', album.id);
  camera.setAttribute('aria-expanded', 'false');
  const closeLabel = html('span', 'album-close', t('cardStudio.album.close'));
  camera.append(closeLabel);
  camera.onclick = () => {
    album.hidden = !album.hidden;
    intro.hidden = !album.hidden;
    camera.dataset.used = '';
    camera.setAttribute('aria-expanded', String(!album.hidden));
  };
  if (!hasPhotos) {
    intro.querySelector('[data-copy]').textContent = t(editing ? 'cardStudio.album.addPhotos' : 'gift.interactions.albumEmptyRecipient');
    // The cap toss is still available even if the sender hasn't attached photos.
    album.after(root.querySelector('#celebrate').parentElement);
  }
  const caption = root.querySelector('[data-copy="2"]');
  if (caption.textContent === keepsakeBlocks['film-album'].copy[2]) caption.parentElement.hidden = true;
  const zoom = html('dialog');
  zoom.className = 'film-preview';
  zoom.setAttribute('aria-label', t('cardStudio.tf.utility.album'));
  const large = html('img');
  Object.assign(large.style, { maxWidth: '80vw', maxHeight: '75vh', objectFit: 'contain' });
  const close = html('button', 'link', '×');
  close.setAttribute('aria-label', t('common.actions.close'));
  zoom.append(large, close);
  root.append(zoom);
  close.onclick = () => zoom.close();
  [...album.querySelectorAll('[data-photo]')].forEach((button, index) => {
    const id = props.photoAssetIds?.[index];
    button.hidden = !id;
    if (!id) return;
    const img = button.querySelector('img');
    img.src = assetUrl(id);
    img.alt = t('cardStudio.print.number', { number: index + 1 });
    button.onclick = () => { large.src = img.src; large.alt = img.alt; zoom.showModal(); };
  });
  const celebrate = root.querySelector('#celebrate');
  celebrate.onclick = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { celebrate.textContent = '🎓 ✦'; return; }
    const budget = recipientGift?.reserve();
    if (recipientGift && !budget) { celebrate.textContent = '🎓 ✦'; return; }
    for (let i = 0; i < Math.min(12, budget?.count ?? Infinity); i++) {
      const cap = html('span', '', '🎓');
      Object.assign(cap.style, { position: 'absolute', pointerEvents: 'none', left: (8 + Math.random() * 84) + '%', bottom: '8%' });
      root.querySelector('section').append(cap);
      const arc = cap.animate([{ transform: 'translateY(0) rotate(-12deg)', opacity: 0 },
        { transform: 'translateY(-180px) rotate(28deg)', opacity: 1, offset: .55 },
        { transform: 'translateY(-70px) rotate(60deg)', opacity: 0 }], { duration: 1000 + i * 45 });
      const stop = () => arc.cancel();
      budget?.signal.addEventListener('abort', stop, { once: true });
      void arc.finished.catch(() => {}).finally(() => {
        budget?.signal.removeEventListener('abort', stop);
        cap.remove();
      });
    }
  };
}

export function renderKeepsake(props, { interactive, editing, assetUrl, event, recipientGift }) {
  const block = keepsakeBlocks[props.kind];
  const host = html('div', 'cs-keepsake');
  host.inert = !interactive;
  const root = host.attachShadow({ mode: 'open' });
  const template = document.createElement('template');
  template.innerHTML = block.markup;
  const css = Object.assign(html('link'), { rel: 'stylesheet', href: '/css/card-openings/' + block.theme + '-keepsakes.css' });
  root.append(css, template.content.cloneNode(true));
  const values = props.text?.split('\n') || block.copy;
  for (const span of root.querySelectorAll('[data-copy]')) span.textContent = values[span.dataset.copy] ?? block.copy[span.dataset.copy];
  const get = id => root.querySelector('#' + id);
  switch (props.kind) {
    case 'grade-stamp':
      get('grade').onclick = () => { get('report').classList.add('graded'); get('stamp').classList.remove('hidden'); };
      break;
    case 'ribbon-diploma':
      pull(get('ribbon'), () => { get('ribbon').hidden = true; get('degree').classList.remove('hidden'); get('diploma').classList.add('unrolled'); });
      break;
    case 'four-choice-quiz':
      for (const answer of root.querySelectorAll('[data-q]')) answer.onclick = () => {
        for (const other of root.querySelectorAll('[data-q]')) other.setAttribute('aria-pressed', String(other === answer));
        const correct = answer.dataset.q === (props.correctAnswer ?? '3');
        get('result').textContent = correct ? props.correctText?.trim() || t('cardStudio.quiz.all')
          : props.retryText?.trim() || t('cardStudio.quiz.other');
      };
      break;
    case 'peel-letter':
      pull(get('tape'), () => { get('tape').hidden = get('secretHint').hidden = true; get('secret').classList.remove('hidden'); get('secret').classList.add('fold'); });
      break;
    case 'tear-ticket':
      mountTicket(root, event);
      break;
    case 'university-diary':
      get('diaryBtn').onclick = () => { get('diary').hidden = !get('diary').hidden; };
      break;
    case 'film-album':
      mountAlbum(root, props, assetUrl, editing, recipientGift);
      break;
  }
  return host;
}
