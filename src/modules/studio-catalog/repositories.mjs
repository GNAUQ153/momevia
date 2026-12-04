import path from 'node:path';
import { JsonRepository } from '../../shared/storage.mjs';
import { seedVersion } from './defaults.mjs';

const queues = new Map();
const sortVersions = (a, b) => b.revision - a.revision;
const identity = (kind, id) => row => row.kind === kind && row.id === id;

export class JsonStudioCatalog {
  constructor(filepath) { this.filepath = path.resolve(filepath); }
  store() {
    return this.repository ??= new JsonRepository(this.filepath, { items: [], versions: [], audit: [] });
  }
  items(kind) {
    return this.store().read().items.filter(item => !kind || item.kind === kind);
  }
  item(kind, id) {
    return this.store().read().items.find(identity(kind, id));
  }
  versions(kind, id) {
    return this.store().read().versions.filter(identity(kind, id)).sort(sortVersions);
  }
  version(kind, id, revision) {
    return this.store().read().versions.find(row => identity(kind, id)(row) && row.revision === revision);
  }
  auditEvents() {
    return this.store().read().audit;
  }
  async transact(work) {
    const previous = queues.get(this.filepath) || Promise.resolve();
    const active = previous.catch(() => {}).then(async () => {
      const repository = this.store();
      const state = repository.read();
      const result = await work({
        item: (kind, id) => state.items.find(identity(kind, id)),
        save(item, versions, auditEvent) {
          const match = identity(item.kind, item.id);
          const position = state.items.findIndex(match);
          if (position < 0) state.items.push(item);
          else state.items[position] = item;
          state.versions.push(...versions.map(version => ({ ...version, kind: item.kind, id: item.id })));
          if (auditEvent) state.audit.push(auditEvent);
        },
        seed(defaults) {
          const present = new Set(state.items.map(item => item.kind + ':' + item.id));
          const missing = defaults.filter(item => !present.has(item.kind + ':' + item.id));
          state.items.push(...missing);
          state.versions.push(...missing.map(item => ({ ...seedVersion(item), kind: item.kind, id: item.id })));
          return missing.length;
        },
      });
      repository.write(state);
      return result;
    });
    queues.set(this.filepath, active);
    try { return await active; }
    finally { if (queues.get(this.filepath) === active) queues.delete(this.filepath); }
  }
}

export const studioCatalogMigration = '027_studio_catalog';
const sqlDate = iso => iso.slice(0, -1).replace('T', ' ');
const timestamp = value => (value instanceof Date ? value : new Date(value.replace(' ', 'T') + 'Z')).toISOString();
const jsonValue = value => typeof value === 'string' ? JSON.parse(value) : value;
const itemFields = 'kind,id,revision,published_revision AS publishedRevision,visible,updated_at AS updatedAt,draft,published';
const versionFields = 'revision,action,actor_id AS actorId,created_at AS at,content';
const sqlItem = row => row && ({ ...row, visible: Boolean(row.visible), updatedAt: timestamp(row.updatedAt),
  draft: jsonValue(row.draft), published: jsonValue(row.published) });
const sqlVersion = row => row && ({ ...row, at: timestamp(row.at), content: jsonValue(row.content) });
const itemValues = item => [
  item.kind, item.id, item.revision, item.publishedRevision, item.visible, sqlDate(item.updatedAt),
  JSON.stringify(item.draft), item.published == null ? null : JSON.stringify(item.published),
];
const versionValues = (kind, id, version) => [
  kind, id, version.revision, version.action, version.actorId, sqlDate(version.at), JSON.stringify(version.content),
];
const itemInsert = 'INTO studio_catalog_items(kind,id,revision,published_revision,visible,updated_at,draft,published) VALUES ';
const versionInsert = 'INTO studio_catalog_versions(kind,id,revision,action,actor_id,created_at,content) VALUES ';
const itemSlots = '(?,?,?,?,?,?,?,?)';
const versionSlots = '(?,?,?,?,?,?,?)';

async function selectItem(client, kind, id) {
  const [[row]] = await client.execute('SELECT ' + itemFields + ' FROM studio_catalog_items WHERE kind=? AND id=?', [kind, id]);
  return sqlItem(row);
}

export class MySqlStudioCatalog {
  constructor(client) { this.client = client; }
  async ready(connection = this.client) {
    const [rows] = await connection.execute('SELECT version FROM schema_migrations WHERE version=?', [studioCatalogMigration]);
    return rows.length > 0;
  }
  async items(kind) {
    const [rows] = await this.client.execute('SELECT ' + itemFields + ' FROM studio_catalog_items' +
      (kind ? ' WHERE kind=?' : ''), kind ? [kind] : []);
    return rows.map(sqlItem);
  }
  item(kind, id, connection = this.client) {
    return selectItem(connection, kind, id);
  }
  async versions(kind, id) {
    const [rows] = await this.client.execute('SELECT ' + versionFields + ' FROM studio_catalog_versions WHERE kind=? AND id=? ORDER BY revision DESC', [kind, id]);
    return rows.map(sqlVersion);
  }
  async version(kind, id, revision) {
    const [[row]] = await this.client.execute('SELECT ' + versionFields + ' FROM studio_catalog_versions WHERE kind=? AND id=? AND revision=?', [kind, id, revision]);
    return sqlVersion(row);
  }
  transact(work) {
    return this.client.withTransaction(async connection => {
      // A single, low-frequency write guard also serializes insert races for IDs that have no row yet.
      await connection.execute('SELECT version FROM schema_migrations WHERE version=? FOR UPDATE', [studioCatalogMigration]);
      return work({
        connection,
        item: (kind, id) => selectItem(connection, kind, id),
        async save(item, versions) {
          await connection.execute('INSERT ' + itemInsert + itemSlots +
            ' ON DUPLICATE KEY UPDATE revision=?,published_revision=?,visible=?,updated_at=?,draft=?,published=?',
          [...itemValues(item), ...itemValues(item).slice(2)]);
          for (const version of versions) {
            await connection.execute('INSERT ' + versionInsert + versionSlots, versionValues(item.kind, item.id, version));
          }
        },
        async seed(defaults) {
          let inserted = 0;
          const batchSize = 80;
          for (let offset = 0; offset < defaults.length; offset += batchSize) {
            const batch = defaults.slice(offset, offset + batchSize);
            const [result] = await connection.execute('INSERT IGNORE ' + itemInsert + batch.map(() => itemSlots).join(','), batch.flatMap(itemValues));
            inserted += result.affectedRows;
            await connection.execute('INSERT IGNORE ' + versionInsert + batch.map(() => versionSlots).join(','),
              batch.flatMap(item => versionValues(item.kind, item.id, seedVersion(item))));
          }
          return inserted;
        },
      });
    });
  }
}
