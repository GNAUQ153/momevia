// A tab can outlive the hashes of its lazy chunks. Compare the shell that
// actually serves this route so recovery works on a static host as well.
export function clientBuildIdentity(document) {
  const entry = document.querySelector('script[data-app-entry]');
  const src = entry?.getAttribute('src');
  if (!src) return null;
  const styles = document.getElementById('app-fonts');
  return JSON.stringify([src, entry.dataset.appBuild || '', styles?.dataset.fullCss || styles?.getAttribute('href') || '']);
}

export function previewAddress(templateId, current) {
  const dest = new URL(current);
  const detail = '/template/' + encodeURIComponent(templateId);
  if (dest.pathname !== detail) {
    dest.pathname = detail;
    dest.search = '';
  }
  dest.hash = '';
  dest.searchParams.set('preview', '1');
  return dest;
}

export class PreviewClientAssetError extends Error {
  constructor(cause) {
    super('Preview player assets could not be loaded', { cause });
  }
}

export async function refreshPreviewClient(templateId, signal, {
  current = location.href,
  loaded = document,
  fetchShell = fetch,
  parseShell = html => new DOMParser().parseFromString(html, 'text/html'),
  useStorage = () => sessionStorage,
  replace = destination => location.replace(destination),
} = {}) {
  const installed = clientBuildIdentity(loaded);
  if (!installed || signal?.aborted) return false;
  const dest = previewAddress(templateId, current);
  try {
    const result = await fetchShell(dest, { cache:'no-store', signal, headers:{accept:'text/html'} });
    if (!result.ok) return false;
    const served = clientBuildIdentity(parseShell(await result.text()));
    if (signal?.aborted || !served || served === installed) return false;

    // If an intermediary keeps serving the obsolete shell, do not make an
    // automatic reload loop. The user's Retry can still reload explicitly.
    const storage = useStorage(), key = 'momevia.preview-client-refresh';
    const upgrade = JSON.stringify([installed, served]);
    if (storage.getItem(key) === upgrade) return false;
    storage.setItem(key, upgrade);
    replace(dest.href);
    return true;
  } catch {
    return false;
  }
}
