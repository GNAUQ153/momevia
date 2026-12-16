import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const password = 'SyntheticSmoke2026';
const credentials = () => ({ consent: registrationConsent(true, true), name: 'Người dùng kiểm thử', email: `smoke-${randomUUID()}@example.test`, password, confirmPassword: password });
const session = headers => {
  const cookie = headers.get('set-cookie');
  assert.match(cookie || '', /^session=/);
  assert.match(cookie, /;\s*HttpOnly/i);
  return cookie.split(';')[0];
};

function client(base) {
  return async (route, { body, cookie, status = 200 } = {}) => {
    const response = await fetch(base + '/api' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, `${route}: ${JSON.stringify(data)}`);
    return { data, headers: response.headers };
  };
}

async function auth(base) {
  const call = client(base);
  const account = credentials();
  const created = await call('/auth/register', { body: account, status: 201 });
  assert.equal(created.data.user.email, account.email);
  assert(!('passwordHash' in created.data.user));
  const { data } = await call('/auth/me', { cookie: session(created.headers) });
  assert.equal(data.user.email, account.email);
  assert(!('passwordHash' in data.user));
  await call('/auth/register', { body: { ...account, email: account.email.toUpperCase() }, status: 409 });
  await call('/auth/login', { body: { email: account.email, password: 'WrongSynthetic2026' }, status: 401 });
  await call('/auth/login', { body: { email: account.email.toUpperCase(), password } });
  console.log('PASS đăng ký, cookie HttpOnly, email chuẩn hóa và từ chối mật khẩu sai');
}

async function ui(base) {
  const routes = [
    '/login', '/register', '/explore', '/policies/general', '/policies/payment', '/policies/privacy', '/policies/content',
    '/js/pages/policies.js', '/js/pages/design-sets.js', '/css/auth-pages.css', '/css/card-studio.css', '/css/pagination.css', '/css/legal.css',
  ];
  for (const route of routes) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200, route);
    assert((await response.text()).length > 50, route);
  }
  console.log(`PASS ${routes.length} route và tài nguyên giao diện`);
}

async function upgrade(base) {
  const call = client(base);
  const front = await fetch(base);
  assert.equal(front.status, 200);
  const html = await front.text();
  for (const marker of ['Momevia', 'data-action="support"']) assert(html.includes(marker));
  if (!html.includes('/css/upgrade.css')) {
    const sheet=html.match(/data-full-css="(\/assets\/app\/styles-[\w-]+\.css)"/)?.[1];
    assert(sheet,'Built HTML must identify its complete stylesheet.');
    const response=await fetch(base+sheet);assert.equal(response.status,200);assert((await response.text()).includes('.brand-mark'),'Built stylesheet must include the upgrade brand styles.');
  }
  // Logo trên thanh đầu trang và con dấu phong thư.
  const logo = await fetch(base + '/assets/momevia-mark.webp');
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get('content-type'), /^image\/webp/);

  const account = credentials();
  session((await call('/auth/register', { body: account, status: 201 })).headers);
  const second = session((await call('/auth/register', { body: credentials(), status: 201 })).headers);

  const ticket = { name: account.name, email: account.email, topic: 'Tạo và chia sẻ quà', message: 'Mình cần hỗ trợ một vấn đề khi tạo quà trên điện thoại.' };
  const result = await call('/support/requests', { body: ticket, status: 201 });
  assert.match(result.data.ticket.code, /^HT-\d{4}-[A-F0-9]{8}$/);
  await call('/support/admin/requests', { cookie: second, status: 403 });
  await call('/support/requests', { body: { ...ticket, email: 'invalid' }, status: 400 });
  console.log('PASS trang chủ, logo cục bộ, đăng ký và Support');
}

// Kho mẫu, Yêu thích, Creator, duyệt mẫu, quyền mẫu và mua mẫu đã gỡ (Card Studio thay thế).
// Các route cũ phải trả 404; tạo bản nháp từ mẫu trả 410; đổi role vẫn chỉ do Admin.
async function retired(base, adminCode) {
  const call = client(base);
  assert.equal((await call('/auth/providers')).data.demo, true);
  const cookie = session((await call('/auth/demo', { body: { name: 'Người kiểm thử', deviceId: randomUUID() } })).headers);
  for (const route of ['/catalog/templates', '/catalog/templates/sunny-wishes', '/catalog/favorites',
    '/catalog/creator/templates', '/catalog/admin/pending', '/checkout/licenses/sunny-wishes', '/designs/library'])
    await call(route, { cookie, status: 404 });
  const gift = { recipientName: 'Mai', senderName: 'An', message: 'Chúc mừng sinh nhật!', templateId: 'sunny-wishes' };
  await call('/gifts/gifts', { cookie, body: gift, status: 404 });
  await call('/checkout/orders/demo-purchase', { cookie, body: { templateId: 'sunny-wishes' }, status: 404 });
  await call('/checkout/payments/create', { cookie, body: { templateId: 'sunny-wishes', method: 'payos' }, status: 404 });
  await call('/designs/designs', { cookie, body: { source: { kind: 'template', templateId: 'sunny-wishes' }, mutationId: randomUUID() }, status: 410 });

  // Role Creator đã gỡ: route nâng quyền cũ không còn, Admin cũng không gán được role này.
  await call('/auth/creator', { cookie, body: {}, status: 404 });
  assert(adminCode, 'Cần DEMO_ADMIN_CODE riêng của fixture.');
  const admin = session((await call('/auth/demo-admin', { body: { code: adminCode } })).headers);
  const userId = (await call('/auth/me', { cookie })).data.user.id;
  await call(`/auth/admin/users/${encodeURIComponent(userId)}/role`, { cookie: admin, body: { role: 'creator' }, status: 400 });
  assert.equal((await call('/auth/me', { cookie })).data.user.role, 'sender');
  await call('/catalog/creator/templates', { cookie, body: { title: 'Mẫu cũ', subtitle: 'Không còn nhận.', theme: 'rose', price: 0 }, status: 404 });
  console.log('PASS route kho mẫu, Yêu thích, role Creator và mua mẫu đã gỡ; bản nháp từ mẫu bị từ chối');
}

const suites = { auth, upgrade, retired, ui };
export async function runHttpSmoke(base, { group = 'all', adminCode } = {}) {
  if (group !== 'all' && !Object.hasOwn(suites, group)) throw new Error(`Không có nhóm smoke ${group}.`);
  const selected = group === 'all' ? Object.values(suites) : [suites[group]];
  for (const run of selected) await run(base, adminCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runHttpSmoke(process.env.PUBLIC_BASE_URL || 'http://localhost:4100', {
    group: process.argv[2] || 'upgrade', adminCode: process.env.DEMO_ADMIN_CODE,
  });
