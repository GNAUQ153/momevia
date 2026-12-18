// Ô nhập mã giảm giá trong hộp thoại mua gói. Máy chủ kiểm tra mã; ô này chỉ giữ mã đã áp và báo lỗi cạnh ô nhập.
import { t } from '../../core/i18n.js';
import { node } from '../canvas-editor/dom.js';

/**
 * @param {{check: (code: string) => Promise<{code: string, percent: number}>, onChange: () => void, signal: AbortSignal}} options
 * `onChange` chạy mỗi khi mã được áp, được bỏ hoặc đang kiểm tra, để hộp thoại vẽ lại số tiền.
 */
export function createVoucherField({ check, onChange, signal }) {
  let voucher = null;
  let busy = false;
  let locked = false;
  const input = node('input', { type: 'text', id: 'card-plan-voucher', class: 'card-plan-voucher__input', maxlength: '40', autocomplete: 'off',
    autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'done', placeholder: t('cardPlan.voucher.placeholder'),
    'aria-describedby': 'card-plan-voucher-message' });
  const apply = node('button', { type: 'button', class: 'card-plan-voucher__button' }, t('cardPlan.voucher.apply'));
  const form = node('div', { class: 'card-plan-voucher__form' }, input, apply);
  const name = node('strong', { class: 'card-plan-voucher__code' });
  const remove = node('button', { type: 'button', class: 'card-plan-voucher__remove' }, t('cardPlan.voucher.remove'));
  const applied = node('div', { class: 'card-plan-voucher__applied', hidden: true }, name, remove);
  const message = node('p', { class: 'card-plan-voucher__message', id: 'card-plan-voucher-message', role: 'status' });
  const element = node('div', { class: 'card-plan-voucher' },
    node('label', { for: 'card-plan-voucher', class: 'card-plan-voucher__label' }, t('cardPlan.voucher.label')), form, applied, message);

  function sync(text = '', failed = false) {
    form.hidden = Boolean(voucher);
    applied.hidden = !voucher;
    name.textContent = voucher ? t('cardPlan.voucher.applied', voucher) : '';
    input.disabled = apply.disabled = busy || locked;
    remove.disabled = locked;
    input.setAttribute('aria-invalid', String(failed));
    message.classList.toggle('is-error', failed);
    message.textContent = text;
    onChange();
  }

  async function run() {
    const code = input.value.trim();
    if (busy || locked || voucher) return;
    if (!code) {
      input.focus();
      return;
    }
    busy = true;
    sync(t('cardPlan.voucher.checking'));
    let failure = null;
    try { voucher = await check(code); }
    catch (error) { failure = error; }
    if (signal.aborted) return;
    busy = false;
    sync(failure ? failure.message : '', Boolean(failure));
    if (failure) input.focus();
    else remove.focus();
  }

  apply.addEventListener('click', run, { signal });
  // Ô nằm trong form thanh toán: Enter chỉ áp mã, không gửi đơn.
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    void run();
  }, { signal });
  remove.addEventListener('click', () => {
    voucher = null;
    input.value = '';
    sync();
    input.focus();
  }, { signal });

  return {
    element,
    get voucher() { return voucher; },
    get busy() { return busy; },
    /** Đã gõ mã mà chưa bấm Áp dụng. */
    get typed() { return !voucher && Boolean(input.value.trim()); },
    apply: run,
    /** Áp lại mã cũ khi hộp thoại mở lại. */
    restore(code) {
      input.value = code;
      void run();
    },
    lock(value) {
      locked = value;
      input.disabled = apply.disabled = busy || locked;
      remove.disabled = locked;
    },
    /** Máy chủ từ chối mã lúc tạo đơn: bỏ mã, giữ chữ đã gõ và báo lý do. */
    reject(text) {
      input.value = voucher?.code ?? input.value;
      voucher = null;
      sync(text, true);
      input.focus();
    },
  };
}
