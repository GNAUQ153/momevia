import { stat } from 'node:fs/promises';
import { parseJson, sendJson } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { requireCatalogIds } from '../studio-catalog/index.mjs';
import { CARD_CHOICES, CARD_PICKS, CARD_RECORD_TRACKS, CARD_TEMPLATE_IDS, createCardDesign } from '../../../web/js/shared/card-studio/index.js';

const usageLimit = 500;
const setPageLimit = 10;
const maxJsonBytes = 64 * 1024 * 1024;
const resourcePaths = Object.freeze({
  background: ['background.kind'],
  pattern: ['envelope.pattern', 'liner.pattern', 'card.pattern', 'pages.*.card.pattern'],
  frame: ['items.photo.frame', 'card.elements.*.props.frame', 'pages.*.card.elements.*.props.frame'],
  font: ['card.elements.*.props.font', 'pages.*.card.elements.*.props.font'],
  music: ['items.record.trackId', 'details.blocks.*.trackId'],
  effect: ['openEffect.kind', 'openEffect.kinds.*', 'backgroundEffect.kinds.*'],
});
const visualTokens = {
  background: CARD_PICKS.background, pattern: CARD_PICKS.pattern, font: CARD_CHOICES.font,
  frame: CARD_CHOICES.frame, effect: CARD_CHOICES.openEffect,
};

export function resourceCapability(resource) {
  const { definition, resourceType: type } = resource;
  if (definition?.type !== 'builtin' || !definition.token) return 'unsupported';
  if (type === 'sfx' || (type === 'music' && !CARD_RECORD_TRACKS.includes(definition.token))) return definition.src ? 'library' : 'unsupported';
  return type === 'music' || (Object.hasOwn(visualTokens, type) && visualTokens[type].includes(definition.token)) ? 'studio' : 'unsupported';
}

function candidateTokens({ resourceType, definition: { token } }) {
  return resourceType === 'font' && token === 'display' ? ['display', 'serif', 'italic'] : [token];
}

function references(card, paths) {
  return paths.flatMap(path => path.split('.').reduce((values, part) => values.flatMap(value =>
    part === '*' ? Array.isArray(value) ? value : [] : [value?.[part]]), [card]));
}

function summarize(matches) {
  const sampled = matches.slice(0, usageLimit);
  return { scanned: sampled.length, matching: sampled.filter(Boolean).length, limited: matches.length > usageLimit };
}

function byDate(a, b, key) {
  return String(b?.[key] ?? '').localeCompare(String(a?.[key] ?? '')) || String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
}

// Mỗi tài nguyên cần đếm: đường dẫn trong bản thiết kế, các mã token khớp và hàm kiểm tra một thiệp.
function usageSpec(item) {
  const resource = item.draft;
  const capability = resourceCapability(resource);
  if (capability !== 'studio') return { id: item.id, capability };
  const paths = resourcePaths[resource.resourceType];
  const tokens = candidateTokens(resource);
  return { id: item.id, capability, paths, tokens, applies: card => references(card, paths).some(token => tokens.includes(token)) };
}

// Đọc mẫu bản nháp và thiệp đã gửi gần nhất một lần rồi đếm cho từng tài nguyên.
async function jsonCounts(repository, specs) {
  if (repository.filepath && (await stat(repository.filepath)).size > maxJsonBytes)
    return specs.map(() => ({ status: 'size_limited', drafts: null, publications: null }));
  const state = repository.read();
  const drafts = Object.values(state.designs)
    .filter(draft => !draft.archivedAt && draft.document?.cardStudio)
    .sort((a, b) => byDate(a, b, 'updatedAt')).slice(0, usageLimit + 1);
  const publications = Object.values(state.publications).map(entry => entry.result?.gift)
    .filter(gift => state.versions?.[gift?.designVersionId]?.document?.cardStudio)
    .sort((a, b) => byDate(a, b, 'createdAt')).slice(0, usageLimit + 1);
  return specs.map(spec => ({ status: 'available', drafts: summarize(drafts.map(draft => spec.applies(draft.document.cardStudio))),
    publications: summarize(publications.map(gift => spec.applies(state.versions[gift.designVersionId].document.cardStudio))) }));
}

// MySQL: một truy vấn cho bản nháp, một cho thiệp đã gửi, mỗi tài nguyên là một cột 0/1; chỉ số đếm rời khỏi DB.
async function mysqlCounts(mysqlClient, specs) {
  const columns = specs.map((spec, index) => {
    const args = spec.paths.map(key => "'$.cardStudio." + key.replaceAll('.*', '[*]') + "'").join(',');
    const fields = 'JSON_EXTRACT(sample.document,' + args + ')';
    const matches = spec.tokens.map(() => 'JSON_CONTAINS(' + fields + ',JSON_QUOTE(?))').join(' OR ');
    return `CASE WHEN ${matches} THEN 1 ELSE 0 END AS m${index}`;
  });
  const values = specs.flatMap(spec => spec.tokens);
  // Nhiều cột hơn thì cho thêm chút thời gian, vẫn chặn trần để không giữ DB lâu.
  const timeout = Math.min(8000, 2000 + 60 * (specs.length - 1));
  const draftSample = `SELECT document,updated_at AS sort_at,id FROM designs WHERE archived_at IS NULL
    AND JSON_CONTAINS_PATH(document,'one','$.cardStudio') ORDER BY updated_at DESC,id LIMIT ?`;
  const publishedSample = `SELECT v.document,g.created_at AS sort_at,g.id FROM gifts g JOIN design_versions v ON g.design_version_id=v.id
    WHERE JSON_CONTAINS_PATH(v.document,'one','$.cardStudio') ORDER BY g.created_at DESC,g.id LIMIT ?`;
  const sample = async query => {
    const [rows] = await mysqlClient.execute(`SELECT /*+ MAX_EXECUTION_TIME(${timeout}) */ ${columns.join(',')}
      FROM (${query}) sample ORDER BY sort_at DESC,id`, [...values, usageLimit + 1]);
    return specs.map((_, index) => summarize(rows.map(row => Number(row['m' + index]) === 1)));
  };
  const [drafts, publications] = await Promise.all([sample(draftSample), sample(publishedSample)]);
  return specs.map((_, index) => ({ status: 'available', drafts: drafts[index], publications: publications[index] }));
}

function storeCounts(designs, mysqlClient, specs) {
  if (!specs.length) return [];
  if (designs.profile.supported === false) return specs.map(() => ({ status: 'storage_unavailable', drafts: null, publications: null }));
  return designs.profile.mode === 'mysql' ? mysqlCounts(mysqlClient, specs) : jsonCounts(designs.repository, specs);
}

function setCard(content) {
  const definition = content?.definition;
  if (definition?.type === 'layout') return definition.document?.cardStudio ?? definition.document;
  if (CARD_TEMPLATE_IDS.includes(definition?.templateId)) return createCardDesign({ templateId: definition.templateId });
  return null;
}

// Mẫu thiệp trong danh mục (tối đa 10 trang đầu), dựng bản thiết kế một lần để dò cho nhiều tài nguyên.
async function setRecords(catalog, actor) {
  const { items, pagination } = await catalog.adminList(actor, { kind: 'set', page: 1 });
  const records = [...items];
  for (let page = 2; page <= Math.min(pagination.totalPages, setPageLimit); page++)
    records.push(...(await catalog.adminList(actor, { kind: 'set', page })).items);
  return { records: records.map(item => ({ item, draft: setCard(item.draft), published: setCard(item.published) })),
    setsLimited: pagination.totalPages > setPageLimit };
}

function setsUsing(records, applies) {
  return records.flatMap(({ item, draft: draftCard, published: publishedCard }) => {
    const draft = applies(draftCard);
    const published = applies(publishedCard);
    return draft || published ? [{ id: item.id, name: item.draft.name, status: item.status, draft, published }] : [];
  });
}

export function registerStudioResourceRoutes(router, { catalog, resolveUser, designs, mysqlClient }) {
  const notApplicable = { sets: [], status: 'not_applicable', drafts: null, publications: null };
  router.on('GET', '/admin/studio-resources/:id/usage', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const { item } = await catalog.detail(actor, 'resource', params.id);
    const spec = usageSpec(item);
    if (spec.capability !== 'studio') return sendJson(res, 200, { capability: spec.capability, setsLimited: false, ...notApplicable });
    const [{ records, setsLimited }, [store]] = await Promise.all([setRecords(catalog, actor), storeCounts(designs, mysqlClient, [spec])]);
    sendJson(res, 200, { capability: spec.capability, sets: setsUsing(records, spec.applies), setsLimited, ...store });
  });
  // Kiểm tra phụ thuộc cho nhiều tài nguyên trước khi ẩn hàng loạt (một lần đọc mẫu thiệp, hai truy vấn đếm).
  router.on('POST', '/admin/studio-resources/usage', async ({ req, res }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const ids = requireCatalogIds(await parseJson(req, 16_000));
    const specs = (await catalog.adminItems(actor, 'resource', ids)).map(usageSpec);
    const studio = specs.filter(spec => spec.capability === 'studio');
    const [{ records, setsLimited }, counts] = await Promise.all([
      studio.length ? setRecords(catalog, actor) : { records: [], setsLimited: false }, storeCounts(designs, mysqlClient, studio)]);
    const found = new Set(specs.map(spec => spec.id));
    sendJson(res, 200, {
      items: specs.map(spec => spec.capability !== 'studio' ? { id: spec.id, capability: spec.capability, ...notApplicable }
        : { id: spec.id, capability: spec.capability, sets: setsUsing(records, spec.applies), ...counts[studio.indexOf(spec)] }),
      setsLimited, missing: ids.filter(id => !found.has(id)),
    });
  });
}
