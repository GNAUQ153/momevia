import { stat } from 'node:fs/promises';
import { sendJson } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { CARD_CHOICES, CARD_RECORD_TRACKS, CARD_TEMPLATE_IDS, createCardDesign } from '../../../web/js/shared/card-studio/index.js';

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
  background: CARD_CHOICES.background, pattern: CARD_CHOICES.pattern, font: CARD_CHOICES.font,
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

async function jsonCounts(repository, applies) {
  if (repository.filepath && (await stat(repository.filepath)).size > maxJsonBytes)
    return { status: 'size_limited', drafts: null, publications: null };
  const state = repository.read();
  const drafts = Object.values(state.designs)
    .filter(draft => !draft.archivedAt && draft.document?.cardStudio && draft.provenance?.purpose !== 'creator')
    .sort((a, b) => byDate(a, b, 'updatedAt')).slice(0, usageLimit + 1);
  const publications = Object.values(state.publications).map(entry => entry.result?.gift)
    .filter(gift => state.versions?.[gift?.designVersionId]?.document?.cardStudio)
    .sort((a, b) => byDate(a, b, 'createdAt')).slice(0, usageLimit + 1);
  return { status: 'available', drafts: summarize(drafts.map(draft => applies(draft.document.cardStudio))),
    publications: summarize(publications.map(gift => applies(state.versions[gift.designVersionId].document.cardStudio))) };
}

async function mysqlCounts(mysqlClient, paths, tokens) {
  const args = paths.map(key => "'$.cardStudio." + key.replaceAll('.*', '[*]') + "'").join(',');
  const fields = 'JSON_EXTRACT(sample.document,' + args + ')';
  const matches = tokens.map(() => 'JSON_CONTAINS(' + fields + ',JSON_QUOTE(?))').join(' OR ');
  const draftSample = `SELECT document,updated_at AS sort_at,id FROM designs WHERE archived_at IS NULL
    AND NOT (JSON_UNQUOTE(JSON_EXTRACT(provenance,'$.purpose')) <=> 'creator')
    AND JSON_CONTAINS_PATH(document,'one','$.cardStudio') ORDER BY updated_at DESC,id LIMIT ?`;
  const publishedSample = `SELECT v.document,g.created_at AS sort_at,g.id FROM gifts g JOIN design_versions v ON g.design_version_id=v.id
    WHERE JSON_CONTAINS_PATH(v.document,'one','$.cardStudio') ORDER BY g.created_at DESC,g.id LIMIT ?`;
  const sample = async query => {
    const [rows] = await mysqlClient.execute(`SELECT /*+ MAX_EXECUTION_TIME(2000) */ CASE WHEN ${matches}
      THEN 1 ELSE 0 END AS matches FROM (${query}) sample ORDER BY sort_at DESC,id`, [...tokens, usageLimit + 1]);
    return summarize(rows.map(row => Number(row.matches) === 1));
  };
  const [drafts, publications] = await Promise.all([sample(draftSample), sample(publishedSample)]);
  return { status: 'available', drafts, publications };
}

function setCard(content) {
  const definition = content?.definition;
  if (definition?.type === 'layout') return definition.document?.cardStudio ?? definition.document;
  if (CARD_TEMPLATE_IDS.includes(definition?.templateId)) return createCardDesign({ templateId: definition.templateId });
  return null;
}

async function setsUsing(catalog, actor, applies) {
  const { items, pagination } = await catalog.adminList(actor, { kind: 'set', page: 1 });
  const records = [...items];
  for (let page = 2; page <= Math.min(pagination.totalPages, setPageLimit); page++)
    records.push(...(await catalog.adminList(actor, { kind: 'set', page })).items);
  const sets = records.flatMap(item => {
    const draft = applies(setCard(item.draft));
    const published = applies(setCard(item.published));
    return draft || published ? [{ id: item.id, name: item.draft.name, status: item.status, draft, published }] : [];
  });
  return { sets, setsLimited: pagination.totalPages > setPageLimit };
}

export function registerStudioResourceRoutes(router, { catalog, resolveUser, designs, mysqlClient }) {
  router.on('GET', '/admin/studio-resources/:id/usage', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const { item } = await catalog.detail(actor, 'resource', params.id);
    const resource = item.draft;
    const capability = resourceCapability(resource);
    if (capability !== 'studio') {
      return sendJson(res, 200, { capability, sets: [], setsLimited: false, status: 'not_applicable', drafts: null, publications: null });
    }
    const paths = resourcePaths[resource.resourceType];
    const tokens = candidateTokens(resource);
    const applies = card => references(card, paths).some(token => tokens.includes(token));
    const store = designs.profile.supported === false
      ? { status: 'storage_unavailable', drafts: null, publications: null }
      : designs.profile.mode === 'mysql' ? mysqlCounts(mysqlClient, paths, tokens) : jsonCounts(designs.repository, applies);
    const [setUsage, storeUsage] = await Promise.all([setsUsing(catalog, actor, applies), store]);
    sendJson(res, 200, { capability, ...setUsage, ...storeUsage });
  });
}
