import { t } from '../../../core/i18n.js';
import { assetIds } from '../../../shared/canvas/index.js';
import { CARD_LIMITS, DETAIL_LIMITS, elementId, stickerById } from '../../../shared/card-studio/index.js';
import { addPrize, prizeGroups } from '../../../shared/card-studio/random-gift.js';
import { GIFT_BOX_MODE } from './panels/random-gift-panel.js';

export function createMediaActions({
  mediaHost, signal, currentDesign, planNudge, positionAtAngle,
  find, update, pendingItems, findBlock, declareImages, declareMedia, releaseUnusedAssets, detailLabel, prizeHost,
}) {
  const photoCollection = (design, target, id) => {
    const item = target === 'card' ? find(design, id) : design.envelope.stickers.find(candidate => candidate.id === id);
    if (!item) return null;
    return ['album', 'film-album'].includes(item.props.kind) || item.props.sticker === 'instant-print' || stickerById(item.props.sticker)?.photoWindow ? item : null;
  };
  const writeItem = (key, item, mediaKind) => update((design, document) => {
    const old = design.items[key];
    if (key === 'paper' && !item) {
      const before = assetIds(document);
      delete design.items.paper;
      releaseUnusedAssets(document, before);
      return;
    }
    const previous = [old?.assetId, old?.posterId, ...(old?.photoAssetIds ?? [])].filter(Boolean);
    if (item) {
      const { x, y, packagePosition, rotation, layer, color, title, message, caption, frame, posterId, animate, tint, size, note } = old ?? {};
      const style = { record: { color, title, message }, photo: { caption, frame }, video: { posterId }, sticker: { animate, tint, size, note } }[key];
      const settings = Object.fromEntries(Object.entries({ x, y, packagePosition, rotation, layer, ...style }).filter(([, value]) => value !== undefined));
      design.items[key] = { ...settings, ...item };
    } else if (key === 'card') design.items.card.enabled = false;
    else delete design.items[key];
    if (mediaKind) {
      if (mediaKind !== 'image' && document.schemaVersion < 3)
        document.schemaVersion = document.registryVersion = 3;
      for (const id of item.photoAssetIds ?? [item.assetId]) {
        if (!document.assets.some(asset => asset.assetId === id)) document.assets.push({ assetId: id, kind: mediaKind });
      }
    }
    releaseUnusedAssets(document, previous);
  }, t('cardStudio.packet.history'));
  return {
    async uploadDetailMedia(id, files) {
      const block = findBlock(currentDesign(), id);
      if (!block || !files.length) return;
      const kind = { video: 'video', music: 'audio' }[block.type] ?? 'image';
      const upload = { video: mediaHost.uploadVideo, audio: mediaHost.uploadAudio, image: mediaHost.upload }[kind];
      if (!upload) return mediaHost.onError(new Error(t('cardStudio.tf.videoUnavailable')));
      const key = 'detail:' + id;
      if (pendingItems.has(key)) return;
      const token = Symbol();
      pendingItems.set(key, token);
      try {
        const room = block.type === 'photos' ? DETAIL_LIMITS.photos - block.assetIds.length : 1;
        if (room < 1) throw new Error(t('cardStudio.details.photoLimit', { count: DETAIL_LIMITS.photos }));
        const ids = [];
        for (const file of [...files].slice(0, room)) ids.push(await upload(file));
        if (signal.aborted || pendingItems.get(key) !== token) return;
        update((design, document) => {
          const target = findBlock(design, id);
          if (!target) return;
          if (target.type === 'photos') {
            target.assetIds = [...target.assetIds, ...ids].slice(0, DETAIL_LIMITS.photos);
            declareImages(document, ids);
            return;
          }
          const previous = target.assetId;
          target.assetId = ids[0];
          if (kind === 'image') declareImages(document, [ids[0]]);
          else declareMedia(document, ids[0], kind);
          if (previous) releaseUnusedAssets(document, [previous]);
        }, detailLabel);
      } catch (error) {
        if (!signal.aborted) mediaHost.onError(error);
      } finally {
        if (pendingItems.get(key) === token) pendingItems.delete(key);
      }
    },
    removeDetailMedia(id, assetId) {
      update((design, document) => {
        const block = findBlock(design, id);
        if (!block) return;
        if (block.type === 'photos') block.assetIds = block.assetIds.filter(item => item !== assetId);
        else if (block.assetId === assetId) block.assetId = null;
        releaseUnusedAssets(document, [assetId]);
      }, detailLabel);
    },
    async addGiftPrize(id, name, file) {
      try {
        const assetId = file ? await mediaHost.upload(file, { prizePhoto: true }) : null;
        if (signal.aborted) return false;
        const newId = elementId();
        update((design, document) => {
          const host = prizeHost(design, id);
          if (!host) return;
          // Hộp quà cũ chưa có danh sách quà: thêm kiểu quay mặc định cùng lúc.
          host.mode ??= GIFT_BOX_MODE;
          host.prizes ??= [];
          if (assetId) declareImages(document, [assetId]);
          addPrize(host.prizes, newId, name, assetId);
        }, t('cardStudio.history.element'));
        return Boolean(prizeHost(currentDesign(), id)?.prizes?.some(entry => entry.id === newId));
      } catch (error) {
        if (!signal.aborted) mediaHost.onError(error);
        return false;
      }
    },
    async setPrizePhoto(id, prizeId, file) {
      const key = 'prize:' + id + ':' + prizeId;
      const token = Symbol();
      pendingItems.set(key, token);
      try {
        const assetId = file ? await mediaHost.upload(file, { prizePhoto: true }) : null;
        if (signal.aborted || pendingItems.get(key) !== token) return;
        update((design, document) => {
          const prize = prizeGroups(prizeHost(design, id)?.prizes ?? []).find(item => item.id === prizeId);
          if (!prize) return;
          const previous = prize.assetId;
          if (assetId) declareImages(document, [assetId]);
          for (const entry of prize.entries) {
            if (assetId) entry.assetId = assetId;
            else delete entry.assetId;
          }
          if (previous) releaseUnusedAssets(document, [previous]);
        }, t('cardStudio.history.photo'));
      } catch (error) {
        if (!signal.aborted && pendingItems.get(key) === token) mediaHost.onError(error);
      } finally {
        if (pendingItems.get(key) === token) pendingItems.delete(key);
      }
    },
    // Sửa Random Gift trong Hộp quà (kiểu quay, danh sách quà); hộp cũ chưa có danh sách thì tạo rỗng trước.
    editGift(mutate) {
      update(design => {
        const gift = design.items.gift;
        if (!gift) return;
        gift.mode ??= GIFT_BOX_MODE;
        gift.prizes ??= [];
        mutate(gift);
      }, t('cardStudio.packet.history'));
    },
    clearGiftPhoto() {
      update((design, document) => {
        const gift = design.items.gift;
        if (!gift?.assetId) return;
        const previous = gift.assetId;
        delete gift.assetId;
        releaseUnusedAssets(document, [previous]);
      }, t('cardStudio.packet.history'));
    },
    setItem(key, item) {
      if (key === 'record' && item) void planNudge('music');
      pendingItems.delete(key);
      if (key === 'video' && !item) pendingItems.delete('poster');
      writeItem(key, item, key === 'sticker' && item?.assetId ? 'image' : undefined);
    },
    patchItem(key, fields, options) {
      update(design => { if (design.items[key]) Object.assign(design.items[key], fields); }, t('cardStudio.packet.history'), options);
    },
    rotateItem(kind, rotation) {
      const position = positionAtAngle(kind, rotation);
      this.patchItem(kind, { ...position, rotation }, { merge: 'item.rotation.' + kind });
    },
    async attachPoster(file) {
      const token = Symbol();
      pendingItems.set('poster', token);
      try {
        const assetId = await mediaHost.upload(file);
        if (signal.aborted || pendingItems.get('poster') !== token) return;
        update((design, document) => {
          const video = design.items.video;
          if (!video) return;
          const previous = video.posterId;
          video.posterId = assetId;
          declareImages(document, [assetId]);
          if (previous) releaseUnusedAssets(document, [previous]);
        }, t('cardStudio.packet.history'));
      } catch (error) {
        if (!signal.aborted) mediaHost.onError(error);
      } finally {
        if (pendingItems.get('poster') === token) pendingItems.delete('poster');
      }
    },
    async attachItem(key, file, { fullTrack = false } = {}) {
      if (key === 'record') void planNudge('music');
      const files = Array.isArray(file) ? file : [file];
      if (files.length > (key === 'photo' ? CARD_LIMITS.printPhotos : 1)) return mediaHost.onError(new Error(t('cardStudio.print.limit')));
      if (!files.length) return;
      if (pendingItems.has(key)) return;
      const token = Symbol();
      const kind = { record: fullTrack ? 'music' : 'audio', video: 'video', photo: 'image' }[key];
      const upload = { audio: mediaHost.uploadAudio, music: mediaHost.uploadMusic, video: mediaHost.uploadVideo, image: mediaHost.upload }[kind];
      pendingItems.set(key, token);
      try {
        const ids = [];
        for (const input of files) {
          if (signal.aborted || pendingItems.get(key) !== token) return;
          ids.push(await upload(input));
        }
        if (signal.aborted || pendingItems.get(key) !== token) return;
        writeItem(key, { kind: key, assetId: ids[0], ...(fullTrack ? { fullTrack: true } : {}), ...(ids.length > 1 ? { photoAssetIds: ids } : {}) }, kind);
      } catch (error) {
        mediaHost.onError(error);
      } finally {
        if (pendingItems.get(key) === token) pendingItems.delete(key);
      }
    },
    assetUrl: mediaHost.assetUrl,
    canUploadVideo: Boolean(mediaHost.uploadVideo),
    async uploadPrints(target, id, files) {
      if (!files.length) return;
      const sticker = photoCollection(currentDesign(), target, id);
      if (!sticker) return;
      const frame = Boolean(stickerById(sticker.props.sticker)?.photoWindow);
      const video = files[0].type.startsWith('video/') || /\.webm$/i.test(files[0].name);
      if ((frame && files.length !== 1) || (video && (!frame || !mediaHost.uploadVideo))) return;
      const upload = video ? mediaHost.uploadVideo : mediaHost.upload;
      if (files.length > CARD_LIMITS.printPhotos) return mediaHost.onError(new Error(t('cardStudio.print.limit')));
      const key = `prints:${target}:${id}`;
      const token = Symbol();
      pendingItems.set(key, token);
      try {
        const ids = [];
        for (const file of files) {
          if (signal.aborted || pendingItems.get(key) !== token) return;
          ids.push(await upload(file));
        }
        if (signal.aborted || pendingItems.get(key) !== token || !photoCollection(currentDesign(), target, id)) return;
        update((design, document) => {
          const camera = photoCollection(design, target, id);
          const previous = [...(camera.props.photoAssetIds ?? []), camera.props.videoAssetId].filter(Boolean);
          if (video) {
            delete camera.props.photoAssetIds;
            camera.props.videoAssetId = ids[0];
            if (document.schemaVersion < 3) document.schemaVersion = document.registryVersion = 3;
            if (!document.assets.some(asset => asset.assetId === ids[0]))
              document.assets.push({ assetId: ids[0], kind: 'video' });
          } else {
            delete camera.props.videoAssetId;
            camera.props.photoAssetIds = [...new Set(ids)];
            declareImages(document, camera.props.photoAssetIds);
          }
          releaseUnusedAssets(document, previous);
        }, t('cardStudio.history.photo'));
      } catch (error) {
        if (!signal.aborted && pendingItems.get(key) === token) mediaHost.onError(error);
      } finally {
        if (pendingItems.get(key) === token) pendingItems.delete(key);
      }
    },
    editPrint(target, id, assetId, earlier) {
      pendingItems.delete(`prints:${target}:${id}`);
      update((design, document) => {
        const camera = photoCollection(design, target, id);
        if (!earlier && assetId && camera?.props.videoAssetId === assetId) {
          delete camera.props.videoAssetId;
          releaseUnusedAssets(document, [assetId]);
          return;
        }
        const ids = camera?.props.photoAssetIds ?? [];
        const index = ids.indexOf(assetId);
        if (index < 0) return;
        if (!earlier) releaseUnusedAssets(document, ids.splice(index, 1));
        else if (index > 0) [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
      }, t('cardStudio.history.photo'));
    },
  };
}
