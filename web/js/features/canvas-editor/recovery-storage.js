// Một số trình duyệt ném SecurityError ngay khi đọc thuộc tính, trước cả getItem.
export function browserStorage(name) {
  try { return globalThis[name] ?? null; } catch { return null; }
}

const lifetime = 24 * 60 * 60 * 1000;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open('momevia:editor-recovery', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('drafts').createIndex('savedAt', 'savedAt');
    };
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error('Recovery database unavailable'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transact(operation) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite');
      const drafts = tx.objectStore('drafts');
      let request;
      const expired = drafts.index('savedAt').getAllKeys(IDBKeyRange.upperBound(Date.now() - lifetime));
      expired.onsuccess = () => {
        for (const key of expired.result) drafts.delete(key);
        // Nếu khóa hết hạn trùng khóa đang ghi, cần xóa trước khi thêm bản mới.
        request = operation(drafts);
      };
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('Recovery write failed'));
    });
  } finally { db.close(); }
}

// Chỉ kích hoạt khi sessionStorage không ghi được. Lịch sử chỉ giữ mã ngẫu nhiên,
// không chứa nội dung thiệp. Một tab mở đường dẫn mới không có mã này.
export function createRecoveryBackup(ownerId, designId) {
  let entry;
  try { entry = globalThis.history?.state?.editorRecovery; } catch { /* Không có lịch sử. */ }
  let key = typeof entry === 'string' ? [entry, ownerId, designId] : null;
  let tail = Promise.resolve();
  let version = 0;
  // Ghi, xóa theo thứ tự. Bỏ qua ảnh chụp đang đợi nếu đã có bản mới hơn.
  function enqueue(operation, expectedVersion) {
    const task = tail.then(() => {
      if (expectedVersion === undefined || expectedVersion === version) return transact(operation);
    });
    tail = task.catch(() => {});
    return task;
  }
  return {
    async read() {
      if (!key) return null;
      const target = key;
      const row = await enqueue(drafts => drafts.get(target));
      return row?.savedAt > Date.now() - lifetime ? row : null;
    },
    async write(value) {
      if (!key) {
        const history = globalThis.history;
        const id = globalThis.crypto.randomUUID();
        history.replaceState({ ...history.state, editorRecovery: id }, '');
        key = [id, ownerId, designId];
      }
      const current = ++version;
      const target = key;
      await enqueue(drafts => drafts.put(value, target), current);
      return current === version;
    },
    clear() {
      if (!key) return;
      version++;
      const target = key;
      key = null;
      try {
        const history = globalThis.history;
        if (history.state?.editorRecovery === target[0]) {
          const state = { ...history.state };
          delete state.editorRecovery;
          history.replaceState(state, '');
        }
      } catch { /* Vẫn xóa bản sao trong IndexedDB. */ }
      void enqueue(drafts => drafts.delete(target));
    },
  };
}
