// Isolated benchmark of the public gift GET. Requires a local mysql:8.4 Docker image.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { createDocument } from '../../web/js/shared/canvas/index.js';

const directory = mkdtempSync(path.join(os.tmpdir(), 'momevia-open-'));
const name = 'momevia-open-' + randomUUID();
const password = randomUUID();
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8',
  env: { ...process.env, MYSQL_ROOT_PASSWORD: password } }).trim();
const recipients = Array.from({ length: 200 }, (_, i) => ({
  id: randomUUID(), token: randomBytes(32).toString('base64url'), name: 'Reader ' + i,
}));
const gifts = ['link', 'sender'].map(read => ({ id: randomUUID(), slug: randomUUID(), read }));
const scenarios = [1, 5, 15];
const revalidate = process.argv.includes('--revalidate');
const samples = new Map();
const p95 = a => +a.slice().sort((x,y) => x-y)[Math.ceil(a.length * .95)-1].toFixed(2);

async function checkReaderChanges(client, origin, tags) {
  const gift = gifts[0], person = recipients[0];
  const url = origin+'/api/gifts/gifts/'+gift.slug+'/status?view=reader-v1&r='+person.token;
  const check = async (status, expected) => {
    const res = await fetch(url, {headers:{'if-none-match':tags.get(url)},signal:AbortSignal.timeout(5000)});
    assert.equal(res.status,status);
    if (status === 200) assert.equal((await res.json()).gift.replyCount,expected);
    else await res.arrayBuffer();
  };
  await check(304);
  // Move one reply without altering the total on the gift row.
  const [[reply]] = await client.execute('SELECT id FROM gift_replies WHERE gift_id=? AND recipient_id=? LIMIT 1',[gift.id,person.id]);
  await client.execute('UPDATE gift_replies SET recipient_id=? WHERE id=?',[recipients[1].id,reply.id]);
  await check(200,2);
  await client.execute('UPDATE gift_replies SET recipient_id=? WHERE id=?',[person.id,reply.id]);
  await check(304);
  await client.execute("INSERT INTO gift_moderation VALUES (?,'blocked',1,NOW(3))",[gift.id]);
  await check(410);
  await client.execute('DELETE FROM gift_moderation WHERE gift_id=?',[gift.id]);
  const [[original]] = await client.execute('SELECT payload FROM gifts WHERE id=?',[gift.id]);
  await client.execute("UPDATE gifts SET payload=JSON_SET(payload,'$.access.open','invite') WHERE id=?",[gift.id]);
  await check(403);
  await client.execute('UPDATE gifts SET payload=? WHERE id=?',[original.payload,gift.id]);
  await check(304);
}

async function seed(db) {
  const owner = randomUUID();
  await db.execute("INSERT INTO users(id,provider,provider_id,name,created_at,legacy_payload) VALUES (?,'qa',?,'QA',UTC_TIMESTAMP(3),'{}')",[owner,owner]);
  const documentSnapshot = createDocument({ presetId: 'envelope-basic' });
  const design = randomUUID(), version = randomUUID(), doc = JSON.stringify(documentSnapshot);
  await db.execute(`INSERT INTO designs(id,owner_id,title,source_kind,provenance,policy,revision,schema_version,document,document_hash,created_at,updated_at)
    VALUES (?,?,'QA','blank','{}','{}',1,1,?,'qa',NOW(3),NOW(3))`,[design,owner,doc]);
  await db.execute(`INSERT INTO design_versions(id,design_id,revision,schema_version,runtime_version,document_hash,document,created_at)
    VALUES (?,?,1,1,1,'qa',?,NOW(3))`,[version,design,doc]);
  for (const gift of gifts) {
    const payload = { recipientMode:'list', recipients, documentSnapshot, access:{open:'link',send:'link',read:gift.read} };
    await db.execute(`INSERT INTO gifts(id,slug,user_id,recipient_name,sender_name,message,created_at,expires_at,payload,reply_count,source_kind,design_version_id)
      VALUES (?,?,?,'Guest','Sender','QA',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3)+INTERVAL 1 DAY,?,600,'blank',?)`,[gift.id,gift.slug,owner,JSON.stringify(payload),version]);
    const rows = Array.from({length:600},(_,i)=>[randomUUID(),gift.id,'QA','QA reply '.repeat(16),new Date(),recipients[i%200].id,'unread']);
    await db.query('INSERT INTO gift_replies(id,gift_id,name,message,created_at,recipient_id,read_status) VALUES ?', [rows]);
  }
}

async function measure(createHttpApp, size, levels) {
  let waits = null;
  let statements = 0;
  // Time the driver's real acquisition callback, before pool.execute sends SQL.
  const client = new MySqlClient({env:{...process.env,MYSQL_CONNECTION_LIMIT:String(size)}, createPool(config) {
    const pool = mysql.createPool(config);
    const core = pool.pool;
    const acquire = core.getConnection.bind(core);
    core.getConnection = callback => {
      const start = performance.now();
      return acquire((err, connection) => {
        if (waits && !err) waits.push(performance.now() - start);
        callback(err, connection);
      });
    };
    return pool;
  }});
  const app = await createHttpApp(undefined,{createMysqlClient:()=>client});
  const service = app.modules.gifts.service;
  let renders = 0;
  const renderMethod = service.renderPublicGift ? 'renderPublicGift' : 'publicGift';
  const render = service[renderMethod].bind(service);
  service[renderMethod] = (...args) => { if (waits) renders++; return render(...args); };
  const execute = client.execute.bind(client);
  client.execute = (...args) => { if (waits) statements++; return execute(...args); };
  const server = app.listen(0,'127.0.0.1');
  try {
    await once(server,'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const tags = new Map();
    async function batch(concurrent, count) {
      const latencies = [];
      let next = 0;
      await Promise.all(Array.from({length:concurrent},async()=>{
        while(next<count) {
          const i = next++;
          const gift = gifts[i%2], recipient = recipients[Math.floor(i/2)%recipients.length];
          const start = performance.now();
          const url = origin+'/api/gifts/gifts/'+gift.slug+(revalidate?'/status?view=reader-v1&r=':'?r=')+recipient.token;
          const tag = tags.get(url);
          const res = await fetch(url,{headers:tag ? {'if-none-match':tag} : {},signal:AbortSignal.timeout(5000)});
          if (tag) {
            assert.equal(res.status,304); assert.equal((await res.arrayBuffer()).byteLength,0);
            latencies.push(performance.now()-start);
            continue;
          }
          assert.equal(res.status,200);
          const {gift:view} = await res.json();
          latencies.push(performance.now()-start);
          assert.equal(view.recipientName,recipient.name);
          assert.equal(view.replyCount,gift.read==='link'?3:undefined);
          assert.equal(view.documentSnapshot.bindings.recipientName.value,recipient.name);
          if (revalidate) { assert.ok(res.headers.get('etag')); tags.set(url,res.headers.get('etag')); }
        }
      }));
      return latencies;
    }
    await batch(15,revalidate ? 90 : 30);
    for(const concurrent of levels) {
      waits = [];
      statements = 0;
      renders = 0;
      const start = performance.now();
      const times = await batch(concurrent,90);
      const elapsed = performance.now()-start;
      const key = size+'/'+concurrent;
      const total = samples.get(key) ?? {waits:[],times:[],elapsed:0,statements:0,renders:0};
      total.statements += statements;
      total.renders += renders;
      total.waits.push(...waits); total.times.push(...times); total.elapsed+=elapsed;
      samples.set(key,total);
      waits = null;
    }
    assert.equal(client.active.size,0);
    if (revalidate && size === 5 && levels[0] === 1) await checkReaderChanges(client,origin,tags);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await app.close();
  }
}

let created = false, db;
const original = process.cwd();
try {
  process.chdir(directory);
  docker('run','--pull=never','-d','--name',name,'-p','127.0.0.1::3306','-e','MYSQL_ROOT_PASSWORD','-e','MYSQL_DATABASE=momevia_qa','mysql:8.4');
  created = true;
  const binding = docker('port',name,'3306/tcp');
  assert.match(binding,/^127\.0\.0\.1:\d+$/);
  const env = { NODE_ENV:'test', MYSQL_HOST:'127.0.0.1', MYSQL_PORT:binding.split(':')[1], MYSQL_DATABASE:'momevia_qa',
    MYSQL_USER:'root', MYSQL_PASSWORD:password, MOMEVIA_DATA_DIR:directory, JWT_SECRET:randomUUID(), INTERNAL_SERVICE_KEY:randomUUID(),
    IDENTITY_STORAGE:'mysql', GIFTS_STORAGE:'mysql', DESIGNS_STORAGE:'mysql', CHECKOUT_STORAGE:'mysql', SUPPORT_STORAGE:'mysql',
    PAYMENT_ENABLED:'false',PAYMENT_LIVE_ENABLED:'false', PUBLIC_BASE_URL:'http://127.0.0.1' };
  // No workstation DB credentials, mail, payments or .env from the checkout.
  for(const k of Object.keys(process.env)) if(!/^(PATH|HOME|USERPROFILE|TEMP|TMP|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|APPDATA|LOCALAPPDATA)$/i.test(k)) delete process.env[k];
  Object.assign(process.env,env);
  for(let i=0;i<100;i++) {
    try {db=await mysql.createConnection({host:env.MYSQL_HOST,port:Number(env.MYSQL_PORT),user:'root',password,database:env.MYSQL_DATABASE});break;}
    catch {await delay(400);}
  }
  assert.ok(db,'MySQL did not start');
  const migrate=fileURLToPath(new URL('../../database/scripts/mysql-migrate.mjs',import.meta.url));
  execFileSync(process.execPath,[migrate],{stdio:['ignore','pipe','pipe']});
  await seed(db);
  await db.end(); db=null;
  const {createHttpApp}=await import('../../src/server/app.mjs');
  for(const [size,levels] of [[5,scenarios],[10,scenarios],[10,[...scenarios].reverse()],[5,[...scenarios].reverse()]]) {
    await measure(createHttpApp,size,levels);
  }
  for(const [key,{waits,times,elapsed,statements,renders}] of samples) console.log(JSON.stringify({
    httpStatus:revalidate ? 304 : 200, statements, renders,
    poolAndConcurrency:key,opens:times.length, acquisitions:waits.length, waitP95Ms:p95(waits),
    httpP95Ms:p95(times), rps:+(1000*times.length/elapsed).toFixed(1),
  }));
} finally {
  try {await db?.end();} finally {
    if(created) docker('rm','-f','-v',name);
    process.chdir(original);
    if(path.dirname(directory)===os.tmpdir()&&path.basename(directory).startsWith('momevia-open-')) rmSync(directory,{recursive:true,force:true});
  }
}
