// Run: node test.js   (uses a temporary database; does not touch your real data)
process.env.DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/nr-');
Object.assign(process.env, { INVITE_CODE: 'TESTCODE', ADMIN_PASSWORD: 'adminpw', PAYSTACK_SECRET_KEY: 'sk_test_x', PUBLIC_URL: 'http://localhost:3000' });
const assert = require('assert');
const crypto = require('crypto');
const { server, db, clock, setFetch } = require('./server.js');
const H = 36e5, D = 864e5;
const at = (m, d, h) => Date.UTC(2026, m - 1, d, h - 1, 0, 0); // Lagos time (UTC+1)
let T = at(12, 7, 10); clock.now = () => T;

server.listen(0, async () => {
  const base = 'http://localhost:' + server.address().port;
  const client = () => ({ cookie: '' });
  const call = async (c, m, p, b, h = {}) => {
    const r = await fetch(base + p, { method: m, headers: { ...(b ? { 'Content-Type': 'application/json' } : {}), cookie: c ? c.cookie : '', ...h }, body: b ? JSON.stringify(b) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc && c) c.cookie = sc.split(';')[0];
    return { s: r.status, d: await r.json().catch(() => ({})) };
  };
  const admin = { authorization: 'Basic ' + Buffer.from('admin:adminpw').toString('base64') };
  const A = client(), B = client();
  let r, ov;

  // ---- sign up, referral codes, login
  r = await call(A, 'POST', '/api/signup', { name: 'Andrew Test', phone: '08012345678', email: 'a@x.com', password: 'longenough', invite: 'wrong' }); assert.equal(r.s, 403);
  r = await call(A, 'POST', '/api/signup', { name: 'Andrew Test', phone: '08012345678', email: 'a@x.com', password: 'short', invite: 'TESTCODE' }); assert.equal(r.s, 400);
  r = await call(A, 'POST', '/api/signup', { name: 'Andrew Test', phone: '08012345678', email: 'a@x.com', password: 'longenough', invite: 'TESTCODE' });
  assert.equal(r.s, 200); assert.equal(r.d.referral.code, 'ANDRE'); assert.equal(r.d.balance, 0);
  r = await call(B, 'POST', '/api/signup', { name: 'Andrea Smith', phone: '08099999999', email: 'b@x.com', password: 'longenough', invite: 'TESTCODE', ref: 'nope1' }); assert.equal(r.s, 400);
  r = await call(B, 'POST', '/api/signup', { name: 'Andrea Smith', phone: '08099999999', email: 'b@x.com', password: 'longenough', invite: 'TESTCODE', ref: 'andre' });
  assert.equal(r.s, 200); assert.notEqual(r.d.referral.code, 'ANDRE'); assert.equal(r.d.referral.code.length, 5);
  r = await call(A, 'GET', '/api/me'); assert.equal(r.d.referral.count, 1); assert.equal(r.d.referral.earned, 0);
  const A2 = client();
  assert.equal((await call(A2, 'POST', '/api/login', { id: 'A@X.com', password: 'longenough' })).s, 200);
  assert.equal((await call(client(), 'POST', '/api/login', { id: '+2348012345678', password: 'longenough' })).s, 200);
  r = await call(client(), 'POST', '/api/login', { id: '08012345678', password: '123456789' }); assert.equal(r.s, 401); assert.match(r.d.error, /Wrong password/);
  r = await call(client(), 'POST', '/api/login', { id: 'nobody@x.com', password: 'longenough' }); assert.equal(r.s, 401); assert.match(r.d.error, /No account/);

  // ---- deposits: unconfirmed ones are invisible and not counted
  r = await call(A, 'POST', '/api/deposit', { amount: 40000, sender: 'Andrew Test' });
  assert.equal(r.d.balance, 0); assert.equal(r.d.history.length, 0);
  ov = await call(null, 'GET', '/api/admin/overview', null, admin); assert.equal(ov.d.pending.length, 1); assert.equal(ov.d.pending[0].code, 'NR-00001'); assert.equal(ov.d.pending[0].meta.sender, 'Andrew Test');
  assert.equal((await call(null, 'GET', '/api/admin/overview')).s, 401);
  await call(null, 'POST', `/api/admin/tx/${ov.d.pending[0].id}/approve`, {}, admin);
  r = await call(A, 'GET', '/api/me'); assert.equal(r.d.balance, 40000); assert.equal(r.d.history.length, 1);

  // referral bonus is paid when the friend's first deposit is confirmed (once)
  for (let i = 0; i < 2; i++) {
    await call(B, 'POST', '/api/deposit', { amount: 1000, sender: 'Andrea Smith' });
    ov = await call(null, 'GET', '/api/admin/overview', null, admin);
    await call(null, 'POST', `/api/admin/tx/${ov.d.pending[0].id}/approve`, {}, admin);
  }
  r = await call(A, 'GET', '/api/me'); assert.equal(r.d.referral.earned, 350); assert.equal(r.d.balance, 40350);

  // ---- check-in every 24 hours, with streak
  r = await call(A, 'POST', '/api/checkin', {}); assert.equal(r.d.balance, 40400); assert.equal(r.d.streak, 1);
  assert.equal((await call(A, 'POST', '/api/checkin', {})).s, 409);
  T += 25 * H; r = await call(A, 'POST', '/api/checkin', {}); assert.equal(r.d.streak, 2);
  T += 3 * D; r = await call(A, 'POST', '/api/checkin', {}); assert.equal(r.d.streak, 1); // missed days reset it

  // ---- investment + cash back after 24 hours
  const beforeBuy = (await call(A, 'GET', '/api/me')).d.balance;
  r = await call(A, 'POST', '/api/invest', { vehicle: 'bicycle' }); const afterBuy = r.d.balance; assert.equal(afterBuy, beforeBuy - 5000 + 200); // instant cash back bonus
  T += 23 * H; r = await call(A, 'GET', '/api/me'); assert.equal(r.d.balance, afterBuy);
  T += 2 * H; r = await call(A, 'GET', '/api/me'); assert.equal(r.d.balance, afterBuy + 700);
  T += 2 * D; r = await call(A, 'GET', '/api/me'); assert.equal(r.d.balance, afterBuy + 700 * 3);
  r = await call(A, 'POST', '/api/invest', { vehicle: 'bike' }); assert.equal(r.d.perDay, 1900);
  assert.equal(r.d.totalInvested, 15000); assert.ok(r.d.nextPayout > T);

  await call(A, 'POST', '/api/deposit', { amount: 60000, sender: 'Andrew Test' });
  ov = await call(null, 'GET', '/api/admin/overview', null, admin); await call(null, 'POST', `/api/admin/tx/${ov.d.pending[0].id}/approve`, {}, admin);

  // ---- withdrawals: only on the 8th, min 10,000, PIN, max 2 saved accounts
  const acct = (n) => ({ bank: 'GTBank', accountNumber: '012345678' + n, accountName: 'Andrew Test' });
  T = at(12, 9, 10);
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, ...acct(1) }); assert.equal(r.s, 400); assert.match(r.d.error, /8th/);
  r = await call(A, 'GET', '/api/me'); assert.equal(r.d.withdraw.open, false); assert.equal(r.d.withdraw.next, '2027-01-08');
  T = at(12, 8, 10);
  r = await call(A, 'GET', '/api/me'); assert.equal(r.d.withdraw.open, true); const bal0 = r.d.balance;
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, ...acct(1) }); assert.equal(r.s, 400); assert.match(r.d.error, /PIN/);
  assert.equal((await call(A, 'POST', '/api/pin', { password: 'longenough', pin: '12ab' })).s, 400);
  assert.equal((await call(A, 'POST', '/api/pin', { password: 'longenough', pin: '4321' })).s, 200);
  r = await call(A, 'POST', '/api/withdraw', { amount: 12000, pin: '4321', ...acct(1) }); assert.equal(r.s, 400); // below minimum
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, pin: '0000', ...acct(1) }); assert.equal(r.s, 401);
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, pin: '4321', ...acct(1) }); assert.equal(r.s, 200);
  assert.equal(r.d.accounts.length, 1); assert.equal(r.d.balance, bal0 - 15000); // saved automatically, amount held
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, pin: '4321', ...acct(2) }); assert.equal(r.d.accounts.length, 2);
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, pin: '4321', ...acct(3) }); assert.equal(r.s, 400); assert.match(r.d.error, /up to 2/);
  const saved = r.d && (await call(A, 'GET', '/api/me')).d.accounts;
  r = await call(A, 'POST', '/api/withdraw', { amount: 15000, pin: '4321', accountId: saved[0].id }); assert.equal(r.s, 200);
  r = await call(A, 'POST', '/api/bank/remove', { id: saved[1].id }); assert.equal(r.d.accounts.length, 1);
  r = await call(A, 'POST', '/api/bank/add', acct(4)); assert.equal(r.d.accounts.length, 2);
  r = await call(A, 'POST', '/api/withdraw', { amount: 10000000, pin: '4321', accountId: saved[0].id }); assert.equal(r.s, 400);
  ov = await call(null, 'GET', '/api/admin/overview', null, admin); const w = ov.d.pending.filter((x) => x.type === 'withdrawal'); assert.equal(w.length, 3);
  const before = (await call(A, 'GET', '/api/me')).d.balance;
  await call(null, 'POST', `/api/admin/tx/${w[0].id}/reject`, {}, admin);
  assert.equal((await call(A, 'GET', '/api/me')).d.balance, before + 15000); // refunded

  // ---- profile, password
  r = await call(A, 'POST', '/api/profile', { name: 'Andrew T', phone: '08012345678', email: 'a@x.com' }); assert.equal(r.d.user.name, 'Andrew T');
  assert.equal((await call(A, 'POST', '/api/profile', { name: 'X Y', phone: '08099999999', email: 'a@x.com' })).s, 409);
  assert.equal((await call(A, 'POST', '/api/password', { current: 'wrongwrong', next: 'newpassword1' })).s, 401);
  assert.equal((await call(A, 'POST', '/api/password', { current: 'longenough', next: 'newpassword1' })).s, 200);
  assert.equal((await call(A2, 'GET', '/api/me')).s, 401); // other sessions are signed out

  // ---- online payment (Paystack, stubbed)
  let paid = true;
  setFetch(async (url, o) => url.includes('initialize')
    ? { ok: true, json: async () => ({ status: true, data: { authorization_url: 'https://pay.test/x' } }) }
    : { ok: true, json: async () => ({ status: true, data: { status: paid ? 'success' : 'abandoned', currency: 'NGN', amount: 200000 } }) });
  r = await call(A, 'POST', '/api/deposit/paystack', { amount: 2000 }); assert.equal(r.d.url, 'https://pay.test/x');
  const ref = JSON.parse(db.prepare("SELECT meta FROM tx WHERE json_extract(meta,'$.gateway')='paystack'").get().meta).reference;
  const b2 = (await call(A, 'GET', '/api/me')).d.balance;
  ov = await call(null, 'GET', '/api/admin/overview', null, admin); assert.equal(ov.d.pending.filter((x) => x.type === 'deposit').length, 0); // online payments never need manual approval
  r = await call(A, 'POST', '/api/deposit/verify', { reference: ref }); assert.equal(r.d.balance, b2 + 2000);
  r = await call(A, 'POST', '/api/deposit/verify', { reference: ref }); assert.equal(r.d.balance, b2 + 2000); // no double credit
  const body = JSON.stringify({ event: 'charge.success', data: { reference: 'nothing' } });
  assert.equal((await call(null, 'POST', '/api/paystack/webhook', JSON.parse(body), { 'x-paystack-signature': 'bad' })).s, 401);
  const sig = crypto.createHmac('sha512', 'sk_test_x').update(body).digest('hex');
  assert.equal((await fetch(base + '/api/paystack/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-paystack-signature': sig }, body })).status, 200);

  // ---- pages
  for (const p of ['/', '/app', '/terms', '/style.css', '/app.js']) assert.equal((await fetch(base + p)).status, 200, p);
  assert.equal((await fetch(base + '/server.js')).status, 404);
  assert.equal((await fetch(base + '/admin')).status, 401);
  console.log('All tests passed'); server.close(); process.exit(0);
});
