import fs from 'node:fs/promises';
import { cardStudioAssetIds, remapCardMedia } from '../../../web/js/shared/card-studio/index.js';
import { authoredSetDefinition, setEditorView } from './set-editor.mjs';
import { catalogError, draftContent } from './validation.mjs';

export const packageLimit = 32 * 1024 * 1024;
const format = 'momevia-studio-set';
const invalid = () => catalogError(422, 'STUDIO_CATALOG_INVALID_CONTENT');
const encode = bytes => bytes.toString('base64');

export async function exportSetPackage(item, setAssets, media) {
  const content = item?.published;
  if (!content?.definition?.authored) throw invalid();
  const assets = [];
  for (const { assetId, kind } of content.definition.assets) {
    const { meta, filePath } = await setAssets.read(assetId);
    if (meta.mediaKind !== kind) throw invalid();
    assets.push({ assetId, kind, mime: meta.mime, data: encode(await fs.readFile(filePath)) });
  }
  const coverData = content.cover ? encode(await media.read(content.cover.hash)) : null;
  const bundle = { format, version: 1, id: item.id, revision: item.publishedRevision, content, assets, coverData };
  if (Buffer.byteLength(JSON.stringify(bundle)) > packageLimit - 1024) throw catalogError(413, 'STUDIO_CATALOG_INVALID_CONTENT');
  return bundle;
}

function decode(data) {
  if (typeof data !== 'string' || !data || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) throw invalid();
  const bytes = Buffer.from(data, 'base64');
  if (encode(bytes) !== data) throw invalid();
  return bytes;
}

export function inspectSetPackage(id, bundle) {
  const { content, assets } = bundle ?? {};
  if (bundle?.format !== format || bundle.version !== 1 || bundle.id !== id ||
      !content?.definition?.authored || !Array.isArray(content.definition.assets) || !Array.isArray(assets) ||
      assets.length !== content.definition.assets.length || assets.length > 100) throw invalid();

  const { name, description, order, topics, mode, priceVnd, rights, definition, cover } = content;
  const metadata = { name, description, order, topics, mode, priceVnd: priceVnd ?? null, rights };
  draftContent('set', metadata, null);
  const { document } = setEditorView({ id, revision: 1, draft: { name, mode, definition } }, 'vi');
  const validated = authoredSetDefinition(document);
  const refs = new Map(validated.assets.map(ref => [ref.assetId, ref.kind]));
  const listed = new Map(assets.map(asset => [asset?.assetId, asset]));
  const referenced = cardStudioAssetIds(validated.document);
  if (refs.size !== assets.length || listed.size !== refs.size || referenced.length !== refs.size ||
      referenced.some(assetId => !refs.has(assetId))) throw invalid();

  const files = [...refs].map(([assetId, kind]) => {
    const asset = listed.get(assetId);
    if (!asset || asset.kind !== kind || typeof asset.mime !== 'string') throw invalid();
    return { assetId, kind, mime: asset.mime, bytes: decode(asset.data) };
  });
  if (Boolean(cover) !== Boolean(bundle.coverData)) throw invalid();
  return { metadata, document, definition: validated, files, cover, coverBytes: cover ? decode(bundle.coverData) : null };
}

export async function storeSetPackage(prepared, setAssets, media) {
  const { document, files, cover, coverBytes } = prepared;
  const mapping = new Map();
  for (const { assetId, kind, mime, bytes } of files) {
    const asset = await setAssets.upload(kind, { mime, type: mime, bytes }, { preserveBytes: true });
    mapping.set(assetId, asset.id);
  }
  remapCardMedia(document.cardStudio, mapping);
  for (const asset of document.assets) asset.assetId = mapping.get(asset.assetId);
  const definition = authoredSetDefinition(document);
  const importedCover = cover ? await media.importCover(coverBytes, cover) : null;
  return { definition, cover: importedCover };
}
