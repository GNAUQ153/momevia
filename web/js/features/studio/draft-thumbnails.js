// Ảnh thu nhỏ của thiệp đang thiết kế trên từng dòng bản nháp (Không gian của tôi).
// Chỉ tải khi dòng sắp hiện trên màn hình; tài liệu được nhớ theo (id, revision) để lọc, tìm kiếm
// hay chuyển trang không phải tải lại. Lỗi hoặc bản nháp chưa có thiệp: giữ nguyên biểu tượng bút chì.

const CACHE_LIMIT = 40;
const documents = new Map();
let modules = null;

function loadModules() {
  modules ??= Promise.all([
    import('../card-studio/render/card.js'),
    import('../../shared/card-studio/model.js'),
    import('../card-studio/card-text.js'),
  ]).catch(error => {
    modules = null;
    throw error;
  });
  return modules;
}

function loadDocument(get, id, revision) {
  const key = id + ':' + revision;
  if (!documents.has(key)) {
    if (documents.size >= CACHE_LIMIT) documents.delete(documents.keys().next().value);
    documents.set(key, get('/designs/designs/' + encodeURIComponent(id)).then(result => ({
      document: result?.design?.document, publishedEdit: Boolean(result?.design?.publishedEdit),
    }))
      .catch(error => {
        documents.delete(key);
        throw error;
      }));
  }
  return documents.get(key);
}

// Trang thiệp hiện ra đầu tiên khi mở phong thư (khớp CardExperience#entryPage).
function entryCard(design, { cardPages, pageCard }) {
  const pageId = design.mode === 'invitation' ? 'main' : design.items?.card?.pageId ?? cardPages(design)[0].id;
  return pageCard(design, pageId);
}

async function paint(thumb, get, signal) {
  thumb.dataset.state = 'loading';
  try {
    const [[{ CardView }, model, { cardText }], { document, publishedEdit }] = await Promise.all([
      loadModules(), loadDocument(get, thumb.dataset.draftThumb, thumb.dataset.revision),
    ]);
    if (signal.aborted || !thumb.isConnected) return;
    const editLabel = thumb.closest('.studio-row')?.querySelector('[data-published-edit]');
    if (editLabel) editLabel.hidden = !publishedEdit;
    const design = document?.cardStudio;
    if (!design?.card || design.items?.card?.enabled === false) {
      thumb.dataset.state = 'none';
      return;
    }
    const id = encodeURIComponent(thumb.dataset.draftThumb);
    const view = new CardView({
      thumbnail: true,
      text: element => cardText(document, element),
      assetUrl: assetId => `/api/designs/designs/${id}/assets/${encodeURIComponent(assetId)}`,
    });
    const frame = globalThis.document.createElement('span');
    frame.className = 'studio-row__card';
    // Chỉ để nhìn: không nhận focus hay thao tác bên trong thiệp thu nhỏ.
    frame.inert = true;
    frame.append(view.render({ ...design, card: entryCard(design, model) }));
    thumb.replaceChildren(frame);
    thumb.dataset.state = 'ready';
  } catch {
    if (!signal.aborted && thumb.isConnected) thumb.dataset.state = 'error';
  }
}

/**
 * Gắn bộ tải ảnh thu nhỏ cho Không gian của tôi. Trả về hàm gọi lại mỗi khi danh sách bản nháp vừa được dựng.
 * @param {{ get: (endpoint: string, options?: object) => Promise<any>, signal: AbortSignal }} options
 */
export function mountDraftThumbnails({ get, signal }) {
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        void paint(entry.target, get, signal);
      }
    }, { rootMargin: '240px 0px' })
    : null;
  signal.addEventListener('abort', () => observer?.disconnect(), { once: true });
  return container => {
    observer?.disconnect();
    for (const thumb of container.querySelectorAll('[data-draft-thumb]:not([data-state])')) {
      if (observer) observer.observe(thumb);
      else void paint(thumb, get, signal);
    }
  };
}
