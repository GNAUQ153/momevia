import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function sourceFiles(webRoot, folder) {
  return fs.readdirSync(path.join(webRoot, folder), { withFileTypes: true }).flatMap(entry => {
    const relative = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(webRoot, relative);
    return entry.isFile() ? [relative] : [];
  });
}

export function clientSourceRevision(webRoot) {
  const directories = ['js', 'css', 'assets/locales'];
  const files = ['index.html', ...directories.flatMap(folder => sourceFiles(webRoot, folder))].sort();
  const hash = createHash('sha256');
  for (const file of files) {
    const content = fs.readFileSync(path.join(webRoot, file));
    hash.update(JSON.stringify([file, content.length]));
    hash.update(content);
  }
  return hash.digest('hex');
}

export function clientSourceMarker(html) {
  return html.match(/<!-- momevia-client-source: ([a-f0-9]{64}) -->/)?.[1];
}

export function builtClientMatchesSource(webRoot) {
  let html;
  try {
    html = fs.readFileSync(path.join(webRoot, 'assets/app/index.html'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
  const revision = clientSourceMarker(html);
  return Boolean(revision && revision === clientSourceRevision(webRoot));
}

// Dev can start before a build has finished. Recheck once when its published
// index changes, instead of pinning source mode for the life of the process.
export function createClientSourcePreference(webRoot) {
  const index = path.join(webRoot, 'assets/app/index.html');
  let stamp, useSource = true;
  return () => {
    let next;
    try {
      const stat = fs.statSync(index);
      next = `${stat.mtimeMs}:${stat.ctimeMs}:${stat.size}`;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      next = '';
    }
    if (next !== stamp) {
      useSource = !next || !builtClientMatchesSource(webRoot);
      stamp = next;
    }
    return useSource;
  };
}
