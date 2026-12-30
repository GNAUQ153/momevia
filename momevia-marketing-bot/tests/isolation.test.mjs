import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, requireIsolation } from '../scripts/simulation.mjs';
import { Socket } from 'node:net';

test('S02 · từ chối ghi trên DB chưa xác minh, socket chưa khóa và DB gắn thêm', () => {
  const app=fixture();
  const offline=Socket.prototype.connect;
  try {
    const before=app.sql.prepare('SELECT total_changes() n').get().n;
    assert.throws(()=>requireIsolation({prepare:()=>({all:()=>[{name:'main',file:'unknown'}]})}),/BLOCKED/);
    Socket.prototype.connect=()=>{ throw Error('Không được kết nối'); };
    assert.throws(()=>requireIsolation(app.sql),/BLOCKED/);
    Socket.prototype.connect=offline;
    app.sql.exec("ATTACH DATABASE ':memory:' AS more");
    assert.throws(()=>requireIsolation(app.sql),/BLOCKED/);
    assert.equal(app.sql.prepare('SELECT total_changes() n').get().n,before);
  } finally { Socket.prototype.connect=offline; app.close(); }
});
