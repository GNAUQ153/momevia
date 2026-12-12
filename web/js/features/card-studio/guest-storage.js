// Bản tạm chỉ ở trên thiết bị. IndexedDB sao chép nguyên Blob cùng nội dung trong một giao dịch.
const lifetime = 24 * 60 * 60 * 1000;

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) throw new DOMException('IndexedDB unavailable', 'NotSupportedError');
    const request = indexedDB.open('momevia:guest-cards', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('drafts', { keyPath: 'id' });
      store.createIndex('savedAt', 'savedAt');
      store.createIndex('match', 'match');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new DOMException('Guest storage blocked', 'NotAllowedError'));
    };
    request.onsuccess = () => resolve(request.result);
  });
}

// Đọc, kiểm tra quyền nhận và ghi trong cùng giao dịch để hai tab không nhận hộ nhau.
// Chỉ báo thành công sau khi ghi xong, kể cả khi trình duyệt hết dung lượng lúc commit.
async function transact(lookup, apply) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite');
      const store = transaction.objectStore('drafts');
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error ?? new DOMException('Guest storage aborted', 'AbortError'));
      const cutoff = Date.now() - lifetime;
      const expired = store.index('savedAt').getAllKeys(IDBKeyRange.upperBound(cutoff));
      expired.onsuccess = () => {
        for (const id of expired.result) store.delete(id);
      };
      const request = lookup(store, cutoff);
      request.onsuccess = () => {
        try {
          const row = request.result;
          result = apply(store, row?.savedAt <= cutoff ? null : row);
        } catch (error) {
          transaction.abort();
          reject(error);
        }
      };
    });
  } finally {
    db.close();
  }
}

export function readGuestDraft(id) {
  return transact(store => store.get(id), (_, row) => row?.draft ?? null);
}

// Trước khi người dùng chọn khôi phục, chỉ trả mã và giờ lưu. Bản đang gắn với tài khoản
// không có khóa trong chỉ mục này, tránh đề nghị mở lại trên thiết bị dùng chung.
export function findGuestDraft({ cardMode, cardSet }) {
  return transact((store, cutoff) => {
    const prefix = [cardMode, cardSet ?? ''];
    const range = IDBKeyRange.bound([...prefix, cutoff], [...prefix, Infinity], true);
    return store.index('match').openKeyCursor(range, 'prev');
  }, (_, cursor) => cursor ? { id: cursor.primaryKey, savedAt: cursor.key[2] } : null);
}

// Giữ nguyên kho v1 để đọc cả những bản đã gắn tài khoản trước khi có luồng thử lại.
// Duyệt từng bản thay vì nạp toàn bộ ảnh và âm thanh vào một danh sách.
export async function findOwnedGuestDrafts(ownerId) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) return [];
  const drafts = [];
  return transact((store, cutoff) => {
    return store.index('savedAt').openCursor(IDBKeyRange.lowerBound(cutoff, true), 'prev');
  }, (_, cursor) => {
    if (cursor) {
      const { id, savedAt, draft } = cursor.value;
      if (draft?.ownerId === ownerId) {
        drafts.push({ id, cardMode: draft.cardMode, cardSet: draft.cardSet ?? null, savedAt });
      }
      cursor.continue();
    }
    return drafts;
  });
}

export async function writeGuestDraft(draft) {
  const snapshot = structuredClone(draft);
  const { id, ownerId, cardMode, cardSet } = snapshot;
  return transact(store => store.get(id), (store, row) => {
    // savedAt cũng là phiên bản: tab cũ không được ghi đè hoặc tạo lại bản đã chuyển sang tài khoản.
    const owner = row?.draft.ownerId;
    if (row?.savedAt !== snapshot.savedAt || (owner && owner !== ownerId) || (ownerId && !row)) {
      throw new DOMException('Guest draft changed', 'InvalidStateError');
    }
    const savedAt = Math.max(Date.now(), (row?.savedAt ?? 0) + 1);
    const match = ownerId || snapshot.edited === false ? undefined : [cardMode, cardSet ?? '', savedAt];
    store.put({ id, savedAt, match, draft: { ...snapshot, savedAt } });
    return savedAt;
  });
}

export function removeGuestDraft(id, ownerId = null, expectedSavedAt = undefined) {
  return transact(store => store.get(id), (store, row) => {
    if (!row) return;
    if ((row.draft.ownerId ?? null) !== ownerId || (expectedSavedAt !== undefined && row.savedAt !== expectedSavedAt)) {
      throw new DOMException('Guest draft changed', 'InvalidStateError');
    }
    store.delete(id);
  });
}
