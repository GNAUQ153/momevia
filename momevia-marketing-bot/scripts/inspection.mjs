// Công cụ của người vận hành. Chỉ chạy SQL migration trong DB tham chiếu mới ở RAM.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

const directory = new URL('../migrations/',import.meta.url);
const migrations = readdirSync(directory).filter(n=>/^\d{4}_.*\.sql$/.test(n)).sort();
const inventory = "SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'";
const normalize = text => text.trim().replace(/\s+/g,' ');
function expected() {
  const db = new DatabaseSync(':memory:');
  try {
    return migrations.map(name=>{
      db.exec(readFileSync(new URL(name,directory),'utf8'));
      return db.prepare(inventory).all();
    });
  } finally { db.close(); }
}
function classify(rows,ledger) {
  const actual = new Map(rows.map(row=>[row.type+':'+row.name,normalize(row.sql)]));
  const versions=expected();
  const missing=versions.at(-1).filter(row=>actual.get(row.type+':'+row.name)!==normalize(row.sql));
  const old=versions[0].every(row=>actual.get(row.type+':'+row.name)===normalize(row.sql));
  const state=!actual.has('table:groups')&&!actual.has('table:updates')&&!actual.has('table:settings_versions')
    ? (rows.every(r=>r.name==='d1_migrations')?'empty':'incomplete')
    : missing.length ? old&&!actual.has('table:trend_runs')?'initial':'incomplete'
    : ledger?.some(name=>!migrations.includes(name))?'legacy'
    : ledger && migrations.some(name=>!ledger.includes(name))?'ledger-mismatch':'ready';
  return {state,migrations,missing:missing.map(row=>row.name)};
}
export function inspectRam(db,ledger) {
  const files=db.prepare('PRAGMA database_list').all();
  // integrity_check có thể mở thêm danh mục temp nội bộ trong RAM.
  if(files[0]?.name!=='main'||files.some(f=>f.file!==''||!['main','temp'].includes(f.name)))return {state:'unverified'};
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||
    db.prepare('PRAGMA foreign_key_check').get())return {state:'damaged'};
  return classify(db.prepare(inventory).all(),ledger);
}
export function localSchema() {
  const db=new DatabaseSync(':memory:');
  try {
    for(const name of migrations)db.exec(readFileSync(new URL(name,directory),'utf8'));
    return inspectRam(db);
  } finally { db.close(); }
}

// Adapter vận hành cung cấp định danh quan sát được, độc lập với đích đã duyệt.
export async function inspectBinding(expectedTarget,observed) {
  if(!observed?.db?.prepare)return {state:'offline'};
  const {db,binding,id}=observed;
  if(binding!=='BOT_DB'||id!==expectedTarget?.id||
    !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)||/^0[-0]*$/.test(id))
    return {state:'wrong-target'};
  try {
    const {results}=await db.prepare(inventory).all();
    if(!results.some(row=>row.name==='groups'))return classify(results);
    if(expectedTarget.tag&&!await db.prepare('SELECT 1 FROM database_identity WHERE singleton=1 AND tag=?')
      .bind(expectedTarget.tag).first())return {state:'wrong-tag'};
    const ledger=results.some(row=>row.name==='d1_migrations')?
      (await db.prepare('SELECT name FROM d1_migrations ORDER BY id').all()).results.map(row=>row.name):[];
    return classify(results,ledger);
  } catch {return {state:'unverified'};}
}
