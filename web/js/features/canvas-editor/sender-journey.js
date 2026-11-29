import { message, setText } from '../../core/i18n.js';
import { displayRecipient } from '../../shared/recipient-naming.js';
import { visibleBindingKeys } from '../../shared/canvas/personalization.js';
import { defaultWrap, wrapChoices } from '../../shared/canvas/sender-wrap.js';
import { createLetterPacket } from '../../ui/letter-packet.js';
import { node } from './dom.js';

export function createSenderJourney({ canWrap, content, onWrap, onPreview, onCard }) {
  const steps = canWrap ? ['write', 'wrap', 'review'] : ['write', 'review'];
  let step = 'write';
  let look = 'card';
  let active = false;
  let lastWrap = defaultWrap;

  const controls = steps.map((key, index) => node('button', {
    type: 'button', 'data-sender-step': key, 'aria-controls': key === 'write' ? content.id : 'sender-' + key,
  }, node('span', { class: 'sender-step__number', 'aria-hidden': 'true' }, String(index + 1)),
  message('sender.step.' + key)));
  const nav = node('nav', { class: 'sender-steps', 'aria-label': message('sender.steps') }, ...controls);

  const enabled = node('input', { type: 'checkbox', id: 'sender-wrap-enabled' });
  const wrapFields = node('div', { class: 'sender-wrap-options' });
  const swatches = [];
  for (const [group, options] of Object.entries(wrapChoices)) {
    const groupControls = options.map(option => {
      const control = node('button', { type: 'button', class: 'sender-choice', 'aria-pressed': 'false',
        'data-wrap-group': group, 'data-wrap-value': option,
      }, node('span', { class: 'sender-choice__swatch', 'aria-hidden': 'true' }), message('sender.option.' + group + '.' + option));
      control.addEventListener('click', () => onWrap({ ...lastWrap, [group]: option }));
      swatches.push(control);
      return control;
    });
    wrapFields.append(node('fieldset', { class: 'sender-wrap-group' },
      node('legend', {}, message('sender.option.' + group)),
      node('div', { class: 'sender-wrap-group__choices' }, ...groupControls)));
  }
  enabled.addEventListener('change', () => onWrap(enabled.checked ? { ...lastWrap } : undefined));
  const smallPacket = createLetterPacket();
  const smallPreview = node('div', { class: 'sender-small-preview' }, smallPacket.desk);
  const wrap = node('section', { class: 'sender-panel', id: 'sender-wrap', hidden: true },
    node('h2', {}, message('sender.step.wrap')),
    node('p', {}, message('sender.wrap.hint')),
    node('label', { class: 'sender-wrap-toggle' }, enabled, message('sender.wrap.use')),
    smallPreview,
    wrapFields,
  );

  const progress = node('ul', { class: 'sender-review-list' });
  const review = node('section', { class: 'sender-panel', id: 'sender-review', hidden: true },
    node('h2', {}, message('sender.step.review')),
    node('p', {}, message('sender.review.hint')),
    progress,
  );
  const next = node('button', { class: 'sender-next', type: 'button' });
  const footer = node('div', { class: 'sender-continue' }, next);
  const guide = node('div', { class: 'sender-guide', hidden: true },
    node('h2', { class: 'sender-guide__heading' }, message('sender.title')),
    nav,
  );

  const packet = createLetterPacket();
  const envelopeView = node('div', { class: 'sender-envelope-preview', hidden: true }, packet.desk);
  const cardTab = node('button', { type: 'button', 'aria-pressed': 'true' }, message('sender.look.card'));
  const wrapTab = node('button', { type: 'button', 'aria-pressed': 'false' }, message('sender.look.wrap'));
  const lookBar = node('div', { class: 'sender-look', hidden: true },
    node('h2', {}, message('sender.look.title')),
    node('div', { class: 'sender-look__switch', role: 'group', 'aria-label': message('sender.look.title') }, cardTab, wrapTab),
  );

  function sync() {
    guide.hidden = !active;
    footer.hidden = !active;
    if (active) content.hidden = step !== 'write';
    wrap.hidden = !active || step !== 'wrap';
    review.hidden = !active || step !== 'review';
    lookBar.hidden = !active;
    wrapTab.hidden = !canWrap;
    const showEnvelope = active && canWrap && look === 'wrap';
    const stage = envelopeView.parentElement;
    if (stage) stage.classList.toggle('shows-sender-wrap', showEnvelope);
    envelopeView.hidden = !showEnvelope;
    cardTab.setAttribute('aria-pressed', String(!showEnvelope));
    wrapTab.setAttribute('aria-pressed', String(showEnvelope));
    for (const control of controls) {
      if (control.dataset.senderStep === step) control.setAttribute('aria-current', 'step');
      else control.removeAttribute('aria-current');
    }
    setText(next, message(step === 'review' ? 'editor.mode.recipientPreview' : 'sender.step.next.' + steps[steps.indexOf(step) + 1]));
  }

  function select(key) {
    step = key;
    look = key === 'wrap' ? 'wrap' : 'card';
    sync();
    if (look === 'card') onCard();
  }
  for (const control of controls) control.addEventListener('click', () => select(control.dataset.senderStep));
  next.addEventListener('click', () => {
    if (step === 'review') onPreview();
    else {
      select(steps[steps.indexOf(step) + 1]);
      controls.find(control => control.dataset.senderStep === step)?.focus();
    }
  });
  cardTab.addEventListener('click', () => { look = 'card'; sync(); onCard(); });
  wrapTab.addEventListener('click', () => { look = 'wrap'; sync(); });

  let reviewSignature;
  function update(canvas) {
    if (canvas.senderWrap) lastWrap = canvas.senderWrap;
    enabled.checked = Boolean(canvas.senderWrap);
    wrapFields.hidden = !enabled.checked;
    const config = lastWrap;
    for (const control of swatches)
      control.setAttribute('aria-pressed', String(config[control.dataset.wrapGroup] === control.dataset.wrapValue));
    const recipient = displayRecipient(canvas);
    packet.update(config, recipient);
    smallPacket.update(config, recipient);
    const rows = [...visibleBindingKeys(canvas)].map(key => [key, Boolean(canvas.bindings[key].value.trim())]);
    if (canWrap) rows.push(['wrap', Boolean(canvas.senderWrap)]);
    const signature = JSON.stringify(rows);
    if (signature === reviewSignature) return;
    reviewSignature = signature;
    progress.replaceChildren(...rows.map(([key, ready]) => node('li', { 'data-ready': String(ready) },
      message(key === 'wrap' ? 'sender.step.wrap' : 'editor.binding.' + key),
      node('span', {}, message(key === 'wrap' ? (ready ? 'sender.review.wrapped' : 'sender.review.optional')
        : ready ? 'sender.review.filled' : 'sender.review.empty')))));
  }

  return {
    guide, wrap, review, footer, lookBar, envelopeView, update,
    showWrite() {
      if (active) select('write');
    },
    activate(mode) {
      active = mode;
      sync();
    },
  };
}
