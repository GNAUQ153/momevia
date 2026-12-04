import { t } from '../../core/i18n.js';
import { createCardDesign, createDetails } from '../../shared/card-studio/index.js';
import { cardInitials, cardText, playerLabels } from '../card-studio/player.js';
import { renderDetails } from '../card-studio/render/details.js';
import { CardExperience } from '../card-studio/render/experience.js';
import { mountRsvp } from '../gifts/rsvp.js';

const assets = {
  graduate: '/assets/envelope-studio/original-seven/graduation-pink/pink-photo.png',
  photo: '/assets/envelope-studio/original-seven/liquid-chrome/chrome-heart-photo.png',
  poster: '/assets/envelope-studio/original-seven/disco-birthday/disco-photo.png',
};
const assetUrl = id => assets[id] ?? '';

export async function renderPurposeArt(host, signal) {
  const scene = host.querySelector('.landing-purpose__scene');
  const design = createCardDesign({ templateId: host.dataset.purposeArt, copy: t });
  design.openEffect = { kind: 'none', intensity: 1, sound: false };
  const bindings = {
    recipientName: { value: t('cardStudio.sample.recipient') },
    senderName: { value: t('cardStudio.sample.sender') },
    message: { value: t('cardStudio.sample.message') },
  };
  const document = { cardStudio: design, bindings };

  if (design.mode === 'invitation') {
    design.details = { ...createDetails(undefined, ['eventInfo', 'rsvp']), layout: 'scroll' };
  } else {
    Object.assign(design.items, {
      photo: { kind: 'photo', assetId: 'photo' },
      record: { kind: 'record', trackId: 'music-happy' },
      video: { kind: 'video', posterId: 'poster' },
    });
  }

  const frame = design.card.elements.find(element => element.type === 'image');
  if (frame) frame.props.assetId = design.mode === 'invitation' ? 'graduate' : 'photo';

  const experience = new CardExperience(scene, {
    signal, assetUrl, labels: playerLabels(), text: cardText, initials: cardInitials, showHint: false,
    recipient: current => current.bindings.recipientName.value,
  });
  experience.render(document);
  experience.element.style.background = 'none';
  await experience.open({ quiet: true });
  if (signal.aborted) return;

  if (design.mode === 'invitation') {
    design.event = { title: t('home.landing.sampleEvent'), date: '2026-09-19', time: '19:00', place: t('home.landing.samplePlace') };
    const details = renderDetails(document, {
      assetUrl,
      mountRsvp(container) {
        // Biểu mẫu trưng bày dùng giao diện thật, với dữ liệu mẫu cục bộ.
        mountRsvp(container, { canRespond: true }, {
          signal, submit: async status => ({ status, canRespond: true }), onClosed: () => {},
        });
        const panel = container.querySelector('.rsvp-panel');
        panel.removeAttribute('aria-labelledby');
        panel.querySelector('h2').removeAttribute('id');
        return true;
      },
    });
    details.element.classList.add('landing-purpose__details');
    details.element.inert = true;
    details.element.setAttribute('aria-hidden', 'true');
    host.append(details.element);
    signal.addEventListener('abort', details.dispose, { once: true });
  } else {
    // Đưa vật phẩm video thật lên trước mép túi để thấy rõ nút phát trên ảnh bìa.
    scene.append(scene.querySelector('[data-item="video"]'));
  }
  host.setAttribute('data-showcase-ready', '');
}
