/* =====================================================================
   Injanda Trading — back office data layer (admin-core.js)
   Used only by admin.html. Reads and writes the same Supabase tables as
   the shop, and shares the login session (localStorage key "inj-me").
   Provides: $, esc, baht, uid, catName, toast, DB, SNAP, cfg, find, tracked,
   stockMove, persist, isAdmin, me, sha, findUser, imgTag, isKey,
   loadAll, adminLogin, signOut.
   ===================================================================== */

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baht = n => '฿' + Math.round(+n || 0).toLocaleString('en-US');
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const catName = id => (CATEGORIES.find(c => c.id === id) || {}).name || '';
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 2600);
}

/* ---------- In-memory mirror of Supabase ---------- */
let DB = { products: [], orders: [], users: [], settings: { ...DEFAULT_SETTINGS }, banners: [], vouchers: [], meta: {} };
const SNAP = { products: {}, orders: {}, users: {}, settings: {} };   // last JSON known to be in Supabase
const cfg = () => DB.settings;
const find = id => DB.products.find(p => String(p.id) === String(id));
const tracked = p => p.kind === 'part' && p.stock !== null && p.stock !== undefined && p.stock !== '';
/* Change a product's stock and keep a short history (last 30 movements) */
function stockMove(p, d, note, by) {
  p.stock = Math.max(0, (+p.stock || 0) + d);
  (p.log = p.log || []).unshift({ t: Date.now(), d, n: note || '', by: by || '', to: p.stock });
  p.log.length = Math.min(p.log.length, 30);
}

/* ---------- Images ---------- */
const isKey = s => /^[a-z0-9]+$/i.test(s || '');
const imgSrc = s => (isKey(s) ? `img/${s}.jpg` : (s || ''));
const imgTag = (s, alt = '', lazy = true) => `<img src="${esc(imgSrc(s))}" alt="${esc(alt)}" ${lazy ? 'loading="lazy"' : ''}>`;
document.addEventListener('error', e => {
  const el = e.target; if (el.tagName !== 'IMG' || el.dataset.fb) return; el.dataset.fb = '1';
  el.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="100%" height="100%" fill="#eef1f5"/><text x="50%" y="50%" fill="#98a3ae" font-family="sans-serif" font-size="20" text-anchor="middle">No image</text></svg>');
}, true);

/* ---------- Auth (same hashing as the shop) ---------- */
async function sha(s) {
  try {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('injanda::' + s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 5381; for (const c of 'injanda::' + s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'x' + h;
  }
}
let meId = ls.get('inj-me', '');
const me = () => DB.users.find(u => u.id === meId) || null;
const isAdmin = () => me()?.role === 'admin';
async function findUser(login) {
  const l = login.trim();
  for (const k of ['user', 'email']) {
    const { data, error } = await supabase.from('users').select('id,data').eq('data->>' + k, k === 'email' ? l.toLowerCase() : l);
    if (error) throw error; if (data?.length) return data[0].data;
  }
  return null;
}
/* Log in as an administrator. Customers are refused here and sent to the shop. */
async function adminLogin(login, pass) {
  const u = await findUser(login);
  if (!u || u.pass !== await sha(pass)) throw new Error('Incorrect username or password.');
  if (u.role !== 'admin') throw new Error('This account has no back-office access. Log in to the shop instead.');
  meId = u.id; ls.set('inj-me', meId);
  return u;
}
/* Sign out (also signs out of the shop, which shares the session) and show the login screen */
function signOut() { meId = ''; ls.set('inj-me', ''); location.reload(); }

/* ---------- Saving ---------- */
const rowsOf = () => ({
  products: DB.products.map(x => [String(x.id), x]),
  orders: DB.orders.map(x => [x.ref, x]),
  users: DB.users.map(x => [x.id, x]),
  settings: [['store', DB.settings], ['banners', { list: DB.banners }], ['vouchers', { list: DB.vouchers }], ['meta', DB.meta]],
});
let pushQ = Promise.resolve();
function persist() { pushQ = pushQ.then(doPush).catch(e => { console.error(e); toast('Could not save: ' + (e.message || e)); }); return true; }
async function doPush() {
  const cur = rowsOf();
  for (const t in cur) {
    const map = new Map(cur[t]), up = [], del = [];
    for (const [id, d] of map) { const j = JSON.stringify(d); if (SNAP[t][id] !== j) up.push({ id, data: d, updated_at: new Date().toISOString(), j }); }
    for (const id in SNAP[t]) if (!map.has(id)) del.push(id);
    if (up.length) { const { error } = await supabase.from(t).upsert(up.map(({ j, ...r }) => r)); if (error) throw error; up.forEach(r => SNAP[t][r.id] = r.j); }
    if (del.length) { const { error } = await supabase.from(t).delete().in('id', del); if (error) throw error; del.forEach(id => delete SNAP[t][id]); }
  }
}
function put(t, id, d) {
  if (t === 'settings') {
    if (id === 'store') DB.settings = { ...DEFAULT_SETTINGS, ...d };
    else if (id === 'banners') DB.banners = d.list || [];
    else if (id === 'vouchers') DB.vouchers = d.list || [];
    else if (id === 'meta') DB.meta = d;
    const r = rowsOf().settings.find(x => x[0] === id); if (r) SNAP.settings[id] = JSON.stringify(r[1]);
    return;
  }
  const key = t === 'orders' ? 'ref' : 'id', arr = DB[t], i = arr.findIndex(x => String(x[key]) === id);
  if (i < 0) arr.unshift(d); else arr[i] = d;
}
function drop(t, id) { if (t !== 'settings') { const key = t === 'orders' ? 'ref' : 'id'; DB[t] = DB[t].filter(x => String(x[key]) !== id); } }
const validOrder = o => o && Array.isArray(o.items) && o.customer;
function ingest(t, rows) {
  rows.forEach(r => {
    if (t === 'products' && r.data.v !== 2) return;
    if (t === 'orders' && !validOrder(r.data)) return;
    SNAP[t][r.id] = JSON.stringify(r.data); put(t, r.id, r.data);
  });
}
/* Live updates from other devices (Supabase realtime) */
function remote(t, p) {
  const id = p.new?.id || p.old?.id; if (!id) return;
  if (p.eventType === 'DELETE') { delete SNAP[t][id]; drop(t, id); }
  else {
    const d = p.new.data;
    if (t === 'products' && d.v !== 2) return;
    if (t === 'orders' && !validOrder(d)) return;
    const j = JSON.stringify(d); if (SNAP[t][id] === j) return;
    SNAP[t][id] = j; put(t, id, d);
  }
  clearTimeout(remote.t); remote.t = setTimeout(() => { if (typeof onDataChange === 'function') onDataChange(); }, 150);
}
const channels = {};
function listen(t) {
  if (!channels[t]) channels[t] = supabase.channel('admin-rt-' + t).on('postgres_changes', { event: '*', schema: 'public', table: t }, p => remote(t, p)).subscribe();
}

/* ---------- Load everything the back office needs ---------- */
async function loadAll() {
  const [p, s, u, o] = await Promise.all([
    supabase.from('products').select('id,data'), supabase.from('settings').select('id,data'),
    supabase.from('users').select('id,data'), supabase.from('orders').select('id,data'),
  ]);
  const err = p.error || s.error || u.error || o.error; if (err) throw err;
  DB.users = []; DB.orders = []; SNAP.users = {}; SNAP.orders = {};
  ingest('products', p.data); ingest('settings', s.data);
  ingest('users', u.data.filter(r => r.data.role)); ingest('orders', o.data);
  ['products', 'settings', 'users', 'orders'].forEach(listen);
}
