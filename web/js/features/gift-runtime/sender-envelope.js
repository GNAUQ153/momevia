import { message, setAttr, setText } from '../../core/i18n.js';
import { playThreeOpening } from './three-opening.js';
import { createLetterPacket } from '../../ui/letter-packet.js';

export function mountSenderEnvelope(shell, stage, { motion, signal, coverIllustration, onRead }) {
  const section = document.createElement('section');
  section.className = 'gift-letter-opening';
  section.setAttribute('aria-labelledby', 'gift-letter-opening-title');

  const title = document.createElement('h2');
  title.id = 'gift-letter-opening-title';
  title.tabIndex = -1;
  setText(title, message('sender.wrap.received'));

  const packet = createLetterPacket();
  const actions = document.createElement('div');
  actions.className = 'gift-letter-opening__actions';

  const button = (key, action) => {
    const control = document.createElement('button');
    control.type = 'button';
    control.dataset.letterAction = action;
    setText(control, message(key));
    actions.append(control);
    return control;
  };

  const open = button('sender.wrap.open', 'open');
  const skip = button('sender.wrap.skip', 'skip');
  section.append(title, packet.desk, actions);
  shell.insertBefore(section, stage);

  let pending = null, wrap;
  const complete = () => {
    if (section.hidden || signal.aborted) return;
    pending?.abort();
    pending = null;
    section.hidden = true;
    delete shell.dataset.letterClosed;
    onRead();
  };
  open.addEventListener('click', async () => {
    if (pending || signal.aborted) return;
    if (!motion.enabled() || document.hidden) {
      complete();
      return;
    }
    const controller = pending = new AbortController();
    const active = AbortSignal.any([signal, controller.signal]);
    open.disabled = true;
    const played = await playThreeOpening(open, {
      kind: 'wedding', wrap, illustration: coverIllustration(),
    }, { motion, signal: active });
    if (active.aborted) return;
    if (played || !motion.enabled() || document.hidden) {
      complete();
      return;
    }
    const options = { duration: 480, easing: 'ease-out', fill: 'both' };
    await Promise.allSettled([
      motion.run(packet.flap, [{ transform: 'rotateX(0)' }, { transform: 'rotateX(145deg)' }], options, active),
      motion.run(packet.seal, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(.85)' }], options, active),
      motion.run(packet.insert, [{ transform: 'translateY(0)' }, { transform: 'translateY(-52%)' }], options, active),
    ]);
    if (!active.aborted) complete();
  }, { signal });
  skip.addEventListener('click', complete, { signal });

  function reset({ focus = false } = {}) {
    pending?.abort();
    pending = null;
    open.disabled = false;
    section.hidden = false;
    shell.dataset.letterClosed = 'true';
    if (focus) title.focus();
  }

  reset();
  return {
    reset,
    update(options, recipient) {
      wrap = options;
      packet.update(options, recipient);
      setAttr(title, 'aria-label', recipient ? message('sender.wrap.receivedFor', { name: recipient }) : message('sender.wrap.received'));
    },
    get closed() { return !section.hidden; },
  };
}
