import { environment } from '../../shared/runtime/config.mjs';
import { Router } from '../../shared/http.mjs';
import { createRepositories } from './accounts/repositories.mjs';
import { registerRoutes } from './routes.mjs';
import { IdentityService } from './identity.service.mjs';
import { CredentialsService } from './credentials.service.mjs';
import { SessionStore } from './sessions/sessions.service.mjs';
import { RoleService } from './accounts/roles.service.mjs';
import { createAuthLimits } from './auth-limits.mjs';
import { provisionTestAccount } from './accounts/test-account.service.mjs';
import { MySqlSessionStore, MySqlRoleService } from './accounts/mysql.repositories.mjs';
import { JsonLoginLog, MySqlLoginLog } from './sessions/login-log.mjs';
import { RecoveryService, recoveryMailer } from './recovery.service.mjs';
import { PasswordScreening } from './password-screening.mjs';
import { createAdminAudit } from '../admin-audit/index.mjs';

export async function createApp(config = environment(), {
  sendRecoveryMail = recoveryMailer(config), recoveryNow, mysqlClient, adminAudit,
  fetchPasswordRange = config.passwordBreachLookup ? globalThis.fetch : null,
} = {}) {
  const { users: repo, sessions: sessionsRepo, logins: loginsRepo, client, mode } = createRepositories(mysqlClient);
  if (mode === 'mysql') await repo.all(); // Fail fast if MySQL/migrations are unavailable.
  const sessions = mode === 'mysql' ? new MySqlSessionStore(client, repo, config.jwtSecret)
    : new SessionStore(sessionsRepo, repo, config.jwtSecret);
  const logins = mode === 'mysql' ? new MySqlLoginLog(client) : new JsonLoginLog(loginsRepo, repo);
  const metrics = { recoveryDeliveryFailed: 0, emailVerified: 0, passwordScreeningDegraded: 0 };
  const credentials = new CredentialsService(repo, new PasswordScreening({ fetchRange: fetchPasswordRange, metrics }));
  await provisionTestAccount(credentials, config.testAccount);
  const roles = mode === 'mysql' ? new MySqlRoleService(repo, {
    audit: adminAudit?.storage().mode === 'mysql' ? adminAudit : createAdminAudit({ mode, mysqlClient: client }),
  }) : new RoleService(repo);
  const authLimits = await createAuthLimits(client, config.internalKey);
  const service = new IdentityService({ users: repo, sessions, config, logins });
  const recovery = new RecoveryService({ users: repo, credentials, secret: config.internalKey, sendMail: sendRecoveryMail, now: recoveryNow, metrics });
  const router = new Router();
  registerRoutes(router, { config, credentials, sessions, authLimits, roles, service, recovery });
  const prune = () => Promise.resolve().then(() => roles.pruneHistory()).catch(() => {
    console.error('Identity role history cleanup failed.');
  }).then(() => logins.prune()).catch(() => {
    console.error('Identity login log cleanup failed.');
  });
  function report() {
    if (!Object.values(metrics).some(Boolean)) return;
    console.info('Momevia auth email totals', JSON.stringify(metrics));
    for (const key of Object.keys(metrics)) metrics[key] = 0;
  }
  const cleanup = setInterval(() => { report(); void prune(); }, 60 * 60_000);
  cleanup.unref();
  void prune();
  return { router, sessions, service, logins, accountAuditEvents: () => roles.auditEvents?.() ?? [],
    close: async () => { clearInterval(cleanup); report(); authLimits.close(); if (!mysqlClient) await client?.close(); } };
}
