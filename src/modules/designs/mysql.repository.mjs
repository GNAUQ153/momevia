import { AUDIO_LIMITS } from '../../../web/js/shared/canvas/resources/audio-pcm.js';
import { MySqlClient } from "../../infrastructure/mysql/client.mjs";
import { mysqlDate } from "../../infrastructure/mysql/datetime.mjs";
import { sqlStudioPage, studioSearchSql } from '../../shared/studio-page.mjs';
import { jsonValue, iso, designFromRow } from "./persistence/mysql-row-mapping.mjs";
import { canvasError, canvasTransaction, lockOwner, lockedDesign, sameRequest, sameRevision, ensureAssets, insertDesignAssetRefs } from "./persistence/mysql-transaction.mjs";
import * as assetsModule from "./persistence/mysql-assets.mjs";

// Giữ export cũ cho script import database, test và consumer hiện hữu.
export { jsonValue, iso, designFromRow, assetFromRow } from "./persistence/mysql-row-mapping.mjs";
export { canvasError, canvasTransaction, lockOwner, lockedDesign, sameRequest, sameRevision, ensureAssets } from "./persistence/mysql-transaction.mjs";

// Chỉ bản nháp Card Studio: trình Canvas và Envelope Studio cũ đã ngừng, bản nháp cũ đã dọn trên production.
const senderCard = "JSON_CONTAINS_PATH(document,'one','$.cardStudio')";
const senderDrafts = `FROM designs WHERE owner_id=? AND archived_at IS NULL AND ${senderCard}`;
const trashedDrafts = `FROM designs WHERE owner_id=? AND archived_at IS NOT NULL AND ${senderCard}`;
const draftColumns = 'id,title,source_kind,revision,created_at,updated_at';
const draftRow = row => ({
  id: row.id, title: row.title, source: { kind: row.source_kind }, revision: Number(row.revision),
  createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
});

export class MySqlDesignsRepository {
  constructor(client = new MySqlClient()) {
    this.client = client;
    this.mode = "mysql";
  }
  async ready() {
    const [rows] = await this.client.execute(
      "SELECT version FROM schema_migrations WHERE version='006_canvas'",
    );
    if (!rows.length)
      throw canvasError(
        503,
        "CANVAS_MIGRATION_REQUIRED",
        "Canvas cần migration 006 đã được kiểm chứng.",
      );
    const [lossless] = await this.client.execute("SELECT version FROM schema_migrations WHERE version='012_canvas_lossless_json'");
    if (!lossless.length)
      throw canvasError(503, 'CANVAS_MIGRATION_REQUIRED', 'Canvas cần migration 012 để lưu chính xác tọa độ và mã kiểm tra tài liệu.');
    await this.client.execute("SELECT id, document_hash FROM designs LIMIT 0");
    // A migration ledger row alone is insufficient after interrupted DDL or a
    // partial restore. Verify every relation used by the publication boundary.
    for (const sql of [
      'SELECT owner_id,mutation_id,request_hash,design_id FROM design_create_requests LIMIT 0',
      'SELECT design_id,owner_id,mutation_id,response FROM design_mutations LIMIT 0',
      'SELECT id,design_id,revision,document_hash,document FROM design_versions LIMIT 0',
      'SELECT id,owner_id,design_id,status,storage_key FROM design_assets LIMIT 0',
      'SELECT design_id,asset_id FROM design_asset_refs LIMIT 0',
      'SELECT gift_id,asset_id FROM gift_asset_refs LIMIT 0',
      'SELECT owner_id,idempotency_key,request_hash,gift_id FROM gift_publication_requests LIMIT 0',
      'SELECT source_kind,design_version_id,template_id FROM gifts LIMIT 0',
    ]) await this.client.execute(sql);
  }
  async list(ownerId, { offset = 0, limit = 50 } = {}) {
    const [rows] = await this.client.execute(
      `SELECT ${draftColumns} ${senderDrafts} ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?`,
      [ownerId, limit, offset],
    );
    return rows.map(draftRow);
  }
  async studioPage(ownerId, { page, terms }, trash = false) {
    const search = studioSearchSql(terms, 'title');
    const { items, pagination } = await sqlStudioPage(this.client, {
      page, select: trash ? draftColumns + ',archived_at' : draftColumns, scope: (trash ? trashedDrafts : senderDrafts) + search.clause,
      values: [ownerId, ...search.values], order: trash ? 'archived_at DESC, id DESC' : 'updated_at DESC, id DESC',
    });
    return { items: items.map(row => trash ? { ...draftRow(row), archivedAt: iso(row.archived_at) } : draftRow(row)), pagination };
  }
  // Bản thiết kế chỉ có dòng design_versions khi xuất bản, nên không có dòng nào nghĩa là chưa gửi lần nào.
  async unpublished(ownerId, ids) {
    const [rows] = await this.client.execute(
      `SELECT d.id,d.title FROM designs d WHERE d.owner_id=? AND d.archived_at IS NULL AND d.id IN (${ids.map(() => '?').join(',')})
        AND NOT EXISTS (SELECT 1 FROM design_versions v WHERE v.design_id=d.id)`,
      [ownerId, ...ids],
    );
    return rows.map(row => ({ id: row.id, title: row.title }));
  }
  // Thiệp xóa hẳn giữ lại dòng nhưng tên rỗng (purge), nên bỏ qua tên rỗng.
  async titles(ownerId, ids) {
    const [rows] = await this.client.execute(
      `SELECT id,title FROM designs WHERE owner_id=? AND title<>'' AND id IN (${ids.map(() => '?').join(',')})`,
      [ownerId, ...ids],
    );
    return rows.map(row => ({ id: row.id, title: row.title }));
  }
  async currentRevision(ownerId, id) {
    const [[row]] = await this.client.execute(
      'SELECT revision FROM designs WHERE id=? AND owner_id=? AND archived_at IS NULL',
      [id, ownerId],
    );
    if (!row) throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
    return Number(row.revision);
  }
  async get(ownerId, id, { includeArchived = false } = {}) {
    const [rows] = await this.client.execute(
      'SELECT * FROM designs WHERE id=? AND owner_id=?' + (includeArchived ? '' : ' AND archived_at IS NULL') + ' LIMIT 1',
      [id, ownerId],
    );
    return designFromRow(rows[0]);
  }
  async create(ownerId, mutationId, requestHash, design, assets = [], prepareCopies) {
    return canvasTransaction(this.client, async (tx) => {
      await lockOwner(tx, ownerId);
      const [requests] = await tx.execute(
        "SELECT * FROM design_create_requests WHERE owner_id=? AND mutation_id=? FOR UPDATE",
        [ownerId, mutationId],
      );
      if (requests.length) {
        sameRequest(requests[0].request_hash, requestHash);
        const [rows] = await tx.execute(
          "SELECT * FROM designs WHERE id=? AND owner_id=?",
          [requests[0].design_id, ownerId],
        );
        if (!rows[0] || rows[0].archived_at) throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
        return { design: designFromRow(rows[0]), replayed: true };
      }
      if (prepareCopies) {
        const [[usage]] = await tx.execute("SELECT COALESCE(SUM(bytes),0) bytes FROM design_assets WHERE owner_id=? AND status<>'removed'", [ownerId]);
        assets = await prepareCopies(AUDIO_LIMITS.ownerBytes - Number(usage.bytes));
      }
      await tx.execute(
        `INSERT INTO designs
        (id,owner_id,title,source_kind,template_id,template_version_id,provenance,policy,revision,schema_version,document,document_hash,created_at,updated_at,archived_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`,
        [
          design.id,
          ownerId,
          design.title,
          design.source.kind,
          design.source.templateId || null,
          design.source.templateVersionId || null,
          JSON.stringify(design.provenance),
          JSON.stringify(design.policy),
          design.revision,
          design.schemaVersion || design.document.schemaVersion,
          JSON.stringify(design.document),
          design.documentHash,
          mysqlDate(design.createdAt),
          mysqlDate(design.updatedAt),
        ],
      );
      for (const asset of assets) await assetsModule.insertAssetRow(tx, ownerId, design.id, asset);
      await ensureAssets(
        tx,
        ownerId,
        (design.document.assets || []).map((a) => a.assetId),
      );
      await insertDesignAssetRefs(tx, design.id, (design.document.assets || []).map(asset => asset.assetId));
      await tx.execute(
        "INSERT INTO design_create_requests(owner_id,mutation_id,request_hash,design_id) VALUES (?,?,?,?)",
        [ownerId, mutationId, requestHash, design.id],
      );
      return { design, replayed: false };
    });
  }
  async findCreate(ownerId, mutationId, requestHash) {
    const [requests] = await this.client.execute('SELECT request_hash,design_id FROM design_create_requests WHERE owner_id=? AND mutation_id=?', [ownerId, mutationId]);
    if (!requests.length) return null;
    sameRequest(requests[0].request_hash, requestHash);
    const [rows] = await this.client.execute('SELECT * FROM designs WHERE id=? AND owner_id=?', [requests[0].design_id, ownerId]);
    if (!rows.length) throw canvasError(409, 'CREATE_RESULT_UNAVAILABLE', 'Không tìm thấy kết quả tạo nháp đã ghi nhận.');
    if (rows[0].archived_at) throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
    return { design: designFromRow(rows[0]), replayed: true };
  }
  async save(ownerId, id, input, validateCurrent = () => {}) {
    return canvasTransaction(this.client, async (tx) => {
      const design = await lockedDesign(tx, ownerId, id);
      const [mutations] = await tx.execute(
        "SELECT request_hash,response FROM design_mutations WHERE design_id=? AND owner_id=? AND mutation_id=? FOR UPDATE",
        [id, ownerId, input.mutationId],
      );
      if (mutations.length) {
        sameRequest(mutations[0].request_hash, input.requestHash);
        return { ...jsonValue(mutations[0].response), replayed: true };
      }
      sameRevision(design, input.expectedRevision);
      if (design.revision >= 4294967294)
        throw canvasError(
          409,
          "REVISION_LIMIT",
          "Thiết kế đã đạt giới hạn revision kỹ thuật.",
        );
      await validateCurrent(design, tx);
      await ensureAssets(tx, ownerId, input.assetIds || []);
      const [result] = await tx.execute(
        `UPDATE designs SET title=?,document=?,document_hash=?,schema_version=?,revision=revision+1,updated_at=UTC_TIMESTAMP(3)
        WHERE id=? AND owner_id=? AND revision=? AND archived_at IS NULL`,
        [
          input.title,
          JSON.stringify(input.document),
          input.documentHash,
          input.document.schemaVersion,
          id,
          ownerId,
          input.expectedRevision,
        ],
      );
      if (result.affectedRows !== 1)
        throw canvasError(409, "REVISION_CONFLICT", "Thiết kế đã thay đổi.");
      await tx.execute("DELETE FROM design_asset_refs WHERE design_id=?", [id]);
      await insertDesignAssetRefs(tx, id, [...new Set(input.assetIds || [])]);
      const ack = {
        designId: id,
        mutationId: input.mutationId,
        savedRevision: design.revision + 1,
        documentHash: input.documentHash,
        replayed: false,
      };
      await tx.execute(
        "INSERT INTO design_mutations(design_id,owner_id,mutation_id,request_hash,response) VALUES (?,?,?,?,?)",
        [id, ownerId, input.mutationId, input.requestHash, JSON.stringify(ack)],
      );
      return ack;
    });
  }
  async archive(ownerId, id) {
    return canvasTransaction(this.client, async (tx) => {
      await lockedDesign(tx, ownerId, id);
      await tx.execute(
        "UPDATE designs SET archived_at=UTC_TIMESTAMP(3) WHERE id=? AND owner_id=?",
        [id, ownerId],
      );
    });
  }
  async restore(ownerId, id) {
    const [result] = await this.client.execute(
      `UPDATE designs SET archived_at=NULL WHERE owner_id=? AND id=? AND archived_at IS NOT NULL AND ${senderCard}`,
      [ownerId, id]);
    if (!result.affectedRows) throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
  }
  async purge(ownerId, id) {
    return canvasTransaction(this.client, async tx => {
      await lockOwner(tx, ownerId);
      const [rows] = await tx.execute(`SELECT id ${trashedDrafts} AND id=? FOR UPDATE`, [ownerId, id]);
      if (!rows.length) throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
      await tx.execute('DELETE FROM design_mutations WHERE design_id=?', [id]);
      await tx.execute('DELETE FROM design_asset_refs WHERE design_id=?', [id]);
      await tx.execute(`DELETE a FROM design_assets a WHERE a.design_id=?
        AND NOT EXISTS (SELECT 1 FROM design_asset_refs d WHERE d.asset_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM gift_asset_refs g WHERE g.asset_id=a.id)`, [id]);
      // Retain the identity referenced by create keys, shared assets, payments and immutable publications.
      await tx.execute(`UPDATE designs SET title='',document='{}',document_hash='',policy=JSON_OBJECT(),
        provenance=JSON_OBJECT('purged', TRUE) WHERE id=?`, [id]);
    });
  }
  async insertAsset(ownerId, designId, asset, options = {}) {
    return assetsModule.insertAsset(this.client, ownerId, designId, asset, options);
  }
  async requireAudio() {
    return assetsModule.requireAudio(this.client);
  }
  async requireMusic() {
    return assetsModule.requireMusic(this.client);
  }
  async getAsset(ownerId, assetId) {
    return assetsModule.getAsset(this.client, ownerId, assetId);
  }
  async draftImages(ownerId, designId, ids) {
    if (!ids.length) return [];
    const [rows] = await this.client.execute(
      `SELECT id,created_at FROM design_assets WHERE owner_id=? AND design_id=? AND status='ready'
       AND media_kind='image' AND id IN (${ids.map(() => '?').join(',')})`,
      [ownerId, designId, ...ids],
    );
    return rows.map(row => ({ id: row.id, ownerId, designId, createdAt: iso(row.created_at) }));
  }
  async close() {
    await this.client.close();
  }
}
