import assert from 'node:assert/strict';
import test from 'node:test';
import { CatalogService } from '../../src/modules/catalog/catalog.service.mjs';
import { templates } from '../../src/modules/catalog/seed.mjs';
import { builtinLibraryItems } from '../../src/modules/designs/library.seed.mjs';
import { CanvasLibraryService } from '../../src/modules/designs/library.service.mjs';
import { INTERACTIVE_TEMPLATE_IDS as ids } from '../../web/js/shared/canvas/interactive-templates.js';
import { DRIVE_LIBRARY_KEYS } from '../../src/modules/designs/drive-library-rollout.mjs';
import { installLibrary, librarySnapshot } from '../../web/js/shared/canvas/library-state.js';

test('populated Canvas restores missing interactive templates and retains explicitly disabled ones', async () => {
  const [disabled, ...missing] = ids;
  const rows = builtinLibraryItems().filter(row => row.kind !== 'template' || !missing.includes(row.id));
  const preserved = rows.find(row => row.kind === 'template' && row.id === disabled);
  preserved.status = 'disabled';
  preserved.revision = 7;
  preserved.definition.title.vi = 'Tên đã sửa trong Admin';
  const original = structuredClone(preserved);
  const inserts = [];

  const library = new CanvasLibraryService({ withTransaction: operation => operation({
    async execute(sql, params) {
      if (sql.includes('FOR UPDATE')) return [[{ version: '013_canvas_library' }]];
      if (sql.startsWith('SELECT kind')) return [rows.map(row => ({ ...row, sort_order: row.sortOrder }))];
      assert(sql.startsWith('INSERT INTO canvas_library_items'));
      const [kind, id, revision, status, sortOrder, definition] = params;
      assert(!rows.some(row => row.kind === kind && row.id === id));
      inserts.push(id);
      rows.push({ kind, id, revision, status, sortOrder, definition: JSON.parse(definition) });
      return [{ affectedRows: 1 }];
    },
  }) });
  const catalog = new CatalogService({ all: async () => templates.filter(item => ids.includes(item.id)) }, null);
  const previous = librarySnapshot();
  try {
    installLibrary({ items: rows });
    assert.deepEqual(await catalog.publicList(), []);
    await library.seedCollections();
    await library.seedCollections();
    assert.deepEqual(inserts.slice().sort(), missing.slice().sort());
    assert.deepEqual(preserved, original);

    installLibrary({ items: rows });
    assert.deepEqual((await catalog.publicList()).map(row => row.id).sort(), missing.slice().sort());
    const restored = await catalog.publicList();
    assert(restored.every(row => row.price === 0 && row.systemOwned));
  } finally {
    installLibrary(previous);
  }
});

test('a populated library backfills Drive templates and their components from the system catalog seed', async () => {
  const key = row => `${row.kind}:${row.id}`;
  const rows = builtinLibraryItems().filter(row => !DRIVE_LIBRARY_KEYS.includes(key(row)));
  const appended = [];
  const library = new CanvasLibraryService({ withTransaction: operation => operation({
    async execute(sql, params) {
      if (sql.includes('FOR UPDATE')) return [[{ version: '013_canvas_library' }]];
      if (sql.startsWith('SELECT kind')) return [rows.map(row => ({ ...row, sort_order: row.sortOrder }))];
      assert(sql.startsWith('INSERT INTO canvas_library_items'));
      const [kind, id, revision, status, sortOrder, definition] = params;
      const row = { kind, id, revision, status, sortOrder, definition: JSON.parse(definition) };
      rows.push(row);
      appended.push(key(row));
    },
  }) });
  await library.seedCollections();
  await library.seedCollections();
  assert.deepEqual(appended.toSorted(), DRIVE_LIBRARY_KEYS.toSorted());
});
