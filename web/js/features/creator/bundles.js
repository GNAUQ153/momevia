import { currentLocale, formatCurrency } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { node, trapDialog } from '../../ui/editor-dom.js';
import { creatorCopy as c } from './copy.js';
import { bindEffectPreview, effectThumb } from './effect-preview.js';

const path = '/designs/creator/bundles';
const adminPath = '/designs/admin/community/bundles';
const bi = (vi, en) => currentLocale() === 'vi' ? vi : en;
const statuses = {
  draft: ['Bản nháp', 'Draft'], pending: ['Chờ duyệt', 'In review'], approved: ['Đã duyệt', 'Approved'],
  changes: ['Cần chỉnh sửa', 'Changes requested'], rejected: ['Từ chối', 'Rejected'],
  published: ['Đã công bố', 'Published'], hidden: ['Đã ẩn', 'Hidden'],
};
const types = { work: ['Mẫu thiệp', 'Card template'], sticker: ['Sticker', 'Sticker'],
  image: ['Ảnh', 'Image'], effect: ['Hiệu ứng', 'Effect'] };
export const bundleItemType = kind => Object.hasOwn(types, kind) ? bi(...types[kind]) : '';
const caption = item => [bundleItemType(item.kind), item.title].filter(Boolean).join(' · ');
const button = (action, label, primary = false) =>
  `<button type="button" class="btn btn--${primary ? 'dark' : 'outline'}" data-bundle="${action}">${label}</button>`;
const itemKey = item => item.kind + ':' + item.id;

function preview(item, review) {
  const id = encodeURIComponent(item.id);
  const url = review ? `${adminPath}/${encodeURIComponent(review)}/items/${id}`
    : `/designs/creator/bundle-items/${encodeURIComponent(item.kind)}/${id}`;
  const img = `<img class="creator-artwork-image" src="/api${url}" alt="${e(caption(item))}" loading="lazy">`;
  return effectThumb(item.effect, img);
}

function fields(edit) {
  const field = (key, label, extra) => `<label class="creator-field">${label}
    <input name="${key}" value="${e(edit[key])}" ${extra}></label>`;
  return `${field('title', bi('Tên gói', 'Bundle name'), 'required minlength="2" maxlength="80"')}
      <label class="creator-field">${bi('Mô tả', 'Description')}<textarea name="description" maxlength="600">${e(edit.description)}</textarea></label>
      <div class="creator-work-properties">
        ${field('topic', bi('Chủ đề', 'Topic'), 'maxlength="50"')}
        ${field('style', bi('Phong cách', 'Style'), 'maxlength="50"')}
        ${field('priceVnd', bi('Giá cả gói (VND)', 'Bundle price (VND)'), 'required type="number" min="0" max="999999999" step="1"')}
      </div>`;
}

export function openBundles(trigger, { api, signal, asset }) {
  if (signal?.aborted || !trigger?.isConnected) return;
  const life = new AbortController();
  const feedback = node('p', { role: 'status', tabindex: '-1' });
  const host = node('div');
  const closeButton = node('button', { type: 'button', class: 'btn btn--outline' }, c('dialogClose'));
  const dialog = node('dialog', { class: 'creator-page creator-library', 'aria-labelledby': 'creator-bundles-title' },
    node('div', { class: 'creator-library__content' },
      node('header', { class: 'creator-library__header' },
        node('h2', { id: 'creator-bundles-title' }, c('bundlesTitle')), closeButton),
      feedback, host));
  document.body.append(dialog);
  const close = trapDialog(dialog, null, { signal, lifetime: life });
  closeButton.addEventListener('click', close, { signal: life.signal });
  bindEffectPreview(host, life.signal);
  let data;
  let busy = false;
  let edit;
  const reset = bundle => {
    edit = bundle ? { ...bundle, items: [...bundle.items], rights: Boolean(bundle.rightsAt) }
      : { id: null, revision: 0, title: '', description: '', topic: '', style: '', priceVnd: '', items: [], rights: false };
  };
  reset();
  const candidate = key => data.candidates.find(item => itemKey(item) === key);
  function render() {
    const owner = data.bundles.find(row => row.id === edit.id);
    const available = data.candidates.filter(item => !edit.items.some(selected => itemKey(selected) === itemKey(item)));
    host.innerHTML = `<div class="creator-actions">${data.bundles.map(row => `<button type="button" class="btn btn--outline" data-bundle-id="${e(row.id)}"
      aria-pressed="${row.id === edit.id}">${e(row.title)}</button>`).join('')}${data.canEdit ? button('new', bi('Tạo gói', 'Create bundle')) : ''}</div>
      <p class="creator-help">${c('bundleScope')}</p>
      ${data.canEdit ? '' : `<p role="status">${bi('Quyền bán đang tạm dừng hoặc chưa được duyệt. Bạn vẫn có thể ngừng bán gói đã công bố.',
        'Selling is paused or has yet to be approved. You can still unpublish existing bundles.')}</p>`}
      ${owner ? `<p>${bi(...(statuses[owner.status] || statuses.draft))} · ${c('revision')} ${owner.revision}
        ${owner.publishedVersionId ? ' · ' + bi('Có phiên bản công khai', 'A published version is available') : ''}</p>` : ''}
      ${owner?.reason ? `<p role="status">${e(owner.reason)}</p>` : ''}
      ${data.canEdit || owner ? `<form class="creator-fields" data-bundle-form>
        <fieldset class="creator-fields"${data.canEdit ? '' : ' disabled'}>${fields(edit)}
        <label class="creator-field">${bi('Thêm từ thư viện và tác phẩm', 'Add from library and works')}
          <select name="candidate"><option value="">${bi('Chọn thành phần', 'Choose an item')}</option>
          ${available.map(item => `<option value="${e(itemKey(item))}">${e(caption(item))}</option>`).join('')}</select></label>
        ${button('add', bi('Thêm vào gói', 'Add to bundle'))}
        <ol class="creator-sticker-grid">${edit.items.map((item, index) => {
          const latest = candidate(itemKey(item));
          const note = owner?.itemReviews?.find(row => row.id === item.id)?.reason;
          return `<li class="creator-sticker" data-bundle-index="${index}">${preview(item)}
            <p>${e(caption(item))}${index === 0 ? ' · ' + bi('Bìa gói', 'Bundle cover') : ''}</p>
            ${latest?.revision !== item.revision ? `<p role="status">${bi('Mục đã đổi hoặc không còn đủ điều kiện.', 'This item changed or is unavailable.')}</p>` : ''}
            ${note ? `<p>${e(note)}</p>` : ''}
            <div class="creator-actions">${index ? button('up', bi('Lên', 'Move up')) : ''}${button('remove', bi('Bỏ mục', 'Remove item'))}</div>
          </li>`;
        }).join('')}</ol>
        <label><input type="checkbox" name="rights" required${edit.rights ? ' checked' : ''}> ${c('workRights')}</label>
        <div class="creator-actions"><button class="btn btn--dark" type="submit">${bi('Lưu nháp gói', 'Save bundle draft')}</button></div>
        </fieldset>
      </form>` : ''}
      ${owner ? `<div class="creator-actions">${data.canEdit && owner.status === 'draft' ? button('submit', bi('Gửi duyệt bản đã lưu', 'Submit saved version')) : ''}
        ${data.canEdit && owner.status === 'approved' ? button('publish', bi('Công bố gói', 'Publish bundle')) : ''}
        ${owner.publishedVersionId ? button('hide', bi('Ngừng bán gói', 'Stop selling bundle')) : ''}</div>` : ''}`;
  }

  function message(value) {
    if (!life.signal.aborted) { feedback.textContent = value; feedback.focus({ preventScroll: true }); }
  }
  async function load() {
    feedback.textContent = c('worksLoading');
    try {
      data = await api.get(path, { signal: life.signal });
      if (life.signal.aborted) return;
      const initial = data.candidates.find(item => item.kind === 'sticker' && item.id === asset?.id);
      if (initial) edit.items.push(initial);
      feedback.textContent = asset && !initial ? c('bundleItemUnavailable') : '';
      render();
    } catch {
      if (!life.signal.aborted) {
        message(c('worksError'));
        host.innerHTML = button('retry', c('retry'));
      }
    }
  }
  async function modify(url, input) {
    if (busy) return;
    closeButton.disabled = busy = true;
    host.inert = true;
    try {
      const result = await api.post(url, input, { signal: life.signal });
      if (life.signal.aborted) return;
      const { bundle } = result;
      data.bundles = [bundle, ...data.bundles.filter(row => row.id !== bundle.id)];
      reset(bundle);
      render();
      message(c('workSaved'));
    } catch (error) {
      message(error.status === 409 ? c('workConflict') : c('workSaveError'));
    } finally {
      closeButton.disabled = busy = false;
      host.inert = false;
    }
  }
  host.addEventListener('input', event => {
    const control = event.target;
    if (!control.form?.matches('[data-bundle-form]')) return;
    if (['title', 'description', 'topic', 'style', 'priceVnd'].includes(control.name)) edit[control.name] = control.value;
    if (control.name === 'rights') edit.rights = control.checked;
  }, { signal: life.signal });
  host.addEventListener('submit', event => {
    event.preventDefault();
    if (!event.target.matches('[data-bundle-form]') || !data?.canEdit) return;
    const priceVnd = event.target.elements.priceVnd.valueAsNumber;
    const { id, revision, title, description, topic, style, items, rights } = edit;
    if (!Number.isSafeInteger(priceVnd) || priceVnd < 0 || priceVnd > 999999999) return;
    void modify(path, { id, expectedRevision: revision, title, description, topic, style, priceVnd,
      rights, items: items.map(({ kind, id, revision }) => ({ kind, id, revision })) });
  }, { signal: life.signal });
  host.addEventListener('click', event => {
    const control = event.target.closest('[data-bundle], [data-bundle-id]');
    if (!control || busy) return;
    const action = control.dataset.bundle;
    if (action === 'retry') return void load();
    if (action === 'new' || control.dataset.bundleId) {
      reset(data.bundles.find(row => row.id === control.dataset.bundleId));
      render();
      if (data.canEdit) host.querySelector('[name=title]')?.focus();
      else host.querySelector('[data-bundle-id][aria-pressed="true"]')?.focus();
    }
    if (action === 'add') {
      const item = candidate(host.querySelector('[name=candidate]').value);
      if (item) { edit.items.push(item); render(); host.querySelector('[name=candidate]').focus(); }
    }
    if (action === 'remove' || action === 'up') {
      const index = Number(control.closest('[data-bundle-index]').dataset.bundleIndex);
      const [item] = edit.items.splice(index, 1);
      if (action === 'up') edit.items.splice(index - 1, 0, item);
      render();
      host.querySelector('[name=candidate]').focus();
    }
    if (['submit', 'publish', 'hide'].includes(action) && edit.id) {
      if (action !== 'hide' && !data.canEdit) return;
      const prompt = action === 'hide' ? bi('Ngừng bán mới và giữ quyền đã mua?', 'Stop new sales and preserve purchases?')
        : action === 'submit' ? bi('Gửi duyệt nội dung và giá của bản đã lưu?', 'Submit the saved items and price for review?')
          : bi('Công bố đúng phiên bản gói đã duyệt?', 'Publish this approved bundle version?');
      if (!globalThis.confirm(prompt)) return;
      void modify(path + '/' + encodeURIComponent(edit.id) + '/' + action, {
        expectedRevision: edit.revision,
        ...(action === 'submit' ? { confirmed: true } : action === 'publish' ? { versionId: edit.versionId } : {}),
      });
    }
  }, { signal: life.signal });
  dialog.addEventListener('cancel', event => {
    if (!busy) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, { capture: true, signal: life.signal });
  void load();
}

export async function mountBundleReviews(host, { api, signal, counts }) {
  bindEffectPreview(host, signal);
  let busy = false;
  let rows = [];
  const results = node('div');
  const feedback = node('p', { role: 'status' });
  host.replaceChildren(feedback, results);
  async function load() {
    const { bundles } = await api.get('/designs/admin/community/reviews', { signal });
    if (signal.aborted) return;
    rows = bundles ?? [];
    counts({ bundles: rows.filter(row => row.status === 'pending').length });
    results.innerHTML = rows.length ? rows.map(row => `<article class="creator-panel">
      <h2>${e(row.title)}</h2><p>@${e(row.handle || '')} · ${formatCurrency(row.priceVnd)} · ${bi(...statuses[row.status])}</p>
      <p>${e(row.description)}</p><p class="creator-help">${c('bundleScope')}</p>
      <form class="creator-fields" data-bundle-review="${e(row.id)}">
        <div class="creator-sticker-grid">${row.items.map((item, index) => `<section class="creator-sticker">
          ${preview(item, row.id)}<h3>${e(caption(item))}</h3>
          ${row.status === 'pending' ? `<label class="creator-field">${bi('Quyết định cho mục', 'Item decision')}
            <select name="item-${index}" required><option value="">${bi('Chọn', 'Choose')}</option>
              <option value="approve">${bi('Duyệt', 'Approve')}</option>
              <option value="changes">${bi('Yêu cầu sửa', 'Request changes')}</option>
              <option value="reject">${bi('Từ chối', 'Reject')}</option>
            </select></label><label class="creator-field">${bi('Lý do theo mục', 'Item reason')}
              <input name="reason-${index}" maxlength="300"></label>` : ''}
          </section>`).join('')}</div>
          <label class="creator-field">${bi('Lý do cho gói', 'Bundle reason')}<textarea name="reason" maxlength="300" required></textarea></label>
          <div class="creator-actions">${(row.status === 'pending' ? ['approve', 'changes', 'reject'] : ['hide']).map(value =>
            `<button type="submit" class="btn btn--outline" value="${value}">${bi(...statuses[value === 'approve' ? 'approved' : value === 'reject' ? 'rejected' : value === 'hide' ? 'hidden' : 'changes'])}</button>`).join('')}</div>
      </form></article>`).join('') : `<p>${c('worksEmpty')}</p>`;
  }
  host.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-bundle-review]')) return;
    event.preventDefault();
    const row = rows.find(item => item.id === form.dataset.bundleReview);
    if (!row || busy) return;
    const fields = new FormData(form);
    const decision = event.submitter.value;
    busy = results.inert = true;
    try {
      await api.post(adminPath + '/' + encodeURIComponent(row.id) + '/decision', {
        decision, expectedRevision: row.revision, reason: fields.get('reason').trim(),
        ...(decision === 'hide' ? {} : { items: row.items.map((item, index) => ({
          id: item.id, decision: fields.get('item-' + index), reason: fields.get('reason-' + index).trim(),
        })) }),
      }, { signal });
      await load();
      feedback.textContent = c('workSaved');
    } catch { if (!signal.aborted) feedback.textContent = c('workSaveError'); }
    finally { busy = results.inert = false; }
  }, { signal });
  await load();
  return load;
}
