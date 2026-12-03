const ICONS = {
  bicycle: '<circle cx="13" cy="30" r="6"/><circle cx="35" cy="30" r="6"/><path d="M13 30l7-13h9l6 13M20 17l5 13"/>',
  bike: '<circle cx="12" cy="31" r="5"/><circle cx="36" cy="31" r="5"/><path d="M12 31h10l6-11h6l2 11M28 20l-3-4h-5"/>',
  keke: '<path d="M10 33V20l5-7h16l5 7v13z"/><circle cx="16" cy="34" r="3"/><circle cx="32" cy="34" r="3"/>',
  car: '<path d="M8 30v-5l4-8h24l4 8v5M8 30h32"/><circle cx="15" cy="32" r="3"/><circle cx="33" cy="32" r="3"/>',
  truck: '<path d="M8 32V17h18v15M26 23h8l5 6v3H26"/><circle cx="15" cy="34" r="3"/><circle cx="33" cy="34" r="3"/>',
};
const n = (x) => Number(x).toLocaleString('en-US');
fetch('/api/config').then((r) => r.json()).then((c) => {
  document.getElementById('pk').innerHTML = c.vehicles.map((v, i) => {
    const bg = i % 2 ? '#FFC72C' : '#0A7A35', fg = i % 2 ? '#111' : '#fff';
    return `<div class="card center lift"><svg width="60" height="60" viewBox="0 0 48 48" fill="none" stroke="${fg}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="${bg}" stroke="none"/>${ICONS[v.id] || ''}</svg>
<h3 style="margin:14px 0 4px;font-size:22px">${v.name}</h3><div style="font-weight:700;font-size:18px">₦${n(v.price)}</div><div class="ok" style="margin-top:4px">Earn ₦${n(v.earn)} daily</div><div style="font-size:14px;color:#555;margin-top:4px">+ ₦${n(v.bonus)} cash back now</div></div>`;
  }).join('');
});
document.getElementById('ben').innerHTML = ['Secure & Reliable', 'Daily Earnings', 'Easy Withdrawals', '24/7 Support'].map((t) =>
  `<div style="display:flex;align-items:center;gap:12px"><svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#0A7A35"/><path d="M9 16.5l5 5 9-10" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>${t.replace('&', '&amp;')}</div>`).join('');
