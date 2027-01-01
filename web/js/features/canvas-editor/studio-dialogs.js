import { message } from '../../core/i18n.js';
import { node, trapDialog } from './dom.js';

// Không tự gửi lại. Lệnh được truyền vào giữ nguyên nội dung và mã của lần thử đầu.
export async function withNetworkRetry(run, phase, context) {
  while (true) {
    try { return await run(); }
    catch (error) {
      if (context.signal.aborted || ![0, 502, 503, 504].includes(error.status)) throw error;
      const choice = await choose(context, 'editor.network.title', [
        ['retry', 'common.actions.retry'], ['cancel', 'editor.actions.back'],
      ], message(`editor.network.${phase}`));
      if (choice !== 'retry' || context.signal.aborted) throw error;
    }
  }
}

export function studioGuide(context, invitation) {
  return choose(context, 'editor.guide.title', [
    ['content', 'editor.guide.content', 'editor.guide.contentHint'],
    ...(invitation ? [['event', 'editor.guide.event', 'editor.guide.eventHint']] : []),
    ['preview', 'editor.guide.preview', 'editor.guide.previewHint'],
    ['close', 'editor.guide.return', 'editor.guide.sendHint'],
  ]);
}

function choose({ dialogs, signal }, title, choices, detail) {
  if (signal.aborted) return Promise.resolve(null);
  return new Promise(resolve => {
    let selected = null;
    const dialog = node('dialog', { class: 'editor-preview-dialog cs-step-dialog', 'aria-labelledby': 'cs-step-title' },
      node('h2', { id: 'cs-step-title' }, message(title)),
      detail ? node('p', {}, detail) : null);
    if (title === 'editor.guide.title') {
      dialog.append(node('details', { class: 'cs-settings-fold' },
        node('summary', {}, message('cardStudio.tools.tips')),
        node('p', {}, message('cardStudio.tools.pick')),
        node('p', {}, message('cardStudio.tools.snap')),
        node('p', {}, message('cardStudio.tools.zoom'))));
    }
    for (const [value, label, hint] of choices) {
      const button = node('button', { type: 'button', 'data-step': value },
        node('strong', {}, message(label)), hint ? node('span', {}, message(hint)) : null);
      button.addEventListener('click', () => { selected = value; close(); });
      dialog.append(button);
    }
    document.body.append(dialog);
    dialogs.add(dialog);
    const close = trapDialog(dialog, () => {
      dialogs.delete(dialog);
      resolve(selected);
    }, { signal });
  });
}
