import { stationeryArtworkUrl } from '../../shared/canvas/stationery-artwork.js';
import { t } from '../../core/i18n.js';

function mark(parent, className, copy) {
  const node = parent.ownerDocument.createElement('span');
  node.className = className;
  if (copy) node.textContent = copy;
  parent.append(node);
  return node;
}

function image(parent, artwork, className) {
  const node = parent.ownerDocument.createElement('img');
  node.className = className;
  node.src = stationeryArtworkUrl(artwork);
  node.alt = '';
  node.decoding = 'async';
  parent.append(node);
}

export function renderStudioMediaArt(host, item, profile, document) {
  host.dataset.studioMedia = item === 'music' ? (profile.cassette ? 'cassette' : 'record') : profile.film;
  host.style.setProperty('--studio-media-ink', profile.ink);
  host.style.setProperty('--studio-media-frame', item === 'music' ? profile.record : profile.frame);
  if (item === 'music' && !profile.cassette) {
    image(host, 'studio-vinyl-record', 'gift-studio-record-image');
    const label = mark(host, 'gift-studio-record-label');
    mark(label, 'gift-studio-record-brand', 'MOMEVIA');
    const name = profile.recipientLabel && document.bindings.recipientName.value || profile.recordTitle;
    mark(label, 'gift-studio-record-title', name);
    mark(label, 'gift-studio-record-hole');
    mark(label, 'gift-studio-record-side', profile.mix);
  } else if (item === 'music') {
    const label = mark(host, 'gift-studio-tape-label');
    mark(label,'gift-studio-tape-brand','MOMEVIA · SIDE A');
    mark(label,'gift-studio-tape-title',profile.recordTitle);
    const window = mark(label,'gift-studio-tape-window');
    mark(window,'gift-studio-tape-reel');
    mark(window,'gift-studio-tape-band');
    mark(window,'gift-studio-tape-reel');
    mark(label,'gift-studio-tape-brand','STEREO · 60 MIN');
    const foot = mark(host,'gift-studio-tape-base');
    for (let i=0; i<3; i++) mark(foot,'gift-studio-tape-screw');
  } else {
    if (profile.film === 'bow') image(host, 'dinner-bow', 'gift-studio-video-bow');
    else if (profile.film !== 'camera') mark(host,'gift-studio-video-brand','MOMEVIA');
    const screen = mark(host,'gift-studio-video-screen');
    mark(screen,'gift-studio-video-play','▶');
    if (profile.film === 'camera') {
      const viewfinder = mark(screen,'gift-studio-video-viewfinder');
      mark(viewfinder,'gift-studio-video-battery','▰');
      mark(viewfinder,'gift-studio-video-rec','REC');
      mark(viewfinder,'gift-studio-video-resolution','4K · HD');
    } else mark(host,'gift-studio-video-caption',t('stationery.videoArtworkCaption'));
  }
}
