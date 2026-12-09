import { createHmac } from 'node:crypto';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export async function attestStagingDatabase(req, res, mysql, env = process.env) {
  const nonce = req.headers['x-momevia-staging-check'];
  if (env.RAILWAY_ENVIRONMENT_NAME !== 'staging' || !uuid.test(env.RAILWAY_ENVIRONMENT_ID ?? '') ||
      req.method !== 'GET' || typeof nonce !== 'string' || !uuid.test(nonce) ||
      !['DESIGNS_STORAGE','GIFTS_STORAGE','IDENTITY_STORAGE'].every(key=>env[key] === 'mysql')) return;
  const [[row]] = await mysql.execute('SELECT DATABASE() AS db, @@server_uuid AS uuid');
  const proof = createHmac('sha256',String(row.uuid)).update([nonce,env.RAILWAY_ENVIRONMENT_ID,row.db].join('\n')).digest('hex');
  res.setHeader('x-momevia-staging-id',env.RAILWAY_ENVIRONMENT_ID);
  res.setHeader('x-momevia-staging-db',proof);
  res.setHeader('cache-control','no-store');
}
