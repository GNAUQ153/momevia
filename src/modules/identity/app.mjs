import { environment } from '../../shared/config.mjs';
import { Router } from '../../shared/http.mjs';
import { createRepositories } from './repositories.mjs';
import { registerRoutes } from './routes.mjs';
import { IdentityService } from './identity.service.mjs';
import { CredentialsService } from './credentials.service.mjs';
import { SessionStore } from './sessions.service.mjs';
import { RoleService } from './roles.service.mjs';
import { AuthLimits } from './auth-limits.mjs';
import { provisionTestAccount } from './test-account.service.mjs';
import { MySqlSessionStore, MySqlRoleService } from './mysql.repositories.mjs';
import { RecoveryService, recoveryMailer } from './recovery.service.mjs';

export async function createApp(config = environment(), { sendRecoveryMail = recoveryMailer(config), recoveryNow, mysqlClient } = {}) {
  const { users: repo, sessions: sessionsRepo, client, mode } = createRepositories(mysqlClient);
  if (mode === 'mysql') await repo.all(); // Fail fast if MySQL/migrations are unavailable.
  const sessions = mode === 'mysql' ? new MySqlSessionStore(client, repo, config.jwtSecret)
    : new SessionStore(sessionsRepo, repo, config.jwtSecret);
  const credentials = new CredentialsService(repo);
  await provisionTestAccount(credentials, config.testAccount);
  const roles = mode === 'mysql' ? new MySqlRoleService(repo) : new RoleService(repo);
  const authLimits = new AuthLimits();
  const service = new IdentityService({ users: repo, sessions, config });
  const recovery = new RecoveryService({ users: repo, credentials, secret: config.internalKey, sendMail: sendRecoveryMail, now: recoveryNow });
  const router = new Router();
  registerRoutes(router, { config, credentials, sessions, authLimits, roles, service, recovery });
  const prune = () => Promise.resolve().then(() => roles.pruneHistory()).catch(() => {
    console.error('Identity role history cleanup failed.');
  });
  const cleanup = setInterval(prune, 60 * 60_000);
  cleanup.unref();
  void prune();
  return { router, sessions, service, close: async () => { clearInterval(cleanup); authLimits.close(); if (!mysqlClient) await client?.close(); } };
}
