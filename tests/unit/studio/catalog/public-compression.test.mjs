import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { Router, HttpError } from '../../../../src/shared/http.mjs';
import { registerStudioCatalogRoutes } from '../../../../src/modules/studio-catalog/index.mjs';

const data = { sets: Array.from({ length: 150 }, (_, id) => ({ id, name: 'Thiệp mùa xuân', revision: 2 })) };

async function read(encoding, { url = '/studio-catalog?kind=set', method = 'GET', headers = {}, payload = data } = {}) {
  const router = new Router();
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    getHeader(name) { return this.headers[name.toLowerCase()]; },
    hasHeader(name) { return this.getHeader(name) !== undefined; },
    writeHead(status, fields) {
      this.status = status;
      for (const [name, value] of Object.entries(fields)) this.setHeader(name, value);
    },
    end(body) { this.body = Buffer.from(body ?? ''); },
  };
  registerStudioCatalogRoutes(router, {
    catalog: {
      publicList({ kind }) {
        if (kind !== 'set') throw new HttpError(400, 'Bad kind');
        return payload;
      },
      adminList: () => data,
    },
    resolveUser: () => ({ role: 'admin' }),
  });
  await router.handle({ method, url, headers: { 'accept-encoding': encoding, ...headers } }, response);
  return response;
}

test('Public catalog negotiates gzip without changing the UTF-8 representation or freshness', async () => {
  for (const header of ['br, gzip', 'GZip ; q=0.8', '*;q=0.7', 'identity;q=0, gzip']) {
    const { status, headers, body } = await read(header);
    assert.equal(status, 200);
    assert.equal(headers['content-encoding'], 'gzip');
    assert.match(headers.vary, /Accept-Encoding/i);
    assert.equal(headers['cache-control'], 'no-store');
    assert.equal(headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.equal(Number(headers['content-length']), body.length);
    assert.deepEqual(gunzipSync(body), Buffer.from(JSON.stringify(data)));
  }
});

test('Explicit gzip rejection overrides wildcard and higher identity preference wins', async () => {
  for (const header of [undefined, '', 'identity', 'br', 'gzip;q=0, *', 'gzip;q=0.1, identity;q=1', 'gzip;q=bad']) {
    const { headers, body } = await read(header);
    assert.equal(headers['content-encoding'], undefined);
    assert.match(headers.vary, /Accept-Encoding/i);
    assert.equal(headers['cache-control'], 'no-store');
    assert.deepEqual(JSON.parse(body), data);
  }
});

test('A rejected identity representation must not be used as a fallback', async () => {
  for (const [encoding, options] of [
    ['identity;q=0, gzip;q=0'], ['*;q=0'], ['gzip, identity;q=0', { headers: { range: 'bytes=1-3' } }],
  ]) {
    const response = await read(encoding, options);
    assert.equal(response.status, 406);
    assert.equal(response.body.length, 0);
    assert.match(response.headers.vary, /Accept-Encoding/i);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  assert.equal((await read('*;q=0, identity')).status, 200);
  assert.equal((await read('*;q=0, gzip', { payload: { sets: [] } })).headers['content-encoding'], 'gzip');
});

test('Small, range, Admin, error and unsupported HEAD responses stay uncompressed', async () => {
  for (const [options, status] of [
    [{ payload: { sets: [] } }, 200], [{ headers: { range: 'bytes=1-3' } }, 200],
    [{ url: '/admin/studio-catalog' }, 200], [{ url: '/studio-catalog?kind=invalid' }, 400],
    [{ method: 'HEAD' }, 404],
  ]) {
    const response = await read('gzip', options);
    assert.equal(response.status, status);
    assert.equal(response.headers['content-encoding'], undefined);
  }
});
