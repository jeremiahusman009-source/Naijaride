const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '₦' + Number(n).toLocaleString('en-US');
const left = (ts) => { const ms = Math.max(0, ts - Date.now()); return `${Math.floor(ms / 36e5)}h ${Math.ceil((ms % 36e5) / 6e4)}m`; };
const params = new URLSearchParams(location.search);
const S = { cfg: null, me: null, tab: 'home', sub: '', mode: params.get('mode') === 'login' ? 'login' : 'signup', pw: false, msg: null, panel: null, busy: false, acct: null, ref: (params.get('ref') || '').toUpperCase() };

const V_ICON = {
  bicycle: '<circle cx="13" cy="30" r="6"/><circle cx="35" cy="30" r="6"/><path d="M13 30l7-13h9l6 13M20 17l5 13"/>',
  bike: '<circle cx="12" cy="31" r="5"/><circle cx="36" cy="31" r="5"/><path d="M12 31h10l6-11h6l2 11M28 20l-3-4h-5"/>',
  keke: '<path d="M10 33V20l5-7h16l5 7v13z"/><circle cx="16" cy="34" r="3"/><circle cx="32" cy="34" r="3"/>',
  car: '<path d="M8 30v-5l4-8h24l4 8v5M8 30h32"/><circle cx="15" cy="32" r="3"/><circle cx="33" cy="32" r="3"/>',
  truck: '<path d="M8 32V17h18v15M26 23h8l5 6v3H26"/><circle cx="15" cy="34" r="3"/><circle cx="33" cy="34" r="3"/>',
};
const T_ICON = {
  home: '<path d="M4 11l8-7 8 7v9H4z"/>', invest: '<path d="M7 19v-7M12 19V5M17 19v-10"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 11h18M16 15h2"/>', profile: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>',
};

async function api(path, body) {
  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Something went wrong'); e.status = r.status; throw e; }
  return d;
}
const val = (id) => (document.getElementById(id) || {}).value || '';
const clear = (...ids) => ids.forEach((id) => { const e = document.getElementById(id); if (e) e.value = ''; });
const note = (kind, text) => { S.msg = { kind, text }; };
const noteHtml = () => (S.msg ? `<p class="note ${S.msg.kind}" role="status">${esc(S.msg.text)}</p>` : '');
const field = (id, label, o = {}) => `<label class="field">${label}<input id="${id}" type="${o.type || 'text'}" ${o.mode ? `inputmode="${o.mode}"` : ''} ${o.max ? `maxlength="${o.max}"` : ''} autocomplete="${o.ac || 'off'}" placeholder="${esc(o.ph || '')}" value="${esc(o.value || '')}"></label>`;
const back = (t) => `<button class="link" data-a="back">‹ Back</button><h1 style="font-size:30px;margin:0 0 16px">${t}</h1>${noteHtml()}`;
const LOGO = '<svg width="64" height="50" viewBox="0 0 44 34" aria-hidden="true"><rect x="2" y="20" width="8" height="12" rx="2" fill="currentColor"/><rect x="14" y="13" width="8" height="19" rx="2" fill="currentColor"/><rect x="26" y="6" width="8" height="26" rx="2" fill="currentColor"/><path d="M2 14L18 6l10-5h12M32 1h8v8" fill="none" stroke="#FFC72C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- auth ----------
function authView() {
  const su = S.mode === 'signup', c = S.cfg;
  const pwBox = (ph, ac) => `<div class="pw">${field('f-pw', 'Password', { type: S.pw ? 'text' : 'password', ph, ac })}<button class="eye" data-a="pw" aria-label="Show or hide password"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>`;
  const body = su
    ? `${field('f-phone', 'Phone Number', { type: 'tel', ph: '+234 801 234 5678', ac: 'tel' })}${field('f-email', 'Email Address', { type: 'email', ph: 'you@email.com', ac: 'email' })}${field('f-name', 'Full Name', { ph: 'Enter your full name', ac: 'name' })}${pwBox('At least 8 characters', 'new-password')}
       ${field('f-ref', 'Referral Code (optional)', { value: S.ref, ph: 'From a friend' })}${c.inviteRequired ? field('f-inv', 'Invite Code', { ph: 'Given to you by Naija Ride' }) : ''}
       <button class="btn block" data-a="signup" ${S.busy ? 'disabled' : ''}>Sign Up</button>
       <p class="sw">Already have an account? <button class="link" data-a="mode">Log In</button></p>`
    : `${field('f-id', 'Phone or Email', { ph: '+234 801 234 5678 or you@email.com', ac: 'username' })}${pwBox('Your password', 'current-password')}
       <button class="btn block" data-a="login" ${S.busy ? 'disabled' : ''}>Log In</button>
       <p class="sw">New here? <button class="link" data-a="mode">Create an account</button></p>`;
  return `<div class="auth"><div class="card center"><div style="color:var(--g);display:flex;justify-content:center">${LOGO}</div>
  <div style="font-size:34px;font-weight:800;letter-spacing:-1px;color:var(--g)">Naija Ride</div>
  <p style="margin:2px 0 18px;font-style:italic;font-weight:600">Invest Today, Grow Tomorrow</p>
  <div class="seg2"><button class="${su ? 'on' : ''}" data-a="setmode" data-m="signup">Sign Up</button><button class="${su ? '' : 'on'}" data-a="setmode" data-m="login">Log In</button></div>
  ${noteHtml()}${body}
  <p style="margin:6px 0 0;font-size:13px;color:var(--mut)">By signing up, you agree to our <a href="/terms" target="_blank" style="color:var(--g);font-weight:700">Terms &amp; Privacy</a>. Investing involves risk.</p></div></div>`;
}

// ---------- tabs ----------
function vehicleCard(v, i) {
  const n = S.me.owned[v.id] || 0, bg = i % 2 ? '#FFC72C' : '#0A7A35', fg = i % 2 ? '#111' : '#fff';
  return `<div class="veh"><div class="vi" style="background:${bg}"><svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="${fg}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${V_ICON[v.id] || ''}</svg></div>
  <div class="info"><div class="nm">${esc(v.name)}</div><div style="font-weight:700">${money(v.price)}</div><div class="ok" style="font-size:14px">Earn ${money(v.earn)} daily</div><div class="sub">+ ${money(v.bonus)} cash back the moment you invest</div></div>
  <div style="margin-left:auto;text-align:right">${n ? `<div class="sub" style="margin-bottom:6px">You own ${n}</div>` : ''}<button class="btn sm" data-a="invest" data-v="${v.id}" ${S.busy ? 'disabled' : ''}>Invest</button></div></div>`;
}

function homeView() {
  const m = S.me, c = S.cfg, r = m.referral, wait = m.nextCheckin > Date.now();
  const rtext = r.trigger === 'signup' ? `Earn ${money(r.bonus)} every time someone signs up with your code.` : `Earn ${money(r.bonus)} when a friend signs up with your code and makes their first confirmed deposit.`;
  return `<div class="top"><button class="avatar" data-a="tab" data-t="profile" aria-label="Profile">${esc(m.user.name[0].toUpperCase())}</button><h1 style="font-size:30px;flex:1">Hello, ${esc(m.user.name.split(' ')[0])}</h1></div>${noteHtml()}
  <div class="bal"><div style="font-weight:600;font-size:18px">Your Balance</div><div class="n">${money(m.balance)}</div>
  <div class="acts"><button class="btn" style="background:#0F8F40" data-a="panel" data-p="deposit">+ Deposit</button><button class="btn w" data-a="panel" data-p="withdraw">Withdraw</button></div></div>
  <div class="chk"><h2>Daily Check-in</h2><p style="margin:6px 0 4px">Check in daily to earn ${money(c.reward)}</p>
  <p style="margin:0 0 14px;font-size:14px;font-weight:700">Streak: ${m.streak} day${m.streak === 1 ? '' : 's'}${wait ? ` · next check-in in ${left(m.nextCheckin)}` : ''}</p>
  <button class="btn" data-a="checkin" style="min-width:220px;${wait ? 'background:#fff;color:var(--gd)' : ''}" ${wait || S.busy ? 'disabled' : ''}>${wait ? 'Claimed. Come back later' : 'Claim ' + money(c.reward)}</button></div>
  <div class="card" style="margin-top:18px"><h2 style="font-size:22px;margin:0 0 4px">Refer &amp; Earn ${money(r.bonus)}</h2><p style="margin:0 0 14px;color:#444">${rtext}</p>
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 140px;background:#E3F4E9;border-radius:12px;padding:10px 16px;text-align:center"><div class="sub">Your code</div><div style="font-size:28px;font-weight:800;letter-spacing:4px;color:var(--gd)">${esc(r.code)}</div></div>
  <button class="btn" data-a="copy" data-link="${esc(r.link)}">Copy link</button></div>
  <p style="margin:10px 0 0;font-size:14px;color:#555;word-break:break-all">${esc(r.link)}</p>
  <div style="display:flex;margin-top:14px;text-align:center"><div style="flex:1"><b style="font-size:30px">${r.count}</b><div class="sub">People who used your code</div></div><div style="flex:1"><b style="font-size:30px">${money(r.earned)}</b><div class="sub">Referral earnings</div></div></div></div>
  <h2 style="font-size:22px;margin:26px 0 12px">Investment Packages</h2><div style="display:flex;flex-direction:column;gap:12px">${c.vehicles.map(vehicleCard).join('')}</div>`;
}

function investView() {
  const m = S.me;
  return `<h1 class="center" style="font-size:34px">Investment</h1><p class="center" style="color:#444;margin:4px 0 22px">Choose a vehicle to invest &amp; earn</p>${noteHtml()}
  ${m.perDay ? `<p class="note good">You earn ${money(m.perDay)} a day in daily returns.${m.nextPayout ? ` Next daily return in ${left(m.nextPayout)}.` : ''}</p>` : ''}
  <div style="display:flex;flex-direction:column;gap:14px">${S.cfg.vehicles.map(vehicleCard).join('')}</div>
  <p class="note good" style="margin-top:20px">Your investment will earn daily income automatically. You get an instant cash back in your wallet the moment you invest. After that your daily return is added automatically every 24 hours.</p>`;
}

function txRow(t) {
  const plus = t.amount > 0, pend = t.status === 'pending';
  const bg = t.type === 'deposit' ? '#7FD39B' : t.type === 'withdrawal' || t.type === 'invest' ? '#FFC72C' : '#FFF3C4';
  const sym = t.type === 'deposit' ? '+' : t.type === 'withdrawal' || t.type === 'invest' ? '-' : '★';
  const when = new Date(t.created.replace(' ', 'T') + 'Z').toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return `<div class="row"><div style="display:flex;align-items:center;gap:14px"><div class="dot" style="background:${bg}">${sym}</div><div><div style="font-weight:700">${esc(t.title)}</div><div class="sub">${when}${pend ? ' · Pending' : ''}</div></div></div>
  <div style="font-weight:800;color:${plus ? 'var(--g)' : 'var(--red)'}">${plus ? '+' : '-'}${money(Math.abs(t.amount))}</div></div>`;
}

function acctManager() {
  const accts = S.me.accounts, max = S.cfg.maxAccounts;
  const rows = accts.map((a) => `<div class="row"><div><b>${esc(a.bank)}</b> · ${esc(a.accountNumber)}<div class="sub">${esc(a.accountName)}</div></div><button class="btn sm" style="background:#FDECEC;color:#B42318" data-a="rmAcct" data-id="${a.id}">Remove</button></div>`).join('');
  const add = accts.length < max ? `<h3 style="margin:16px 0 8px">Add a bank account</h3>${field('a-bank', 'Bank name', { ph: 'e.g. GTBank' })}${field('a-no', 'Account number', { mode: 'numeric', max: 10, ph: '10 digits' })}${field('a-name', 'Account name', { ph: 'Name on the account' })}<button class="btn block" data-a="addAcct">Save account</button>` : `<p class="sub" style="margin-top:12px">You have saved the most accounts allowed (${max}). Remove one to add another.</p>`;
  return `<h2 style="font-size:20px;margin:0 0 4px">Saved withdrawal accounts</h2><p class="sub" style="margin:0 0 8px">Save up to ${max} accounts. You pick one when you withdraw.</p>${rows || '<p class="sub">None saved yet.</p>'}${add}`;
}
const TICK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:8px"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function depositPanel() {
  const c = S.cfg, b = c.bank, code = S.me.user.payCode;
  const pay = c.paystack ? `<button class="btn block" data-a="payOnline" ${S.busy ? 'disabled' : ''}>Pay now (card / bank / USSD)</button><p class="sub center" style="margin:12px 0">or pay by bank transfer</p>` : '';
  return `<div class="card" style="margin-top:18px"><h2 style="font-size:22px;margin:0 0 12px">Deposit</h2>
  <ol class="steps"><li>Transfer the amount to the account below.</li><li>In the transfer <b>description / narration / remark</b>, write your payment code <b>${esc(code)}</b>.</li><li>Come back here and tap <b>I have made the transfer</b>.</li></ol>
  <div class="paybox"><div class="sub">Bank</div><b>${esc(b.bank)}</b><div class="sub" style="margin-top:8px">Account number</div><b class="big">${esc(b.number)}</b>${b.name ? `<div class="sub" style="margin-top:8px">Account name</div><b>${esc(b.name)}</b>` : ''}
  <div class="sub" style="margin-top:8px">Your payment code (write it in the description)</div><b class="big" style="color:var(--g)">${esc(code)}</b></div>
  ${field('d-amt', 'Amount you sent (₦)', { mode: 'numeric', ph: 'e.g. 5000' })}
  ${field('d-sender', 'Name on the account you sent from', { ph: 'So we can match your payment' })}
  <button class="btn block" data-a="deposit" ${S.busy ? 'disabled' : ''}>${TICK}I have made the transfer</button>
  ${pay ? `<p class="sub center" style="margin:12px 0">or</p>${pay}` : ''}
  <p class="sub" style="margin:10px 0 0">Your wallet updates after we confirm the transfer. Unconfirmed deposits do not show in your wallet. Minimum ${money(c.minDeposit)}.</p></div>`;
}

function withdrawPanel() {
  const m = S.me, w = m.withdraw, accts = m.accounts, max = S.cfg.maxAccounts;
  const sel = S.acct || (accts[0] ? String(accts[0].id) : 'new');
  const list = accts.map((a) => `<div class="acct${sel === String(a.id) ? ' on' : ''}" data-a="pick" data-id="${a.id}"><b>${esc(a.bank)}</b> · ${esc(a.accountNumber)}<div class="sub">${esc(a.accountName)}</div></div>`).join('');
  const addNew = accts.length < max ? `<div class="acct${sel === 'new' ? ' on' : ''}" data-a="pick" data-id="new"><b>+ ${accts.length ? 'Use a different bank' : 'Add your bank details'}</b><div class="sub">Saved automatically for next time (up to ${max})</div></div>` : `<p class="sub">You have ${max} saved accounts. Remove one in Profile &gt; Account Information to add another.</p>`;
  const form = sel === 'new' ? `${field('w-bank', 'Bank name', { ph: 'e.g. GTBank' })}${field('w-no', 'Account number', { mode: 'numeric', max: 10, ph: '10 digits' })}${field('w-name', 'Account name', { ph: 'Name on the account' })}` : '';
  const status = w.open ? '<p class="note good">Withdrawals are open today.</p>' : `<p class="note">Withdrawals are closed. They open on the ${w.day}th of every month. Next: ${esc(w.nextPretty)}.</p>`;
  return `<div class="card" style="margin-top:18px"><h2 style="font-size:22px;margin:0 0 12px">Withdraw</h2>${status}
  <p class="sub" style="margin:0 0 12px">Minimum withdrawal: ${money(w.min)}.</p>
  ${field('w-amt', 'Amount (₦)', { mode: 'numeric', ph: 'Minimum ' + w.min })}
  <div style="margin-bottom:12px">${list}${addNew}</div>${form}
  ${m.user.hasPin ? field('w-pin', 'Withdrawal PIN', { type: 'password', mode: 'numeric', max: 4, ph: '4 digits' }) : `<p class="note">Set your 4-digit withdrawal PIN first. <button class="link" data-a="sub" data-s="security">Set PIN</button></p>`}
  <button class="btn block" data-a="withdraw" ${S.busy || !w.open ? 'disabled' : ''}>Request withdrawal</button>
  <p class="sub" style="margin:10px 0 0">The amount is held right away and paid to your bank once approved.</p></div>`;
}

function walletView() {
  const m = S.me;
  return `<h1 class="center" style="font-size:34px;margin-bottom:20px">Wallet</h1>${noteHtml()}
  <div style="border:3px solid var(--g);border-radius:24px;padding:24px;text-align:center;background:#fff"><div style="font-weight:600;font-size:18px">Wallet Balance</div>
  <div style="font-size:clamp(40px,10vw,54px);font-weight:800;margin:4px 0 16px;letter-spacing:-1.5px">${money(m.balance)}</div>
  <div style="display:flex;gap:12px"><button class="btn" style="flex:1" data-a="panel" data-p="deposit">+ Deposit</button><button class="btn" style="flex:1;background:#FFF3C4;color:var(--ink);border:2px solid var(--y)" data-a="panel" data-p="withdraw">- Withdraw</button></div></div>
  ${S.panel === 'deposit' ? depositPanel() : S.panel === 'withdraw' ? withdrawPanel() : ''}
  <div class="card" style="margin-top:18px">${acctManager()}</div>
  <h2 style="font-size:24px;margin:28px 0 6px">Transaction History</h2>
  <div class="card" style="padding:6px 22px">${m.history.length ? m.history.map(txRow).join('') : '<p class="sub">No transactions yet.</p>'}</div>`;
}

// ---------- profile ----------
const mrow = (t, s) => `<button class="row mrow" data-a="sub" data-s="${s}">${t}<span aria-hidden="true">›</span></button>`;
function profileView() {
  const m = S.me;
  return `<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap"><div class="avatar" style="width:92px;height:92px;font-size:40px">${esc(m.user.name[0].toUpperCase())}</div>
  <div><div style="font-size:28px;font-weight:800">${esc(m.user.name)}</div><div class="sub">${esc(m.user.email)} · ${esc(m.user.phone)}</div></div></div>
  <div class="stats"><div>Total Investment<b>${money(m.totalInvested)}</b></div><div>Total Earnings<b>${money(m.totalEarnings)}</b></div></div>
  <div class="card" style="padding:4px 22px">${mrow('Personal Details', 'details')}${mrow('Account Information', 'account')}${mrow('Security &amp; PIN', 'security')}${mrow('Notifications', 'notif')}${mrow('Help Center', 'help')}<a class="row mrow" href="/terms" target="_blank" rel="noopener">Terms &amp; Privacy<span aria-hidden="true">›</span></a></div>
  <button class="btn block" data-a="logout" style="margin-top:22px;background:#FDECEC;color:#B42318;border:2px solid #F4A5A5">Log Out</button>`;
}
function subView() {
  const m = S.me, u = m.user;
  if (S.sub === 'details') return back('Personal Details') + `<div class="card">${field('p-name', 'Full Name', { value: u.name })}${field('p-phone', 'Phone Number', { type: 'tel', value: u.phone })}${field('p-email', 'Email Address', { type: 'email', value: u.email })}<button class="btn block" data-a="saveProfile">Save changes</button></div>`;
  if (S.sub === 'account') {
    return back('Account Information') + `<div class="card" style="margin-bottom:16px"><div class="row"><span>Account ID</span><b>${esc(u.payCode)}</b></div><div class="row"><span>Member since</span><b>${new Date(u.since.replace(' ', 'T') + 'Z').toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })}</b></div><div class="row"><span>Referral code</span><b style="letter-spacing:3px">${esc(m.referral.code)}</b></div></div>
    <div class="card">${acctManager()}</div>`;
  }
  if (S.sub === 'security') return back('Security &amp; PIN') + `<div class="card" style="margin-bottom:16px"><h2 style="font-size:20px;margin:0 0 10px">Change password</h2>${field('s-cur', 'Current password', { type: 'password' })}${field('s-new', 'New password (8+ characters)', { type: 'password' })}<button class="btn block" data-a="savePw">Change password</button></div>
    <div class="card"><h2 style="font-size:20px;margin:0 0 6px">Withdrawal PIN</h2><p style="margin:0 0 10px;color:#444">${u.hasPin ? 'Your PIN is set. You can change it below.' : 'You have not set a PIN yet.'} It is asked every time you withdraw.</p>${field('s-pinpw', 'Your password', { type: 'password' })}${field('s-pin', 'New 4-digit PIN', { type: 'password', mode: 'numeric', max: 4 })}<button class="btn block" data-a="savePin">Save PIN</button></div>`;
  if (S.sub === 'notif') {
    const items = m.history.filter((t) => t.status === 'done').slice(0, 12).map((t) => `<div class="row"><div><b>${t.type === 'deposit' ? 'Deposit confirmed' : esc(t.title)}</b><div class="sub">${t.amount > 0 ? '+' : '-'}${money(Math.abs(t.amount))}</div></div></div>`).join('');
    return back('Notifications') + `<div class="card" style="padding:6px 22px">${items || '<p class="sub">Nothing yet.</p>'}</div>`;
  }
  if (S.sub === 'help') {
    const q = (a, b) => `<details><summary>${a}</summary><p>${b}</p></details>`, w = S.cfg.support;
    const links = (w.whatsapp ? `<a class="btn" style="background:#25D366;color:#073B1C;flex:1 1 160px" href="https://wa.me/${esc(w.whatsapp)}" target="_blank" rel="noopener">Chat on WhatsApp</a>` : '') + (w.email ? `<a class="btn" style="background:#fff;color:#111;border:2px solid #D5D5D0;flex:1 1 160px" href="mailto:${esc(w.email)}">Send an email</a>` : '');
    return back('Help Center') + `<div class="card" style="margin-bottom:16px">${q('How do I deposit?', 'Go to Wallet, tap Deposit, transfer to the account shown and write your payment code (like NR-00123) in the transfer description. Then tap "I have made the transfer". Your wallet updates after we confirm it.')}${q('How do I withdraw?', `The minimum is ${money(S.cfg.minWithdraw)}. Withdrawals are open on the ${S.cfg.withdrawDay}th of every month. Add your bank details once and they are saved (up to ${S.cfg.maxAccounts} accounts).`)}${q('When do I earn?', 'The moment you invest, a cash back bonus is added to your wallet (Bicycle ₦200, Bike ₦300, Keke ₦400, Car ₦500, Truck ₦1,000). After that your daily return (Bicycle ₦700, Bike ₦1,200, Keke ₦1,700, Car ₦2,200, Truck ₦3,500) is added automatically every 24 hours.')}${q('How does check-in work?', `Claim ${money(S.cfg.reward)} once every 24 hours. Come back each day to grow your streak.`)}${q('How does referral work?', `Share your code or link. You earn ${money(S.cfg.referralBonus)} for a friend who joins with it and makes a first confirmed deposit.`)}</div>
    ${links ? `<div style="display:flex;gap:12px;flex-wrap:wrap">${links}</div>` : '<p class="sub">Support contact details have not been set up yet.</p>'}`;
  }
  return '';
}
function tabsView() {
  return `<nav class="tabs" aria-label="Main"><div>${[['home', 'Home'], ['invest', 'Invest'], ['wallet', 'Wallet'], ['profile', 'Profile']].map(([k, l]) => `<button class="tab${S.tab === k ? ' on' : ''}" data-a="tab" data-t="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${T_ICON[k]}</svg>${l}</button>`).join('')}</div></nav>`;
}

function render() {
  const keep = {};
  document.querySelectorAll('input[id]').forEach((i) => { keep[i.id] = i.value; });
  const views = { home: homeView, invest: investView, wallet: walletView, profile: () => (S.sub ? subView() : profileView()) };
  $('#root').innerHTML = S.me ? `<main>${views[S.tab]()}</main>${tabsView()}` : authView();
  for (const id in keep) { const e = document.getElementById(id); if (e && keep[id]) e.value = keep[id]; }
}

// ---------- actions ----------
async function act(fn, okText) {
  if (S.busy) return;
  S.busy = true; S.msg = null; render();
  try { const d = await fn(); if (d && d.user) S.me = d; if (okText) note('good', okText); }
  catch (e) { if (e.status === 401 && S.me) { S.me = null; S.mode = 'login'; } note('err', e.message); }
  S.busy = false; render();
}
const wipe = () => document.querySelectorAll('input[id]').forEach((i) => { i.value = ''; });
const A = {
  pw() { S.pw = !S.pw; render(); },
  mode() { S.mode = S.mode === 'signup' ? 'login' : 'signup'; S.msg = null; render(); },
  setmode(el) { S.mode = el.dataset.m; S.msg = null; render(); },
  signup() { return act(() => api('signup', { phone: val('f-phone'), email: val('f-email'), name: val('f-name'), password: val('f-pw'), ref: val('f-ref'), invite: val('f-inv') })); },
  login() { return act(() => api('login', { id: val('f-id'), password: val('f-pw') })); },
  logout() { return act(async () => { await api('logout', {}); S.me = null; S.mode = 'login'; S.tab = 'home'; S.sub = ''; wipe(); }); },
  tab(el) { wipe(); S.tab = el.dataset.t; S.sub = ''; S.msg = null; S.panel = null; render(); window.scrollTo(0, 0); },
  sub(el) { wipe(); S.tab = 'profile'; S.sub = el.dataset.s; S.msg = null; S.panel = null; render(); window.scrollTo(0, 0); },
  back() { wipe(); S.sub = ''; S.msg = null; render(); },
  panel(el) { wipe(); S.tab = 'wallet'; S.sub = ''; S.panel = el.dataset.p; S.msg = null; render(); },
  pick(el) { S.acct = el.dataset.id; render(); },
  checkin() { return act(() => api('checkin', {}), 'Check-in claimed. Your next one opens in 24 hours.'); },
  invest(el) { const v = S.cfg.vehicles.find((x) => x.id === el.dataset.v); return act(() => api('invest', { vehicle: el.dataset.v }), `Investment made. ${money(v.bonus)} cash back was added to your wallet now. Your daily return of ${money(v.earn)} comes automatically every 24 hours.`); },
  copy(el) { navigator.clipboard.writeText(el.dataset.link).then(() => { note('good', 'Referral link copied. Send it to your friends.'); render(); }, () => { note('err', 'Could not copy. Select the link and copy it.'); render(); }); },
  deposit() { return act(async () => { const d = await api('deposit', { amount: val('d-amt'), sender: val('d-sender') }); S.panel = null; return d; }, 'Thank you. We will confirm your transfer and then it will show in your wallet.'); },
  payOnline() { return act(async () => { const d = await api('deposit/paystack', { amount: val('d-amt') }); window.location.href = d.url; return null; }); },
  withdraw() {
    const sel = S.acct || (S.me.accounts[0] ? String(S.me.accounts[0].id) : 'new');
    const body = { amount: val('w-amt'), pin: val('w-pin') };
    if (sel === 'new') Object.assign(body, { bank: val('w-bank'), accountNumber: val('w-no'), accountName: val('w-name') }); else body.accountId = sel;
    return act(async () => { const d = await api('withdraw', body); S.panel = null; S.acct = null; return d; }, 'Withdrawal requested. It is held now and paid to your bank once approved.');
  },
  saveProfile() { return act(() => api('profile', { name: val('p-name'), phone: val('p-phone'), email: val('p-email') }), 'Details saved.'); },
  addAcct() { return act(async () => { const d = await api('bank/add', { bank: val('a-bank'), accountNumber: val('a-no'), accountName: val('a-name') }); clear('a-bank', 'a-no', 'a-name'); return d; }, 'Bank account saved.'); },
  rmAcct(el) { if (confirm('Remove this bank account?')) return act(() => api('bank/remove', { id: el.dataset.id }), 'Bank account removed.'); },
  savePw() { return act(async () => { const d = await api('password', { current: val('s-cur'), next: val('s-new') }); clear('s-cur', 's-new'); return d; }, 'Password changed.'); },
  savePin() { return act(async () => { const d = await api('pin', { password: val('s-pinpw'), pin: val('s-pin') }); clear('s-pinpw', 's-pin'); return d; }, 'PIN saved.'); },
};
document.addEventListener('click', (e) => { const el = e.target.closest('[data-a]'); if (el && A[el.dataset.a]) A[el.dataset.a](el); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !S.me && e.target.tagName === 'INPUT') A[S.mode === 'signup' ? 'signup' : 'login'](); });

(async function init() {
  try { S.cfg = await api('config'); } catch { $('#root').innerHTML = '<p class="note err" style="margin:24px">Cannot reach the server. Please refresh.</p>'; return; }
  try { S.me = await api('me'); } catch { /* not logged in */ }
  const ref = params.get('reference');
  if (ref && S.me) { // coming back from an online payment
    history.replaceState(null, '', '/app');
    try { S.me = await api('deposit/verify', { reference: ref }); S.tab = 'wallet'; note('good', 'Thanks! If your payment went through, your wallet has been updated.'); } catch (e) { note('err', e.message); }
  }
  render();
  setInterval(() => { if (S.me && !S.busy && (S.me.nextCheckin || S.me.nextPayout)) { const t = document.activeElement; if (!t || t.tagName !== 'INPUT') render(); } }, 60000);
})();
