const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '₦' + Number(n).toLocaleString('en-US');
async function load() {
  const r = await fetch('/api/admin/overview'); const d = await r.json();
  if (!r.ok) { document.getElementById('msg').innerHTML = `<p class="note err">${esc(d.error)}</p>`; return; }
  const st = d.stats, dep = d.pending.filter((t) => t.type === 'deposit'), wd = d.pending.filter((t) => t.type === 'withdrawal');
  const card = (l, v, sub) => `<div class="card"><div class="sub">${l}</div><div style="font-size:26px;font-weight:800">${v}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  document.getElementById('stats').innerHTML = card('Users', st.users) + card('Total invested', money(st.invested), st.investments + ' investments') + card('Daily returns paid per day', money(st.perDay), 'Make sure this is covered by real income') + card('Wallet balances owed', money(st.owed), 'What users could withdraw');
  document.getElementById('todo').innerHTML = [
    [dep.length === 0, `Deposits to confirm: ${dep.length}`], [true, st.withdrawOpen ? `TODAY IS WITHDRAWAL DAY. Withdrawals waiting: ${wd.length}. Pay each from your bank, then tap "Mark paid".` : `Withdrawals open on ${st.nextWithdraw} (waiting now: ${wd.length}).`],
    [st.earningsMode === 'auto', st.earningsMode === 'auto' ? 'Cash back and daily returns are paying automatically. You do nothing.' : 'Cash back is OFF (EARNINGS_MODE=off).'],
  ].map(([ok, t]) => `<div class="row"><span>${ok ? '✔' : '●'} ${esc(t)}</span></div>`).join('');
  document.getElementById('pending').innerHTML = d.pending.length ? `<table><tr><th>When</th><th>Who</th><th>Payment code</th><th>Type</th><th>Amount</th><th>Details</th><th></th></tr>${d.pending.map((t) => {
    const m = t.meta, det = t.type === 'deposit' ? 'Sent from: ' + esc(m.sender || m.reference) : `${esc(m.bank)}<br>${esc(m.accountNumber)}<br>${esc(m.accountName)}`;
    return `<tr><td>${esc(t.created)}</td><td>${esc(t.name)}<br>${esc(t.phone)}</td><td><b>${esc(t.code)}</b></td><td>${esc(t.type)}</td><td><b>${money(Math.abs(t.amount))}</b></td><td>${det}</td>
    <td style="white-space:nowrap"><button class="btn sm" data-id="${t.id}" data-do="approve">${t.type === 'deposit' ? 'Approve' : 'Mark paid'}</button> <button class="btn sm" style="background:#FDECEC;color:#B42318" data-id="${t.id}" data-do="reject">Reject</button></td></tr>`;
  }).join('')}</table>` : '<p class="sub">Nothing waiting. 🎉</p>'.replace(' 🎉', '');
  document.getElementById('users').innerHTML = `<table><tr><th>Code</th><th>Name</th><th>Phone</th><th>Email</th><th>Balance</th></tr>${d.users.map((u) => `<tr><td><b>${esc(u.code)}</b></td><td>${esc(u.name)}</td><td>${esc(u.phone)}</td><td>${esc(u.email)}</td><td>${money(u.balance)}</td></tr>`).join('')}</table>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'); if (!b) return;
  if (!confirm(b.dataset.do === 'approve' ? 'Confirm the money is really in your bank (deposit) or that you have paid it (withdrawal)?' : 'Reject this request?')) return;
  const r = await fetch(`/api/admin/tx/${b.dataset.id}/${b.dataset.do}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) alert((await r.json()).error);
  load();
});
load();
