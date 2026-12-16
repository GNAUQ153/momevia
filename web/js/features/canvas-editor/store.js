// Document commands are independent of DOM, network and editor view state.
export function createEditorStore(design, { historyLimit = 60 } = {}) {
  let value = structuredClone({
    title: design.title,
    document: design.document,
  });
  let sequence = 0;
  let mergeKey = null;
  const undo = [],
    redo = [],
    listeners = new Set();
  const emit = (kind, label) => {
    sequence++;
    for (const fn of listeners) fn({ kind, label, sequence });
  };
  function replace(
    next,
    label = "Chỉnh sửa",
    { record = true, merge = null } = {},
  ) {
    if (JSON.stringify(next) === JSON.stringify(value)) return false;
    if (record) {
      if (!merge || merge !== mergeKey) {
        undo.push(structuredClone(value));
        if (undo.length > historyLimit) undo.shift();
      }
      // Mọi chỉnh sửa mới đều tạo một nhánh lịch sử mới, kể cả khi đang gộp.
      redo.length = 0;
    } else {
      // Đồng bộ lại bản authoritative: tuyệt đối không Undo về snapshot cũ.
      undo.length = 0;
      redo.length = 0;
    }
    mergeKey = record ? merge : null;
    value = structuredClone(next);
    emit("change", label);
    return true;
  }
  return {
    get: () => value,
    get sequence() {
      return sequence;
    },
    update(mutate, label, options) {
      const next = structuredClone(value);
      mutate(next);
      return replace(next, label, options);
    },
    replace,
    integrate(next, rebase) {
      // History is local. Move each safe undo/redo step onto the new document.
      // Stop at the first step that would undo another device's work.
      for (const stack of [undo, redo]) {
        for (let i = stack.length - 1; i >= 0; i--) {
          const item = rebase(stack[i]);
          if (!item) {
            stack.splice(0, i + 1);
            break;
          }
          stack[i] = item;
        }
      }
      value = structuredClone(next);
      mergeKey = null;
      emit('remote');
    },
    endMerge() {
      mergeKey = null;
    },
    undo() {
      if (!undo.length) return false;
      mergeKey = null;
      redo.push(structuredClone(value));
      value = undo.pop();
      emit("undo");
      return true;
    },
    redo() {
      if (!redo.length) return false;
      mergeKey = null;
      undo.push(structuredClone(value));
      value = redo.pop();
      emit("redo");
      return true;
    },
    get canUndo() {
      return undo.length > 0;
    },
    get canRedo() {
      return redo.length > 0;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
