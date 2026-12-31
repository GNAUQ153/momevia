import fs from 'node:fs';
import path from 'node:path';
import { renderAppDocument, renderSeoDocument } from '../../web/js/shared/seo-document.js';
import {
  SEO_ARTIFACT_DIR, SEO_FILTERED_ARTIFACT, SEO_NOINDEX_ARTIFACT, SEO_NOT_FOUND_ARTIFACT, SEO_PAGES, seoArtifact,
} from '../../web/js/shared/seo-routes.js';

export function buildSeoDocuments(webRoot, shell, { homeShell = shell } = {}) {
  const directory = path.join(webRoot, SEO_ARTIFACT_DIR);
  const documents = new Map(SEO_PAGES.map(({ path: pathname }) => [
    seoArtifact(pathname), renderSeoDocument(pathname === '/' ? homeShell : shell, pathname),
  ]));
  documents.set(SEO_FILTERED_ARTIFACT, renderSeoDocument(shell, '/explore', { filtered: true }));
  documents.set(SEO_NOT_FOUND_ARTIFACT, renderSeoDocument(shell, null));
  documents.set(SEO_NOINDEX_ARTIFACT, renderAppDocument(shell, { noindex: true }));

  fs.mkdirSync(directory, { recursive: true });
  for (const [filename, html] of documents) {
    const target = path.join(directory, filename);
    const pending = `${target}.next`;
    fs.writeFileSync(pending, html);
    fs.renameSync(pending, target);
  }
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.html') && !documents.has(entry.name)) {
      fs.unlinkSync(path.join(directory, entry.name));
    }
  }
  return [...documents.keys()].map(filename => path.join(directory, filename));
}
