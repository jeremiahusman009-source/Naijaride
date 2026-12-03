'use strict';
// Naija Ride - zero-dependency server (Node 22.13+). Built-in SQLite, built-in crypto.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

// ---------- .env file (optional): KEY=value per line, so you don't retype settings ----------
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env file, that's fine */ }
const env = process.env;

// ---------- CONFIG (edit the vehicles here) ----------
const VEHICLES = [
  { id: 'bicycle', name: 'Bicycle', price: 5000, earn: 700, bonus: 200 },   // earn = daily return, bonus = instant cash back when you invest
  { id: 'bike', name: 'Bike', price: 10000, earn: 1200, bonus: 300 },
  { id: 'keke', name: 'Keke', price: 15000, earn: 1700, bonus: 400 },
  { id: 'car', name: 'Car', price: 20000, earn: 2200, bonus: 500 },
  { id: 'truck', name: 'Truck', price: 30000, earn: 3500, bonus: 1000 },
];
const CHECKIN_REWARD = 50;
const REFERRAL_BONUS = 350;
const MIN_DEPOSIT = 5000;
const MIN_WITHDRAW = 15000;
const WITHDRAW_DAY = 8;       // withdrawals are open only on this day of every month (Lagos time)
const MAX_ACCOUNTS = 2;      // saved bank accounts per person
const MAX_AMOUNT = 5000000;
const DAY = 864e5;
const PORT = Number(env.PORT) || 3000;
const PROD = env.NODE_ENV === 'production';
const INVITE_CODE = env.INVITE_CODE || '';          // if set, people need this code to sign up. Leave empty for open sign-up.
const ADMIN_USER = env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = env.ADMIN_PASSWORD || '';    // admin is disabled unless this is set
const EARNINGS_MODE = env.EARNINGS_MODE || 'auto';  // 'auto' pays cash back; 'off' stops it
const REFERRAL_TRIGGER = env.REFERRAL_TRIGGER === 'signup' ? 'signup' : 'deposit'; // pay ₦350 at sign-up or at the friend's first confirmed deposit
const BANK = { bank: env.BANK_NAME || 'MoneyMaster PSB', number: env.BANK_ACCOUNT_NUMBER || '7054532089', name: env.BANK_ACCOUNT_NAME || '' };
const TRUST_PROXY = env.TRUST_PROXY === '1';
const PAYSTACK_KEY = env.PAYSTACK_SECRET_KEY || '';  // optional: turns on online card/bank payments
const PUBLIC_URL = (env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SUPPORT = { whatsapp: (env.SUPPORT_WHATSAPP || '').replace(/\D/g, ''), email: env.SUPPORT_EMAIL || '' };
let httpFetch = (...a) => fetch(...a);
const clock = { now: () => Date.now() }; // tests replace this to travel in time

// ---------- DATABASE ----------
const DATA_DIR = env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'naijaride.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL,
  pw TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tx(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), type TEXT NOT NULL,
  title TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'done', meta TEXT,
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS investments(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), vehicle TEXT NOT NULL,
  price INTEGER NOT NULL, earn INTEGER NOT NULL, last_credit TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS bank_accounts(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), bank TEXT NOT NULL,
  account_number TEXT NOT NULL, account_name TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tx_user ON tx(user_id, id);
`);
const hasCol = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some((x) => x.name === c);
const addCol = (t, c, def) => { if (hasCol(t, c)) return false; db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); return true; };
for (const [c, d] of [['pin', 'TEXT'], ['ref_code', 'TEXT'], ['referred_by', 'INTEGER'], ['ref_paid', 'INTEGER DEFAULT 0'], ['last_checkin', 'INTEGER'], ['streak', 'INTEGER DEFAULT 0']]) addCol('users', c, d);
if (addCol('investments', 'credited', 'INTEGER NOT NULL DEFAULT 0')) { // older data was paid by calendar day: carry that over
  db.exec(`UPDATE investments SET credited = MAX(0, CAST(julianday(last_credit) - julianday(date(created)) AS INTEGER)) WHERE last_credit != ''`);
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_ref ON users(ref_code)');

const run = (sql, ...p) => db.prepare(sql).run(...p);
const get = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ---------- HELPERS ----------
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const lagosFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' });
const today = () => lagosFmt.format(new Date(clock.now())); // YYYY-MM-DD in Lagos
const payCode = (id) => 'NR-' + String(id).padStart(5, '0'); // goes in the bank transfer description so you can tell who paid
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const left = (ms) => `${Math.floor(ms / 36e5)}h ${Math.ceil((ms % 36e5) / 6e4)}m`;
const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const parseSql = (s) => Date.parse(String(s).replace(' ', 'T') + 'Z');

function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + '$' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPw(pw, stored) {
  const [salt, hash] = String(stored).split('$');
  const a = Buffer.from(hash || '', 'hex'), b = crypto.scryptSync(pw, salt || '', 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function safeEq(a, b) { return crypto.timingSafeEqual(Buffer.from(sha(String(a))), Buffer.from(sha(String(b)))); }

function normPhone(p) {
  let s = String(p || '').replace(/[\s\-()]/g, '');
  if (/^0\d{10}$/.test(s)) s = '+234' + s.slice(1);
  else if (/^234\d{10}$/.test(s)) s = '+' + s;
  if (!/^\+\d{10,15}$/.test(s)) fail(400, 'Enter a valid phone number, e.g. +2348012345678');
  return s;
}
function cleanEmail(e) {
  const s = String(e || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || s.length > 120) fail(400, 'Enter a valid email address');
  return s;
}
function amountOf(v, min) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > MAX_AMOUNT) fail(400, `Enter a whole-naira amount from ₦${min.toLocaleString('en-US')}`);
  return n;
}

const hits = new Map();
function limit(key, max, ms) {
  const now = Date.now(); const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + ms }); return; }
  if (++h.n > max) fail(429, 'Too many attempts. Please wait a few minutes.');
}
setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (v.reset < n) hits.delete(k); run('DELETE FROM sessions WHERE expires < ?', n); }, 600000).unref();

// ---------- DATES ----------
const withdrawOpen = () => Number(today().slice(8)) === WITHDRAW_DAY;
function nextWithdraw() { // YYYY-MM-DD of the next (or current) withdrawal day
  let [y, m, d] = today().split('-').map(Number);
  if (d > WITHDRAW_DAY) { m += 1; if (m > 12) { m = 1; y += 1; } }
  return `${y}-${String(m).padStart(2, '0')}-${String(WITHDRAW_DAY).padStart(2, '0')}`;
}
const prettyDay = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-NG', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// ---------- MONEY ----------
// Done transactions count. Pending withdrawals are held (counted) so money can't be spent twice;
// pending deposits don't count until approved. Rejected never count.
function balanceOf(uid) {
  return get(`SELECT COALESCE(SUM(CASE WHEN status='done' THEN amount WHEN status='pending' AND amount<0 THEN amount ELSE 0 END),0) AS b
              FROM tx WHERE user_id=?`, uid).b;
}
function addTx(uid, type, title, amount, status = 'done', meta = null) {
  return run('INSERT INTO tx(user_id,type,title,amount,status,meta) VALUES(?,?,?,?,?,?)',
    uid, type, title, amount, status, meta ? JSON.stringify(meta) : null).lastInsertRowid;
}
// Daily return: every investment pays its daily amount 24 hours after purchase, then every 24 hours. Missed days are caught up.
function accrue() {
  if (EARNINGS_MODE !== 'auto') return;
  const now = clock.now();
  transaction(() => {
    for (const r of all('SELECT * FROM investments')) {
      const due = Math.floor((now - parseSql(r.created)) / DAY) - r.credited;
      if (due < 1) continue;
      const v = VEHICLES.find((x) => x.id === r.vehicle);
      addTx(r.user_id, 'earning', `Daily return - ${v ? v.name : r.vehicle}`, r.earn * due);
      run('UPDATE investments SET credited = credited + ? WHERE id=?', due, r.id);
    }
  });
}
function referralBonus(uid, trigger) {
  if (REFERRAL_TRIGGER !== trigger) return;
  const u = get('SELECT referred_by, ref_paid FROM users WHERE id=?', uid);
  if (!u || !u.referred_by || u.ref_paid) return;
  run('UPDATE users SET ref_paid=1 WHERE id=?', uid);
  addTx(u.referred_by, 'referral', 'Referral bonus', REFERRAL_BONUS);
}
// 5 letters from the person's name; if taken, some letters are swapped for random ones.
function refCodeFor(name) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let base = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
  while (base.length < 5) base += A[crypto.randomInt(A.length)];
  let code = base;
  for (let i = 0; get('SELECT 1 x FROM users WHERE ref_code=?', code); i++) {
    const keep = Math.max(1, 4 - Math.floor(i / 8));
    code = base.slice(0, keep) + Array.from({ length: 5 - keep }, () => A[crypto.randomInt(A.length)]).join('');
  }
  return code;
}
for (const u of all('SELECT id,name FROM users WHERE ref_code IS NULL')) run('UPDATE users SET ref_code=? WHERE id=?', refCodeFor(u.name), u.id);

function saveAccount(uid, b) {
  const num = String(b.accountNumber || '').replace(/\s/g, '');
  if (!/^\d{10}$/.test(num)) fail(400, 'Account number must be 10 digits');
  const bank = String(b.bank || '').trim().slice(0, 60), name = String(b.accountName || '').trim().slice(0, 80);
  if (!bank || !name) fail(400, 'Enter the bank name and account name');
  const same = get('SELECT * FROM bank_accounts WHERE user_id=? AND account_number=? AND bank=?', uid, num, bank);
  if (same) return same;
  if (get('SELECT COUNT(*) c FROM bank_accounts WHERE user_id=?', uid).c >= MAX_ACCOUNTS)
    fail(400, `You can save up to ${MAX_ACCOUNTS} bank accounts. Remove one first to add another.`);
  const id = run('INSERT INTO bank_accounts(user_id,bank,account_number,account_name) VALUES(?,?,?,?)', uid, bank, num, name).lastInsertRowid;
  return get('SELECT * FROM bank_accounts WHERE id=?', id);
}

// ---------- SESSIONS ----------
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function startSession(res, uid) {
  const token = crypto.randomBytes(32).toString('hex');
  const ttl = 30 * DAY;
  run('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)', sha(token), uid, Date.now() + ttl);
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ttl / 1000}${PROD ? '; Secure' : ''}`);
}
function userFrom(req) {
  const t = parseCookies(req).sid; if (!t) return null;
  return get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?', sha(t), Date.now()) || null;
}
const needUser = (req) => userFrom(req) || fail(401, 'Please log in');

function adminOk(req) {
  if (!ADMIN_PASSWORD) fail(403, 'Admin is disabled. Set ADMIN_PASSWORD on the server.');
  const h = req.headers.authorization || '';
  if (h.startsWith('Basic ')) {
    const [u, ...p] = Buffer.from(h.slice(6), 'base64').toString().split(':');
    if (safeEq(u, ADMIN_USER) && safeEq(p.join(':'), ADMIN_PASSWORD)) return true;
  }
  const e = new HttpError(401, 'Admin login required'); e.basic = true; throw e;
}

// ---------- API ----------
function overview(u0) {
  accrue();
  const u = get('SELECT * FROM users WHERE id=?', u0.id), now = clock.now();
  const owned = {};
  for (const r of all('SELECT vehicle, COUNT(*) c FROM investments WHERE user_id=? GROUP BY vehicle', u.id)) owned[r.vehicle] = r.c;
  const inv = all('SELECT * FROM investments WHERE user_id=?', u.id);
  const nextCheckin = u.last_checkin && now - u.last_checkin < DAY ? u.last_checkin + DAY : 0;
  const nextPayout = EARNINGS_MODE === 'auto' && inv.length ? Math.min(...inv.map((r) => parseSql(r.created) + (r.credited + 1) * DAY)) : 0;
  return {
    user: { id: u.id, payCode: payCode(u.id), name: u.name, email: u.email, phone: u.phone, since: u.created, hasPin: !!u.pin },
    balance: balanceOf(u.id),
    owned,
    perDay: inv.reduce((a, r) => a + r.earn, 0),
    totalInvested: inv.reduce((a, r) => a + r.price, 0),
    totalEarnings: get(`SELECT COALESCE(SUM(amount),0) s FROM tx WHERE user_id=? AND status='done' AND type IN ('earning','cashback','checkin','referral')`, u.id).s,
    streak: u.last_checkin && now - u.last_checkin < 2 * DAY ? u.streak || 0 : 0,
    nextCheckin, nextPayout,
    referral: {
      code: u.ref_code, link: `${PUBLIC_URL}/app?ref=${u.ref_code}`, bonus: REFERRAL_BONUS, trigger: REFERRAL_TRIGGER,
      count: get('SELECT COUNT(*) c FROM users WHERE referred_by=?', u.id).c,
      earned: get(`SELECT COALESCE(SUM(amount),0) s FROM tx WHERE user_id=? AND type='referral' AND status='done'`, u.id).s,
    },
    accounts: all('SELECT id, bank, account_number AS accountNumber, account_name AS accountName FROM bank_accounts WHERE user_id=? ORDER BY id', u.id),
    withdraw: { open: withdrawOpen(), next: nextWithdraw(), nextPretty: prettyDay(nextWithdraw()), min: MIN_WITHDRAW, day: WITHDRAW_DAY },
    // Deposits that are not confirmed yet are NOT shown in the wallet.
    history: all(`SELECT id,type,title,amount,status,created FROM tx WHERE user_id=? AND status!='rejected'
                  AND NOT (type='deposit' AND status='pending') ORDER BY id DESC LIMIT 50`, u.id),
  };
}

const routes = {
  'GET /api/config': () => ({
    vehicles: VEHICLES, reward: CHECKIN_REWARD, referralBonus: REFERRAL_BONUS, bank: BANK, minDeposit: MIN_DEPOSIT,
    minWithdraw: MIN_WITHDRAW, withdrawDay: WITHDRAW_DAY, maxAccounts: MAX_ACCOUNTS,
    inviteRequired: !!INVITE_CODE, paystack: !!PAYSTACK_KEY, support: SUPPORT,
  }),

  'POST /api/signup': (req, res, b, ip) => {
    limit('su:' + ip, 10, 600000);
    if (INVITE_CODE && !safeEq(String(b.invite || '').trim(), INVITE_CODE)) fail(403, 'That invite code is not valid.');
    const name = String(b.name || '').trim();
    if (name.length < 2 || name.length > 80) fail(400, 'Enter your full name');
    const phone = normPhone(b.phone), email = cleanEmail(b.email);
    if (String(b.password || '').length < 8) fail(400, 'Password must be at least 8 characters');
    const rc = String(b.ref || '').trim().toUpperCase();
    const referrer = rc ? get('SELECT id FROM users WHERE ref_code=?', rc) || fail(400, 'That referral code is not valid') : null;
    if (get('SELECT 1 x FROM users WHERE phone=? OR email=?', phone, email)) fail(409, 'An account with this phone or email already exists');
    const id = transaction(() => {
      const uid = run('INSERT INTO users(name,phone,email,pw,ref_code,referred_by) VALUES(?,?,?,?,?,?)',
        name, phone, email, hashPw(b.password), refCodeFor(name), referrer ? referrer.id : null).lastInsertRowid;
      referralBonus(uid, 'signup');
      return uid;
    });
    startSession(res, id);
    return overview({ id });
  },

  'POST /api/login': (req, res, b, ip) => {
    limit('li:' + ip, 15, 600000);
    const id = String(b.id || b.phoneOrEmail || b.phone || b.email || '').trim();
    let u;
    if (id.includes('@')) u = get('SELECT * FROM users WHERE email=?', id.toLowerCase());
    else { try { u = get('SELECT * FROM users WHERE phone=?', normPhone(id)); } catch { u = null; } }
    if (!u) fail(401, 'No account found with that phone or email. Please sign up first.');
    if (!checkPw(String(b.password || ''), u.pw)) fail(401, 'Wrong password. Please try again.');
    startSession(res, u.id);
    return overview(u);
  },

  'POST /api/logout': (req, res) => {
    const t = parseCookies(req).sid; if (t) run('DELETE FROM sessions WHERE token=?', sha(t));
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return { ok: true };
  },

  'GET /api/me': (req) => overview(needUser(req)),

  'POST /api/checkin': (req) => {
    const u = needUser(req);
    transaction(() => {
      const f = get('SELECT last_checkin l, streak s FROM users WHERE id=?', u.id), now = clock.now();
      if (f.l && now - f.l < DAY) fail(409, `Your next check-in opens in ${left(f.l + DAY - now)}`);
      const streak = f.l && now - f.l < 2 * DAY ? (f.s || 0) + 1 : 1;
      run('UPDATE users SET last_checkin=?, streak=? WHERE id=?', now, streak, u.id);
      addTx(u.id, 'checkin', 'Daily Check-in Reward', CHECKIN_REWARD);
    });
    return overview(u);
  },

  'POST /api/invest': (req, res, b) => {
    const u = needUser(req);
    const v = VEHICLES.find((x) => x.id === b.vehicle) || fail(400, 'Unknown vehicle');
    transaction(() => {
      if (balanceOf(u.id) < v.price) fail(400, `Not enough balance for the ${v.name}. Deposit first.`);
      addTx(u.id, 'invest', `Investment - ${v.name}`, -v.price);
      run('INSERT INTO investments(user_id,vehicle,price,earn,created,credited) VALUES(?,?,?,?,?,0)', u.id, v.id, v.price, v.earn, sqlTime(clock.now()));
      if (EARNINGS_MODE === 'auto') addTx(u.id, 'cashback', `Cash back - ${v.name}`, v.bonus); // instant cash back, paid once when they invest
    });
    return overview(u);
  },

  'POST /api/deposit': (req, res, b) => {
    const u = needUser(req);
    const amount = amountOf(b.amount, MIN_DEPOSIT);
    const sender = String(b.sender || b.reference || '').trim().slice(0, 60);
    if (!sender) fail(400, 'Enter the name on the account you sent the money from');
    if (get(`SELECT COUNT(*) c FROM tx WHERE user_id=? AND type='deposit' AND status='pending'`, u.id).c >= 5) fail(400, 'You have too many deposits waiting for confirmation. Please wait.');
    addTx(u.id, 'deposit', 'Deposit', amount, 'pending', { sender, code: payCode(u.id) });
    return overview(u);
  },

  'POST /api/withdraw': (req, res, b) => {
    const u = needUser(req);
    if (!withdrawOpen()) fail(400, `Withdrawals open on the ${WITHDRAW_DAY}th of every month. Next withdrawal day: ${prettyDay(nextWithdraw())}.`);
    const amount = amountOf(b.amount, MIN_WITHDRAW);
    if (!u.pin) fail(400, 'Set a 4-digit withdrawal PIN first (Profile > Security & PIN).');
    limit('wpin:' + u.id, 8, 600000);
    if (!checkPw(String(b.pin || ''), u.pin)) fail(401, 'Wrong PIN');
    transaction(() => {
      if (balanceOf(u.id) < amount) fail(400, 'Not enough balance to withdraw that amount');
      const acct = b.accountId
        ? get('SELECT * FROM bank_accounts WHERE id=? AND user_id=?', Number(b.accountId), u.id) || fail(400, 'Choose one of your saved bank accounts')
        : saveAccount(u.id, b); // new details are saved automatically (up to 2)
      addTx(u.id, 'withdrawal', 'Withdrawal', -amount, 'pending', { bank: acct.bank, accountNumber: acct.account_number, accountName: acct.account_name });
    });
    return overview(u);
  },

  'POST /api/bank/add': (req, res, b) => { const u = needUser(req); saveAccount(u.id, b); return overview(u); },
  'POST /api/bank/remove': (req, res, b) => {
    const u = needUser(req);
    run('DELETE FROM bank_accounts WHERE id=? AND user_id=?', Number(b.id), u.id);
    return overview(u);
  },

  'POST /api/profile': (req, res, b) => {
    const u = needUser(req);
    const name = String(b.name || '').trim();
    if (name.length < 2 || name.length > 80) fail(400, 'Enter your full name');
    const phone = normPhone(b.phone), email = cleanEmail(b.email);
    if (get('SELECT 1 x FROM users WHERE (phone=? OR email=?) AND id!=?', phone, email, u.id)) fail(409, 'That phone or email is already used by another account');
    run('UPDATE users SET name=?, phone=?, email=? WHERE id=?', name, phone, email, u.id);
    return overview(u);
  },

  'POST /api/password': (req, res, b) => {
    const u = needUser(req); limit('pw:' + u.id, 8, 600000);
    if (!checkPw(String(b.current || ''), u.pw)) fail(401, 'Your current password is wrong');
    if (String(b.next || '').length < 8) fail(400, 'New password must be at least 8 characters');
    run('UPDATE users SET pw=? WHERE id=?', hashPw(String(b.next)), u.id);
    run('DELETE FROM sessions WHERE user_id=? AND token!=?', u.id, sha(parseCookies(req).sid));
    return overview(u);
  },

  'POST /api/pin': (req, res, b) => {
    const u = needUser(req); limit('pin:' + u.id, 8, 600000);
    if (!checkPw(String(b.password || ''), u.pw)) fail(401, 'Your password is wrong');
    if (!/^\d{4}$/.test(String(b.pin || ''))) fail(400, 'PIN must be exactly 4 digits');
    run('UPDATE users SET pin=? WHERE id=?', hashPw(String(b.pin)), u.id);
    return overview(u);
  },

  // Online payment (Paystack). Only works when PAYSTACK_SECRET_KEY is set.
  'POST /api/deposit/paystack': async (req, res, b) => {
    const u = needUser(req);
    if (!PAYSTACK_KEY) fail(400, 'Online payment is not switched on yet. Please use bank transfer.');
    const amount = amountOf(b.amount, MIN_DEPOSIT);
    limit('ps:' + u.id, 10, 600000);
    const reference = `NR${u.id}-${crypto.randomBytes(6).toString('hex')}`;
    const r = await httpFetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST', headers: { Authorization: 'Bearer ' + PAYSTACK_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: u.email, amount: amount * 100, currency: 'NGN', reference, callback_url: PUBLIC_URL + '/app' }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.status || !j.data) fail(502, 'Could not start the payment. Please try again.');
    addTx(u.id, 'deposit', 'Deposit (online)', amount, 'pending', { gateway: 'paystack', reference });
    return { url: j.data.authorization_url };
  },
  'POST /api/deposit/verify': async (req, res, b) => {
    const u = needUser(req);
    await settlePaystack(String(b.reference || ''), u.id);
    return overview(u);
  },
  'POST /api/paystack/webhook': async (req, res, b, ip, raw) => {
    const sig = String(req.headers['x-paystack-signature'] || '');
    const want = crypto.createHmac('sha512', PAYSTACK_KEY || 'x').update(raw).digest('hex');
    if (!PAYSTACK_KEY || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) fail(401, 'Bad signature');
    if (b.event === 'charge.success' && b.data && b.data.reference) await settlePaystack(String(b.data.reference));
    return { ok: true };
  },

  'GET /api/admin/overview': (req) => {
    adminOk(req); accrue();
    const pending = all(`SELECT t.id,t.user_id,t.type,t.amount,t.meta,t.created,u.name,u.phone FROM tx t JOIN users u ON u.id=t.user_id
                         WHERE t.status='pending' AND (t.meta IS NULL OR json_extract(t.meta,'$.gateway') IS NULL) ORDER BY t.id`)
      .map((r) => ({ ...r, code: payCode(r.user_id), meta: r.meta ? JSON.parse(r.meta) : {} }));
    const users = all('SELECT id,name,phone,email,created,ref_code FROM users ORDER BY id').map((u) => ({ ...u, code: payCode(u.id), balance: balanceOf(u.id) }));
    const inv = get('SELECT COUNT(*) n, COALESCE(SUM(price),0) invested, COALESCE(SUM(earn),0) perDay FROM investments');
    return {
      pending, users,
      stats: { users: users.length, owed: users.reduce((a, x) => a + x.balance, 0), invested: inv.invested, perDay: inv.perDay, investments: inv.n,
               withdrawOpen: withdrawOpen(), nextWithdraw: prettyDay(nextWithdraw()), earningsMode: EARNINGS_MODE },
    };
  },
};

// Asks Paystack directly whether a payment really succeeded (never trusts the browser or webhook body).
async function settlePaystack(reference, uid) {
  if (!PAYSTACK_KEY || !reference) return;
  const t = get(`SELECT * FROM tx WHERE json_extract(meta,'$.gateway')='paystack' AND json_extract(meta,'$.reference')=?`, reference);
  if (!t || (uid && t.user_id !== uid) || t.status !== 'pending') return;
  const r = await httpFetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), { headers: { Authorization: 'Bearer ' + PAYSTACK_KEY } });
  const j = await r.json().catch(() => ({}));
  const d = j && j.data;
  if (!r.ok || !d) return;
  if (d.status === 'success' && d.currency === 'NGN' && d.amount === t.amount * 100) {
    if (run(`UPDATE tx SET status='done' WHERE id=? AND status='pending'`, t.id).changes) referralBonus(t.user_id, 'deposit');
  } else if (d.status === 'failed' || d.status === 'abandoned') run(`UPDATE tx SET status='rejected' WHERE id=? AND status='pending'`, t.id);
}

function adminAction(req, m) {
  adminOk(req);
  const t = get('SELECT * FROM tx WHERE id=?', Number(m[1])) || fail(404, 'Not found');
  if (t.status !== 'pending') fail(409, 'Already handled');
  if (t.meta && JSON.parse(t.meta).gateway) fail(409, 'Online payments confirm automatically');
  transaction(() => {
    run('UPDATE tx SET status=? WHERE id=?', m[2] === 'approve' ? 'done' : 'rejected', t.id);
    if (m[2] === 'approve' && t.type === 'deposit') referralBonus(t.user_id, 'deposit');
  });
  return { ok: true };
}

// ---------- STATIC + SERVER ----------
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PAGES = { '/': 'index.html', '/app': 'app.html', '/admin': 'admin.html', '/terms': 'terms.html' };
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; frame-ancestors 'none'",
};

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...HEADERS });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 20000) { reject(new HttpError(413, 'Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { req.raw = Buffer.concat(chunks).toString(); resolve(chunks.length ? JSON.parse(req.raw) : {}); } catch { reject(new HttpError(400, 'Bad request')); } });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
    if (p.startsWith('/api/')) {
      let handler = routes[`${req.method} ${p}`], m;
      if (!handler && req.method === 'POST' && (m = p.match(/^\/api\/admin\/tx\/(\d+)\/(approve|reject)$/))) handler = (r) => adminAction(r, m);
      if (!handler) fail(404, 'Not found');
      let body = {};
      if (req.method === 'POST') {
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) fail(415, 'JSON only');
        body = await readBody(req);
      }
      return send(res, 200, await handler(req, res, body, ip, req.raw || ''));
    }
    if (req.method !== 'GET') fail(405, 'Method not allowed');
    const file = PAGES[p] || p.slice(1);
    const full = path.join(PUB, file);
    if (!full.startsWith(PUB + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) fail(404, 'Page not found');
    if (file === 'admin.html') adminOk(req);
    send(res, 200, fs.readFileSync(full), MIME[path.extname(full)] || 'application/octet-stream');
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.basic) res.setHeader('WWW-Authenticate', 'Basic realm="Naija Ride admin"');
      return send(res, e.status, { error: e.message });
    }
    console.error(e);
    send(res, 500, { error: 'Something went wrong on our side. Please try again.' });
  }
});

if (require.main === module) {
  accrue();
  setInterval(() => { try { accrue(); } catch (e) { console.error(e); } }, 600000).unref();
  server.listen(PORT, () => {
    console.log(`Naija Ride running on http://localhost:${PORT}`);
    if (INVITE_CODE) console.log('Sign-up needs your invite code.'); else console.log('Sign-up is OPEN to everyone (no INVITE_CODE set).');
    if (!ADMIN_PASSWORD) console.log('! ADMIN_PASSWORD not set: admin page is disabled.');
  });
}
module.exports = { server, db, clock, setFetch: (f) => { httpFetch = f; } };
