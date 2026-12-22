import { t } from '../../../../core/i18n.js';
import { soundtrackById } from '../../../../shared/canvas/resources/soundtracks.js';
import { CARD_MUSIC_LIMITS, CARD_RECORD_TRACKS } from '../../../../shared/card-studio/index.js';
import { html } from '../../render/paint.js';
import { button, choiceMenu, choices, section, textInput, toggle } from '../controls.js';
import { canRecordVideo, captureMedia } from '../media/camera.js';
import { icon } from '../icons.js';
import { planNote, itemSetting } from './panel-controls.js';
import { assetDownload } from './surface-control.js';

function attachControl(api, set, key, accept, label, current, extra = []) {
  const file = html('input');
  file.type = 'file';
  file.accept = accept;
  file.hidden = true;
  file.dataset.packetUpload = key;
  file.multiple = key === 'photo';
  file.addEventListener('change', () => {
    const selected = Array.from(file.files);
    file.value = '';
    if (selected.length) void api.attachItem(key, selected);
  });
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const remove = button(t('cardStudio.packet.remove'), () => api.setItem(key, null), { icon: icon('trash', 16) });
  const download = assetDownload(api, design => design.items[key]?.assetId);
  const node = html('div', 'cs-section',
    html('div', 'cs-button-row', button(t(label), () => file.click(), { icon: icon('upload', 16) }), ...extra.filter(Boolean), remove, download.node),
    file, status);
  return set.add({ node, update(design) {
    remove.hidden = !design.items[key];
    status.textContent = current(design.items[key]);
    download.update(design);
  } });
}

// Đĩa than: giao diện cố định; người gửi chỉ đổi nhạc, tiêu đề và lời nhắn.
function soundPanel(api, set) {
  const full = html('input');
  full.type = 'file';
  full.accept = 'audio/mpeg,audio/mp4,audio/aac,audio/wav,.mp3,.m4a,.wav';
  full.hidden = true;
  full.addEventListener('change', () => {
    const file = full.files[0];
    full.value = '';
    if (file) void api.attachItem('record', file, { fullTrack: true });
  });
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.record.lead')),
    api.planLocked('music') ? planNote(api, 'cardStudio.plan.musicNote') : null,
    set.add(choices({ label: t('cardStudio.packet.music'), options: api.resourceOptions('music', CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)])),
      read: design => design.items.record?.trackId,
      write: trackId => api.setItem('record', { kind: 'record', trackId }) })),
    button(t('cardStudio.record.blank'), () => api.setItem('record', { kind: 'record', empty: true })),
    full, button(t('cardStudio.record.uploadFull'), () => full.click(), { icon: icon('upload', 16) }),
    attachControl(api, set, 'record', 'audio/*,.mp3,.wav,.m4a,.ogg', 'cardStudio.packet.uploadAudio',
      item => item?.trackId ? t(soundtrackById(item.trackId).titleKey) : t(item?.assetId ? 'cardStudio.packet.voiceReady' : 'cardStudio.packet.noAudio')),
    itemSetting(set, 'record', textInput({ label: t('cardStudio.record.title'), max: 100,
      read: design => design.items.record?.title ?? '',
      write: title => api.patchItem('record', { title }, { merge: 'record.title' }) })),
    itemSetting(set, 'record', textInput({ label: t('cardStudio.tf.recordMessage'), max: 400, multiline: true,
      read: design => design.items.record?.message ?? '',
      write: message => api.patchItem('record', { message }, { merge: 'record.message' }) })))];
}

// Nhạc nền: phát lặp từ lúc người nhận mở phong thư, cho cả thiệp chúc và thiệp mời.
// Người gửi chọn bài có sẵn hoặc tải nhạc từ máy (mp3, m4a, wav, tối đa 5 MB); nghe thử bằng Mở thử phong thư.
function musicPanel(api, set) {
  const file = html('input');
  file.type = 'file';
  file.accept = 'audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,.mp3,.m4a,.wav';
  file.hidden = true;
  file.dataset.musicUpload = '';
  file.addEventListener('change', () => {
    const [selected] = file.files;
    file.value = '';
    if (selected) void api.uploadMusic(selected);
  });
  const upload = button(t('cardStudio.music.upload'), () => file.click(), { icon: icon('upload', 16) });
  const listen = button(t('cardStudio.music.listen'), () => api.playOpen(), { icon: icon('play', 16) });
  const remove = button(t('cardStudio.music.remove'), () => api.removeMusic(), { icon: icon('trash', 16) });
  const download = assetDownload(api, design => design.music?.assetId);
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const name = textInput({ label: t('cardStudio.music.title'), max: CARD_MUSIC_LIMITS.title,
    read: design => design.music?.title ?? '', write: title => api.renameMusic(title) });
  const tracks = api.resourceOptions('music', CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)]));
  const startMuted = toggle({ label: t('cardStudio.music.startMuted'), read: design => design.music?.startMuted === true,
    write: value => api.update(design => { if (design.music) design.music.startMuted = value; }, t('cardStudio.music.history')) });
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.music.lead')),
    api.planLocked('music') ? planNote(api, 'cardStudio.plan.musicNote') : null,
    set.add(choiceMenu({ label: t('cardStudio.music.library'), options: tracks, placeholder: t('cardStudio.music.pick'),
      read: design => design.music?.trackId, write: trackId => api.setMusicTrack(trackId) })),
    set.add({ node: html('div', 'cs-section', html('div', 'cs-button-row', upload, listen, remove, download.node), file, status), update(design) {
      const music = design.music;
      const pending = api.musicPending();
      upload.disabled = pending;
      listen.hidden = remove.hidden = !music;
      download.update(design);
      status.classList.toggle('visually-hidden', !pending && Boolean(music?.trackId));
      status.textContent = pending ? t('cardStudio.music.pending')
        : music?.trackId ? t('cardStudio.music.current', { name: tracks.find(([id]) => id === music.trackId)?.[1] ?? t(soundtrackById(music.trackId).titleKey) })
          : music ? t('cardStudio.music.currentUpload', { name: music.title || t('cardStudio.music.untitled') })
            : t('cardStudio.music.none');
    } }),
    set.add({ node: startMuted.node, update(design) {
      startMuted.node.hidden = !design.music;
      startMuted.update(design);
    } }),
    set.add({ node: name.node, update(design) {
      name.node.hidden = !design.music?.assetId;
      name.update(design);
    } }),
    html('p', 'cs-panel__note', t('cardStudio.music.note')))];
}

// Nút mở camera (chụp selfie hoặc quay video) rồi gắn tệp vào vật phẩm.
function cameraButton(api, key, kind, label, iconName) {
  const node = button(t(label), async () => {
    node.disabled = true;
    try {
      const file = await captureMedia(kind);
      if (file) await api.attachItem(key, file);
    } catch (error) {
      api.reportError(error);
    } finally {
      node.disabled = false;
    }
  }, { icon: icon(iconName, 16) });
  return node;
}

// Ảnh: tải lên hoặc chụp selfie; hiện đơn giản, không khung, chạm vào chỉ phóng to.
function photoPanel(api, set) {
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.photoItem.lead')),
    attachControl(api, set, 'photo', 'image/png,image/jpeg,image/webp', 'cardStudio.photo.upload',
      item => t(item ? 'cardStudio.photoItem.ready' : 'cardStudio.packet.noPhoto'), [cameraButton(api, 'photo', 'photo', 'cardStudio.camera.selfie', 'camera')]),
    itemSetting(set, 'photo', textInput({ label: t('cardStudio.photoItem.captions'), multiline: true, max: 120,
      read: design => design.items.photo?.caption ?? '', write: caption => api.patchItem('photo', { caption }) })))];
}

// Video: cùng bố cục với Ảnh: tải từ máy hoặc quay bằng camera. Máy chủ chưa nhận video thì nút hiện nhưng khoá, kèm thông báo sắp có.
function videoPanel(api, set) {
  const lead = html('p', 'cs-panel__lead', t('cardStudio.videoItem.lead'));
  const blank = button(t('cardStudio.videoItem.blank'), () => api.setItem('video', { kind: 'video', empty: true }));
  if (!api.canUploadVideo) {
    const locked = (label, iconName) => {
      const node = button(t(label), () => {}, { icon: icon(iconName, 16) });
      node.disabled = true;
      return node;
    };
    const remove = api.design().items.video ? button(t('cardStudio.packet.remove'), () => { api.setItem('video', null); api.refreshPanel(); }, { icon: icon('trash', 16) }) : null;
    return [section(null, lead, blank,
      html('div', 'cs-button-row', locked('cardStudio.videoItem.upload', 'upload'), locked('cardStudio.camera.recordVideo', 'video'), remove),
      html('p', 'cs-soon', html('strong', '', t('cardStudio.videoItem.soonTitle')), ' ', t('cardStudio.videoItem.soon')))];
  }
  const input = html('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.hidden = true;
  input.addEventListener('change', () => {
    const [file] = input.files;
    input.value = '';
    if (file) void api.attachPoster(file);
  });
  const poster = html('img', 'cs-poster-thumb');
  poster.alt = '';
  const cover = button(t('cardStudio.tf.poster'), () => input.click(), { icon: icon('upload', 16) });
  const download = assetDownload(api, design => design.items.video?.posterId);
  return [section(null, lead, blank,
    attachControl(api, set, 'video', 'video/webm,.webm', 'cardStudio.videoItem.upload',
      item => t(item?.empty ? 'cardStudio.videoItem.noClip' : item ? 'cardStudio.tf.videoReady' : 'cardStudio.tf.videoEmpty'),
      [canRecordVideo() ? cameraButton(api, 'video', 'video', 'cardStudio.camera.recordVideo', 'video') : null]),
    set.add({ node: html('div', 'cs-section', cover, input, poster, download.node), update(design) {
      cover.hidden = !design.items.video;
      const id = design.items.video?.posterId;
      poster.hidden = !id;
      download.update(design);
      if (id) poster.src = api.assetUrl(id);
      else poster.removeAttribute('src');
    } }))];
}

export { videoPanel, musicPanel, soundPanel, photoPanel };
