import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MySqlGiftsRepository, MySqlRepliesRepository } from '../../../src/modules/gifts/storage/mysql.repositories.mjs';

const userId = randomUUID();

test('gift reply uses one SQL transaction and atomic increment, and rejects expired gifts', async () => {
  const giftId=randomUUID();
  let count=0, inserted=0, transactions=0;
  const client={async withTransaction(work){ transactions++;
    return work({execute:async(sql)=>{
      if(sql.includes('SELECT expires_at')) return [[{expires_at:'2030-01-01 00:00:00.000'}]];
      if(sql.includes('INSERT INTO gift_replies')) inserted++;
      if(sql.includes('reply_count=reply_count+1')) count++;
      return [{affectedRows:1}];
    }});
  }};
  const gifts=new MySqlGiftsRepository(client);
  const reply={id:randomUUID(),giftId,name:'Bạn',message:'Lời đáp',createdAt:'2026-11-17T00:00:00.000Z'};
  assert.deepEqual(await gifts.addReply(giftId,reply),reply);
  assert.equal(transactions,1);
  assert.equal(inserted,1);
  assert.equal(count,1);

  const expired = new MySqlGiftsRepository({async withTransaction(work) {
    return work({execute:async() => [[{expires_at:'2020-01-01 00:00:00.000'}]]});
  }});
  await assert.rejects(expired.addReply(giftId,reply),{status:410});
});

test('MySQL accepts one reply for a single-recipient gift inside the locked transaction', async () => {
  const giftId = randomUUID();
  const run = async taken => {
    const calls = [];
    const gifts = new MySqlGiftsRepository({ async withTransaction(work) {
      return work({ execute: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.includes('SELECT expires_at')) return [[{ expires_at: '2030-01-01 00:00:00.000', payload: '{"deliveryMode":"single"}' }]];
        if (sql.includes('recipient_id <=> ?')) return [taken];
        return [[]];
      } });
    } });
    const reply = { id: randomUUID(), giftId, name: 'Bạn', message: 'Lời đáp', createdAt: '2026-11-17T00:00:00.000Z' };
    return { result: gifts.addReply(giftId, reply), calls };
  };
  const fresh = await run([]);
  await fresh.result;
  assert.deepEqual(fresh.calls.find(call => call.sql.includes('recipient_id <=> ?')).params, [giftId, null]);
  assert.ok(fresh.calls.some(call => call.sql.includes('INSERT INTO gift_replies')));
  const second = await run([{ recipient_id: null }]);
  await assert.rejects(second.result, { status: 409, messageKey: 'errors.gift.replyAlreadySent' });
  assert.equal(second.calls.some(call => call.sql.includes('INSERT INTO gift_replies')), false);
});

test('MySQL gifts/replies query by owner and gift with parameters, never load all users', async () => {
  const calls=[];
  const client={ async execute(sql,params=[]) {
    calls.push({sql,params});
    if(sql.includes('FROM gifts g WHERE g.user_id=?')) return [[{id:randomUUID(),slug:'a'.repeat(24),user_id:userId,
      template_id:'template',recipient_name:'Mai',sender_name:'An',message:'Hello',
      reply_count:0,created_at:'2026-11-17 00:00:00.000',expires_at:'2027-11-17 00:00:00.000',payload:'{}'}]];
    return [[]];
  }};
  const gifts=new MySqlGiftsRepository(client);
  const replies=new MySqlRepliesRepository(client);
  assert.equal((await gifts.allForUser(userId)).length,1);
  assert.deepEqual(await replies.allForGift('gift-id'),[]);
  assert(calls.every(c=>c.sql.includes('?')));
  assert.deepEqual(calls.map(call => call.params), [[userId], ['gift-id']]);
});
