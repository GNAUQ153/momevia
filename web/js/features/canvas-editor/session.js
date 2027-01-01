import { isRecoveryEnvelope } from "./recovery-guards.js";
import { browserStorage, createRecoveryBackup } from './recovery-storage.js';
import { createTabRevisionSync } from "./tab-sync.js";
import { applyChanges, mergeDraft } from './live-merge.js';
import { t } from "../../core/i18n.js";

const networkRetryDelays = [5000, 15000, 30000];

// Keep an uncertain request verbatim for replay. A validation rejection is definitive.
export function createSaveSession({
  design,
  store,
  request,
  savePath = `/designs/designs/${encodeURIComponent(design.id)}/save`,
  userId,
  storage = browserStorage('localStorage'),
  recoveryStorage = globalThis.window ? browserStorage('sessionStorage') : storage,
  backup = createRecoveryBackup(userId, design.id),
  onStatus = () => {},
  live = null,
  debounceMs = 900,
  makeId = () => globalThis.crypto.randomUUID(),
  makeTabId = () => globalThis.crypto.randomUUID(),
  tabEventTarget = globalThis.window,
  isOnline = () => globalThis.navigator?.onLine !== false,
}) {
  let revision = design.revision,
    documentHash = design.documentHash;
  let saved = JSON.stringify(store.get()),
    status = "clean",
    disposed = false,
    timer = null,
    pending = null,
    flight = null;
  let recoveryPersisted = false, lastSavedAt = null;
  let recoveryVersion = 0, recoveryUnavailable = false;
  let networkRetries = 0;
  let integrating = false, overlap = null, firstChange = 0, lastWrite = 0;
  // sessionStorage được cô lập theo tab; tránh tab B xóa nháp chưa lưu của tab A.
  const key = `momevia:canvas:recovery:v2:${userId}:${design.id}`;
  const legacyKey = `momevia:canvas:recovery:v1:${userId}:${design.id}`;
  let latestOtherRevision = revision;
  function otherTabConflict() {
    return Object.assign(new Error(
      t('editor.session.otherTab'),
    ), { status: 409 });
  }
  const tabSync = createTabRevisionSync({
    userId,
    designId: design.id,
    storage,
    eventTarget: tabEventTarget,
    createId: makeTabId,
    onRevision(nextRevision) {
      if (disposed || nextRevision <= revision) return;
      // Live editors receive authenticated operations, including other tabs.
      if (live) return;
      latestOtherRevision = Math.max(latestOtherRevision, nextRevision);
      // Không tạo recovery giả cho tab đang sạch.
      if (dirty() || pending || flight) recovery();
      clearTimeout(timer);
      setStatus('conflict', otherTabConflict());
    },
  });
  function recovery() {
    const version = ++recoveryVersion;
    const item = {
      designId: design.id, ownerId: userId, revision, schemaVersion: 1,
      value: store.get(), pending, savedAt: Date.now(),
      ...(live ? { base: JSON.parse(saved) } : {}),
    };
    recoveryPersisted = false;
    try {
      recoveryStorage.setItem(key, JSON.stringify(item));
      recoveryPersisted = true;
      recoveryUnavailable = false;
      backup.clear();
    } catch {
      // Không đợi IndexedDB để gửi lên máy chủ. Phản hồi cũ không được hồi sinh bản đã bỏ.
      backup.write(item).catch(() => false).then(stored => {
        if (disposed || version !== recoveryVersion) return;
        recoveryPersisted = stored;
        recoveryUnavailable = !stored;
        if (stored) {
          try { recoveryStorage?.removeItem(key); } catch { /* Bản cũ có thể chỉ đọc. */ }
        }
        setStatus(status);
      });
    }
  }
  function clearTabRecovery() {
    recoveryVersion++;
    recoveryPersisted = false;
    recoveryUnavailable = false;
    try { recoveryStorage?.removeItem(key); } catch { /* Trình duyệt chặn bộ nhớ. */ }
    backup.clear();
  }
  function setStatus(next, error) {
    if (disposed) return;
    status = next;
    onStatus({
      status,
      message: t(status === 'clean' ? 'editor.session.clean' : `editor.status.${status}`),
      revision,
      documentHash,
      error,
      recoveryPersisted,
      recoveryUnavailable,
      overlap: Boolean(overlap),
      lastSavedAt,
    });
  }
  function dirty() {
    return JSON.stringify(store.get()) !== saved;
  }
  function valid(value) {
    if (!value || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 120) return false;
    try { live.validate(value.document); return true; } catch { return false; }
  }
  function integrate(remote, preference) {
    if (disposed || remote.id !== design.id || !Number.isSafeInteger(remote.revision) || remote.revision <= revision) return false;
    const base = JSON.parse(saved);
    const next = { title: remote.title, document: remote.document };
    const local = store.get();
    const merged = mergeDraft(base, local, next, preference);
    const validMerge = valid(merged.value);
    if (!validMerge || (merged.conflicts.length && !preference)) {
      clearTimeout(timer);
      overlap = merged.conflicts.length && !preference ? remote : null;
      recovery();
      setStatus('conflict');
      return false;
    }
    overlap = null;
    revision = remote.revision;
    documentHash = remote.documentHash;
    saved = JSON.stringify(next);
    integrating = true;
    try {
      store.integrate(merged.value, previous => {
        const item = mergeDraft(base, previous, next);
        return !item.conflicts.length && valid(item.value) ? item.value : null;
      });
    } finally { integrating = false; }
    if (dirty()) {
      recovery();
      setStatus('dirty');
      if (!flight) schedule();
    } else {
      clearTabRecovery();
      setStatus('clean');
    }
    return true;
  }
  async function receive(update) {
    if (flight) await flight;
    const blocked = () => disposed || pending || flight || !['clean', 'dirty'].includes(status) || live.busy?.();
    if (blocked() || update.revision <= revision) return;
    if (update.previous === revision && update.baseHash === documentHash && update.revision === revision + 1 &&
        Array.isArray(update.operations)) {
      const value = applyChanges(JSON.parse(saved), update.operations);
      if (valid(value)) {
        integrate({ ...value, id: design.id, revision: update.revision, documentHash: update.documentHash });
        return;
      }
    }
    const remote = await live.load();
    if (!blocked()) integrate(remote);
  }
  function schedule() {
    clearTimeout(timer);
    /* phase62b: guarded autosave */
    if (disposed || ["conflict", "session-expired", "offline", "error"].includes(status) ||
        (!pending && !dirty())) return;
    if (!isOnline()) {
      setStatus("offline");
      return;
    }
    let delay = debounceMs;
    if (live) {
      // Bound latency even during continuous typing. Share the account's
      // write budget between devices and leave capacity for uploads.
      const now = Date.now();
      firstChange ||= now;
      delay = Math.max(0, lastWrite + 750 - now, Math.min(150, firstChange + 400 - now));
    }
    function flush() {
      if (disposed) return;
      if (live?.composing?.()) {
        timer = setTimeout(flush, 150);
        return;
      }
      save({ auto: true }).catch(() => {});
    }
    timer = setTimeout(flush, delay);
  }
  const unsubscribe = store.subscribe(() => {
    if (integrating) return;
    if (!pending && !flight && !dirty()) {
      clearTimeout(timer);
      clearTabRecovery();
      setStatus(status === 'conflict' ? 'conflict' : 'clean');
      return;
    }
    recovery();
    /* phase62b: preserve offline/conflict state */
    if (["conflict", "session-expired", "offline"].includes(status) || (status === 'error' && pending)) {
      setStatus(status);
      return;
    }
    if (!["conflict", "session-expired"].includes(status))
      setStatus(flight ? "saving" : dirty() ? "dirty" : "clean");
    schedule();
  });
  async function write(force, auto) {
    if (disposed) throw new Error("Editor đã đóng.");
    if (status === 'session-expired') {
      const { user } = await request('/auth/me');
      if (disposed || !userId || !user) throw new Error(t('editor.status.session-expired'));
      if (user.id !== userId) throw new Error(t('trial.otherPending'));
    }
    // Tab khác có thể vừa lưu trong lúc kiểm tra lại tài khoản.
    if (status === "conflict")
      throw new Error(t(`editor.status.${status}`));
    let rebases = 0;
    while (pending || dirty() || force) {
      force = false;
      if (!pending)
        pending = {
          expectedRevision: revision,
          mutationId: makeId(),
          ...structuredClone(store.get()),
        };
      const snapshot = JSON.stringify({
        title: pending.title,
        document: pending.document,
      });
      recovery();
      setStatus("saving");
      firstChange = 0;
      lastWrite = Date.now();
      try {
        const ack = await request(
          savePath,
          pending,
        );
        if (disposed) return;
        if (
          ack.mutationId !== pending.mutationId ||
          !Number.isSafeInteger(ack.savedRevision) ||
          ack.savedRevision < revision
        ) {
          throw new Error(
            "Phản hồi lưu không khớp yêu cầu. Giữ bản cục bộ để thử lại.",
          );
        }
        // ACK cũ không được xóa một xung đột vừa đến từ tab khác.
        if (!live && latestOtherRevision > ack.savedRevision) throw otherTabConflict();
        revision = ack.savedRevision;
        documentHash = ack.documentHash;
        lastSavedAt = Date.now();
        saved = snapshot;
        pending = null;
        networkRetries = 0;
        tabSync.announce(revision);
        if (dirty()) {
          recovery();
          if (live && auto) {
            setStatus('dirty');
            schedule();
            return { revision, documentHash };
          }
        }
        else {
          clearTabRecovery();
          try {
            // Chỉ dọn bản cache V1 cũ sau khi máy chủ đã ACK đầy đủ.
            storage?.removeItem(legacyKey);
          } catch {
            /* Optional cache. */
          }
        }
      } catch (error) {
        if (disposed) throw error;
        clearTimeout(timer);
        if (error.status === 422) {
          // The server rejected this snapshot. A corrected draft needs a fresh mutation ID,
          // including when the author made the correction while this request was in flight.
          pending = null;
          networkRetries = 0;
          if (dirty()) recovery();
          else clearTabRecovery();
          if (!live && latestOtherRevision > revision) {
            const conflict = otherTabConflict();
            setStatus('conflict', conflict);
            throw conflict;
          }
          if (snapshot !== JSON.stringify(store.get())) {
            setStatus(dirty() ? 'dirty' : 'clean');
            schedule();
          } else setStatus('error', error);
          throw error;
        }
        if (live && error.code === 'REVISION_CONFLICT' && rebases++ < 3) {
          try {
            const remote = await live.load();
            if (disposed) return;
            // Only a definitive CAS rejection permits retiring the old mutation.
            if (remote.id === design.id && remote.revision > revision) {
              pending = null;
              if (integrate(remote)) continue;
            }
          } catch (refreshError) {
            error = refreshError;
          }
        }
        recovery();
        if (!live && latestOtherRevision > revision) {
          const conflict = otherTabConflict();
          setStatus('conflict', conflict);
          throw conflict;
        }
        setStatus(
          error.status === 401 || error.messageKey === 'trial.otherPending'
            ? "session-expired"
            : error.status === 409
              ? "conflict"
              : error.status === 0 || !isOnline()
                ? "offline"
                : "error",
          error,
        );
        // Lỗi gửi đơn lẻ có thể không phát sự kiện online. Thử lại chính mutation đang chờ.
        if (status === 'offline' && error.status === 0 && isOnline() && networkRetries < networkRetryDelays.length) {
          timer = setTimeout(() => {
            if (!disposed && status === 'offline' && isOnline()) save().catch(() => {});
          }, networkRetryDelays[networkRetries++]);
        }
        throw error;
      }
    }
    setStatus("clean");
    return { revision, documentHash };
  }
  function save({ force = false, auto = false } = {}) {
    clearTimeout(timer);
    if (flight) return live && !auto ? flight.then(result => dirty() ? save({ force }) : result) : flight;
    flight = write(force, auto).finally(() => {
      flight = null;
    });
    return flight;
  }
  function readRecovery() {
    function read(cache, cacheKey) {
      try {
        const value = JSON.parse(cache?.getItem(cacheKey) || "null");
        return isRecoveryEnvelope(value, { userId, designId: design.id }) ? value : null;
      } catch {
        return null;
      }
    }
    // Cache V2 của tab hiện tại được ưu tiên; V1 chỉ dùng để phục hồi tương thích.
    return read(recoveryStorage, key) || read(storage, legacyKey);
  }
  return {
    save,
    receive,
    async resolveOverlap(preference) {
      if (!overlap || !['local', 'remote'].includes(preference)) return;
      if (integrate(overlap, preference)) return save();
    },
    acceptMetadataRevision(previous, next) {
      if (disposed) return;
      if (revision !== previous || next !== previous + 1 || latestOtherRevision > next || dirty() || pending || flight) {
        setStatus('conflict', otherTabConflict());
        return;
      }
      revision = next;
      tabSync.announce(next);
      setStatus('clean');
    },
    get revision() {
      return revision;
    },
    get documentHash() {
      return documentHash;
    },
    get status() {
      return status;
    },
    get recoveryPersisted() {
      return recoveryPersisted;
    },
    get lastSavedAt() {
      return lastSavedAt;
    },
    get dirty() {
      return dirty() || Boolean(pending) || Boolean(flight);
    },
    readRecovery,
    async loadRecovery() {
      const local = readRecovery();
      const fallback = await backup.read().catch(() => null);
      if (!isRecoveryEnvelope(fallback, { userId, designId: design.id })) return local;
      return local?.savedAt > fallback.savedAt ? local : fallback;
    },
    restore(item) {
      if (!isRecoveryEnvelope(item, { userId, designId: design.id }))
        throw new Error("Dữ liệu phục hồi không hợp lệ hoặc không thuộc tài khoản này.");
      if (live && item.revision < revision && valid(item.base)) {
        const current = { ...JSON.parse(saved), id: design.id, revision, documentHash };
        saved = JSON.stringify(item.base);
        revision = item.revision;
        documentHash = null;
        integrating = true;
        try { store.replace(item.value, '', { record: false }); } finally { integrating = false; }
        if (!item.pending) {
          integrate(current);
          return;
        }
        // Replay an uncertain write first, even across multiple later revisions.
      }
      if (
        item.revision !== revision &&
        !(item.pending && item.pending.expectedRevision + 1 === revision)
      ) {
        store.replace(item.value);
        pending = null;
        setStatus("conflict");
        return;
      }
      store.replace(item.value);
      // Không giữ reference mutable từ localStorage hay caller trong phiên lưu.
      pending = item.pending ? structuredClone(item.pending) : null;
      networkRetries = 0;
      recovery();
      if (!live && latestOtherRevision > revision) {
        setStatus('conflict', otherTabConflict());
        return;
      }
      setStatus("dirty");
      schedule();
    },
    clearRecovery() {
      clearTabRecovery();
      try { storage?.removeItem(legacyKey); } catch { /* Optional cache. */ }
    },
    dispose({ discard = false } = {}) {
      if (disposed) return;
      disposed = true;
      clearTimeout(timer);
      tabSync.dispose();
      unsubscribe();
      if (discard) clearTabRecovery();
    },
  };
}
