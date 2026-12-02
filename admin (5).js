/* =====================================================================
   Injanda Trading — back office (admin.html)
   Standalone page. Data layer: admin-core.js. Styles: admin.css.
   Sections: Dashboard · Products · Inventory · Orders · Customers
             Banners · Vouchers · Settings
   ===================================================================== */

const STATUS = { new: 'New', confirmed: 'Confirmed', shipped: 'Shipped', done: 'Completed', cancelled: 'Cancelled' };
const AD = { sec: 'dash', q: '', cat: 'all', f: '', oq: '', ost: '', iq: '', iF: '' };
const SECS = [
  ['dash', 'Dashboard'], ['products', 'Products'], ['inventory', 'Inventory'], ['orders', 'Orders'],
  ['customers', 'Customers'], ['banners', 'Banners'], ['vouchers', 'Vouchers'], ['settings', 'Settings'],
];
const ICONS = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  products: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  inventory: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  orders: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  customers: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  banners: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 15 5-4 4 3 3-2 6 4"/>',
  vouchers: '<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  exit: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  download: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/>',
};
const adIc = (k, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;
const fmtDate = d => { try { return new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const opts = (list, val) => list.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(n)}</option>`).join('');
const catOpts = (val, all) => opts((all ? [['all', 'All categories']] : []).concat(CATEGORIES.slice(1).map(c => [c.id, c.name])), val);
const me_ = () => (me() ? me().user || me().name : 'admin');
const initials = n => String(n || 'A').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
const empty = (t, s = '') => `<div class="empty"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>`;
const kpi = (label, val, sub, tone = '') => `<div class="kpi ${tone}"><span>${label}</span><b>${val}</b><small>${sub}</small></div>`;
const lowLevel = () => +cfg().lowStock || 10;
const stockState = p => (!tracked(p) ? 'untracked' : p.stock <= 0 ? 'out' : p.stock <= lowLevel() ? 'low' : 'ok');
const STATE_LABEL = { ok: 'In stock', low: 'Low', out: 'Out', untracked: 'Not tracked' };
const statePill = p => (p.kind === 'service' ? '<span class="sp sp-service">Service</span>' : `<span class="sp sp-${stockState(p)}">${STATE_LABEL[stockState(p)]}</span>`);

/* CSV download (UTF-8 with BOM so Excel shows Thai text correctly) */
function exportCSV(name, rows) {
  const csv = rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Show the back office or the login gate ---------- */
function showApp() {
  $('#boot').hidden = true; $('#gate').hidden = true; $('#admin').hidden = false;
  adShow(AD.sec);
}
function showGate(msg = '') {
  $('#boot').hidden = true; $('#admin').hidden = true; $('#gate').hidden = false;
  $('#gErr').textContent = msg;
}

/* ---------- Shell ---------- */
function adShow(sec) {
  if (!isAdmin()) return;
  const keep = AD.sec === sec ? ($('#adBody')?.scrollTop || 0) : 0;   // keep scroll position on live refresh
  AD.sec = sec;
  const title = Object.fromEntries(SECS)[sec] || 'Dashboard', u = me() || {}, c = cfg();
  const badge = {
    orders: DB.orders.filter(o => o.status === 'new').length,
    inventory: DB.products.filter(p => ['low', 'out'].includes(stockState(p))).length,
  };
  $('#admin').innerHTML = `
    <aside class="ad-side">
      <div class="ad-brand"><span class="ad-mark">${esc(String(c.storeName || 'I').charAt(0).toUpperCase())}</span>
        <div><b>${esc(c.storeName || 'Injanda')}</b><small>Back office</small></div></div>
      <nav class="ad-nav" aria-label="Back office">
        ${SECS.map(([k, n]) => `<button class="${k === sec ? 'on' : ''}" data-ad="go" data-id="${k}" ${k === sec ? 'aria-current="page"' : ''}>${adIc(k)}<span>${n}</span>${badge[k] ? `<em>${badge[k]}</em>` : ''}</button>`).join('')}
      </nav>
      <div class="ad-me"><span class="ad-av">${esc(initials(u.name))}</span>
        <div><b>${esc(u.name || 'Administrator')}</b><small>Signed in as ${esc(u.user || '')}</small></div></div>
    </aside>
    <main class="ad-main">
      <header class="ad-top">
        <div><p class="ad-crumb">Back office</p><h1>${title}</h1></div>
        <div class="ad-top-r">
          <span class="ad-date">${new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
          <a class="btn ghost sm" href="index.html">${adIc('exit')}<span>View shop</span></a>
          <button class="btn ghost sm" data-ad="logout">${adIc('logout')}<span>Log out</span></button>
        </div>
      </header>
      <div class="ad-body" id="adBody">${VIEWS[sec]()}</div>
    </main>`;
  if (keep) $('#adBody').scrollTop = keep;
  (AFTER[sec] || (() => {}))();
}

/* ---------- Dialog helpers ---------- */
const dlg = html => { $('#adlgBox').innerHTML = html; $('#adlg').classList.add('on'); };
const closeDlg = () => $('#adlg').classList.remove('on');
const shell = (title, body, foot) => `<form id="dlgForm" class="dlg"><header class="dlg-h"><h3>${title}</h3><button type="button" class="x" data-ad="close" aria-label="Close">✕</button></header><div class="dlg-b">${body}</div><footer class="dlg-f">${foot}</footer></form>`;
const cancelBtn = '<button type="button" class="btn ghost" data-ad="close">Cancel</button>';

/* ===================================================================
   DASHBOARD
   =================================================================== */
function vDash() {
  const low = lowLevel(), ps = DB.products, os = DB.orders;
  const lows = ps.filter(p => ['low', 'out'].includes(stockState(p))).sort((a, b) => a.stock - b.stock);
  const live = os.filter(o => o.status !== 'cancelled');
  const rev = live.reduce((a, o) => a + (+o.total || 0), 0), nw = os.filter(o => o.status === 'new').length;
  const quotes = os.filter(o => o.type === 'quote' && o.status === 'new').length;
  const recent = [...os].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6);
  const cats = CATEGORIES.slice(1).map(c => [c.name, ps.filter(p => p.cat === c.id).length]), mx = Math.max(1, ...cats.map(c => c[1]));
  const byStatus = Object.entries(STATUS).map(([k, n]) => [n, os.filter(o => o.status === k).length]), mxs = Math.max(1, ...byStatus.map(s => s[1]));
  return `
  <section class="kpis">
    ${kpi('Order value', baht(rev), 'Excluding cancelled')}
    ${kpi('New orders', nw, quotes ? `${quotes} quote request${quotes > 1 ? 's' : ''}` : `${os.length} in total`, nw ? 'accent' : '')}
    ${kpi('Low or out of stock', lows.length, `Level ≤ ${low} units`, lows.some(p => stockState(p) === 'out') ? 'warn' : '')}
    ${kpi('Products', ps.length, `${ps.filter(p => p.hidden).length} hidden from the shop`)}
    ${kpi('Customers', DB.users.filter(u => u.role !== 'admin').length, 'Registered accounts')}
  </section>
  <section class="grid2">
    <div class="panel"><header class="ph"><h2>Recent orders</h2><button class="btn ghost sm" data-ad="go" data-id="orders">View all</button></header>
      ${recent.length ? `<ul class="rows">${recent.map(o => `<li><button class="rlink" data-ad="oview" data-id="${esc(o.ref)}"><b>${esc(o.ref)}</b><small>${esc(o.customer?.name || '')} · ${fmtDate(o.date)}</small></button><span class="pill ${o.status}">${STATUS[o.status] || o.status}</span><b class="amt">${o.total ? baht(o.total) : 'Quote'}</b></li>`).join('')}</ul>` : empty('No orders yet', 'Orders from the shop appear here.')}
    </div>
    <div class="panel"><header class="ph"><h2>Stock alerts</h2><button class="btn ghost sm" data-ad="go" data-id="inventory">Open inventory</button></header>
      ${lows.length ? `<ul class="rows">${lows.slice(0, 8).map(p => `<li><div class="rtxt"><b>${esc(p.name)}</b><small>${esc(p.sku)}</small></div><span class="sp sp-${stockState(p)}">${STATE_LABEL[stockState(p)]}</span><b class="amt ${p.stock <= 0 ? 'neg' : ''}">${p.stock}</b><button class="btn sm" data-ad="pstock" data-id="${esc(p.id)}">Add stock</button></li>`).join('')}</ul>` : empty('Stock is healthy', `Every tracked item is above ${low} units.`)}
    </div>
  </section>
  <section class="grid2">
    <div class="panel"><header class="ph"><h2>Orders by status</h2></header>
      ${byStatus.map(([n, c]) => `<div class="hbar"><span>${n}</span><div><i style="width:${c / mxs * 100}%"></i></div><b>${c}</b></div>`).join('')}</div>
    <div class="panel"><header class="ph"><h2>Products by category</h2></header>
      ${cats.map(([n, c]) => `<div class="hbar"><span>${esc(n)}</span><div><i style="width:${c / mx * 100}%"></i></div><b>${c}</b></div>`).join('')}</div>
  </section>`;
}

/* ===================================================================
   PRODUCTS
   =================================================================== */
function prodRows() {
  const q = AD.q.trim().toLowerCase();
  const l = DB.products.filter(p => (AD.cat === 'all' || p.cat === AD.cat) && (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q))
    && (!AD.f || (AD.f === 'low' && stockState(p) === 'low') || (AD.f === 'out' && stockState(p) === 'out')
      || (AD.f === 'hidden' && p.hidden) || (AD.f === 'untracked' && p.kind === 'part' && !tracked(p))));
  if (!l.length) return `<tr><td colspan="7">${empty('No products found', 'Change the filters, or click “Add product”.')}</td></tr>`;
  return l.map(p => `<tr>
      <td class="th">${imgTag(p.img, p.name)}</td>
      <td><b>${esc(p.name)}</b><small>${esc(p.sku)} · ${p.kind === 'service' ? 'Service' : 'Product'}</small></td>
      <td>${esc(catName(p.cat))}</td>
      <td class="num">${+p.price > 0 ? baht(p.price) + (p.old > p.price ? `<small><s>${baht(p.old)}</s></small>` : '') : '<span class="muted">Quote</span>'}</td>
      <td>${p.kind === 'service' ? '<span class="muted">—</span>' : tracked(p) ? `<b>${p.stock}</b> ${statePill(p)}` : '<span class="muted">Not tracked</span>'}</td>
      <td><label class="sw"><input type="checkbox" data-vis="${esc(p.id)}" ${p.hidden ? '' : 'checked'} aria-label="Show in shop"><i></i></label></td>
      <td class="acts">${p.kind === 'part' ? `<button class="btn ghost sm" data-ad="pstock" data-id="${esc(p.id)}">Stock</button>` : ''}<button class="btn ghost sm" data-ad="pedit" data-id="${esc(p.id)}">Edit</button><button class="btn ghost sm danger" data-ad="pdel" data-id="${esc(p.id)}">Delete</button></td>
    </tr>`).join('');
}
function vProducts() {
  return `<div class="toolbar">
      <label class="ad-search">${adIc('search')}<input id="adQ" placeholder="Search name or SKU" value="${esc(AD.q)}"></label>
      <select id="adCat" aria-label="Category">${catOpts(AD.cat, true)}</select>
      <select id="adF" aria-label="Stock level">${opts([['', 'All items'], ['low', 'Low stock'], ['out', 'Out of stock'], ['untracked', 'Stock not tracked'], ['hidden', 'Hidden from shop']], AD.f)}</select>
      <span class="grow"></span>
      <button class="btn ghost danger" data-ad="pall">Delete all</button>
      <button class="btn" data-ad="padd">${adIc('plus')}<span>Add product</span></button>
    </div>
    <div class="card tbl-wrap"><table class="tbl prod"><thead><tr><th></th><th>Product</th><th>Category</th><th class="num">Price</th><th>Stock</th><th>Shown</th><th></th></tr></thead><tbody id="adTb">${prodRows()}</tbody></table></div>`;
}

/* ---------- Image picker (paste / drop / choose file / URL) ---------- */
const PK = { val: '', blob: null };
function pkHTML(v) {
  PK.val = v || ''; PK.blob = null;
  return `<div class="pk" id="pk">
    <div class="pk-prev" id="pkPrev">${v ? imgTag(v, '', false) : ''}<span class="pk-hint">Paste (Ctrl+V), drop, or choose a file</span></div>
    <div class="pk-in">
      <div class="pk-btns"><button type="button" class="btn ghost sm" data-ad="pkfile">Choose file…</button><button type="button" class="btn ghost sm danger" data-ad="pkclear">Remove photo</button></div>
      <input class="ad-in" id="pkUrl" placeholder="Or paste an image link (https://…)" value="${esc(v && !isKey(v) ? v : '')}">
      <input type="file" id="pkFile" accept="image/*" hidden>
      <small class="muted">Resized to max 1200 px and uploaded to Supabase Storage.</small>
    </div></div>`;
}
const pkPrev = h => { $('#pkPrev').innerHTML = (h || '') + '<span class="pk-hint">Paste (Ctrl+V), drop, or choose a file</span>'; };
async function pkLoad(file) {
  if (!file || !/^image\//.test(file.type)) return toast('Please choose an image file');
  try {
    const bmp = await createImageBitmap(file), s = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, w, h);
    PK.blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88)); PK.val = '';
    if ($('#pkUrl')) $('#pkUrl').value = '';
    pkPrev(`<img src="${URL.createObjectURL(PK.blob)}" alt="">`);
  } catch { toast('Could not read that image'); }
}
const blobToData = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
async function pkResolve() {
  if (!PK.blob) return PK.val;
  const name = `${uid('img')}.jpg`;
  try {
    const { error } = await supabase.storage.from('product-images').upload(name, PK.blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    return supabase.storage.from('product-images').getPublicUrl(name).data.publicUrl;
  } catch (e) {
    console.warn('Storage upload failed, keeping the photo inside the record', e);
    toast('Storage upload failed — photo saved inside the record instead');
    return blobToData(PK.blob);
  }
}

/* ---------- Add / edit product ---------- */
function prodDialog(id) {
  const p = id ? find(id) : null;
  const d = p || { cat: CATEGORIES[1].id, kind: 'part', name: '', sku: '', price: 0, old: 0, stock: null, unit: '', desc: '', spec: {}, img: '', hidden: false };
  dlg(shell(p ? 'Edit product' : 'Add product', `<div class="fgrid">
      <label class="full">Name<input class="ad-in" name="name" required value="${esc(d.name)}"></label>
      <label>SKU<input class="ad-in" name="sku" value="${esc(p ? d.sku : '')}" placeholder="Created automatically"></label>
      <label>Category<select class="ad-in" name="cat">${catOpts(d.cat)}</select></label>
      <label>Type<select class="ad-in" name="kind">${opts([['part', 'Product / part'], ['service', 'Service']], d.kind)}</select></label>
      <label>Stock <small>Leave blank to not track</small><input class="ad-in" name="stock" type="number" min="0" step="1" value="${tracked(d) ? d.stock : ''}" placeholder="Not tracked"></label>
      <label>Price ฿ <small>0 = request a quote</small><input class="ad-in" name="price" type="number" min="0" step="any" value="${+d.price || 0}"></label>
      <label>Old price ฿ <small>Shows a discount</small><input class="ad-in" name="old" type="number" min="0" step="any" value="${+d.old || 0}"></label>
      <label>Unit label<input class="ad-in" name="unit" value="${esc(d.unit)}" placeholder="e.g. per piece"></label>
      <label class="full">Description<textarea class="ad-in" name="desc" rows="4">${esc(d.desc)}</textarea></label>
      <label class="full">Specifications <small>One per line: Name: value</small><textarea class="ad-in" name="spec" rows="4">${esc(Object.entries(d.spec || {}).map(([k, v]) => `${k}: ${v}`).join('\n'))}</textarea></label>
      <div class="full"><span class="lbl">Photo</span>${pkHTML(d.img)}</div>
      <label class="check full"><input type="checkbox" name="hidden" ${d.hidden ? 'checked' : ''}> Hide from the shop</label>
    </div><p class="err" id="dErr"></p>`,
    `${cancelBtn}<button class="btn" id="dSave">Save product</button>`));
  $('#dlgForm').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), btn = $('#dSave');
    btn.disabled = true; btn.textContent = 'Saving…'; $('#dErr').textContent = '';
    try {
      const img = await pkResolve(), spec = {};
      f.spec.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0 && l.slice(i + 1).trim()) spec[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
      const raw = String(f.stock).trim(), ns = f.kind === 'part' && raw !== '' ? Math.max(0, Math.floor(+raw || 0)) : null;
      const o = p || { id: uid('p'), log: [], v: 2 };
      Object.assign(o, { name: f.name.trim(), cat: f.cat, kind: f.kind, price: Math.max(0, +f.price || 0), old: Math.max(0, +f.old || 0), unit: f.unit.trim(), desc: f.desc.trim(), spec, img, hidden: !!f.hidden, v: 2 });
      o.sku = (f.sku || '').trim() || String(o.id).toUpperCase();
      const prev = p && tracked(p) ? +p.stock : null;
      if (ns === null) o.stock = null;
      else if (prev === null) { o.stock = 0; if (ns > 0) stockMove(o, ns, p ? 'Stock tracking started' : 'Opening stock', me_()); }
      else if (ns !== prev) stockMove(o, ns - prev, 'Edited in product form', me_());
      if (!p) DB.products.unshift(o);
      persist(); closeDlg(); toast(p ? 'Product saved' : 'Product added'); adShow('products');
    } catch (x) { $('#dErr').textContent = x.message || 'Could not save'; btn.disabled = false; btn.textContent = 'Save product'; }
  };
}

/* ---------- Stock dialog (receive / remove / set count + history) ---------- */
function stockDialog(id) {
  const p = find(id); if (!p) return;
  const hist = (p.log || []).map(l => `<li><span>${fmtDate(l.t)}${l.n ? ' · ' + esc(l.n) : ''}${l.by ? ' · ' + esc(l.by) : ''}</span><b class="${l.d >= 0 ? 'pos' : 'neg'}">${l.d > 0 ? '+' : ''}${l.d} → ${l.to}</b></li>`).join('');
  dlg(shell('Stock · ' + esc(p.name), `<div class="stock-now"><div><span>On hand</span><b>${tracked(p) ? p.stock : '—'}</b></div>
      <div><span>Status</span>${tracked(p) ? `<span class="sp sp-${stockState(p)}">${STATE_LABEL[stockState(p)]}</span>` : '<span class="sp sp-untracked">Not tracked yet</span>'}</div>
      <div><span>Low-stock level</span><b>${lowLevel()}</b></div></div>
    <div class="fgrid">
      <label>Action<select class="ad-in" name="mode"><option value="add">Receive stock (add)</option><option value="sub">Remove stock</option><option value="set">Set exact count</option></select></label>
      <label>Quantity<input class="ad-in" name="qty" type="number" min="0" step="1" required value="1"></label>
      <label class="full">Note<input class="ad-in" name="note" placeholder="e.g. Supplier delivery, damaged, stock count"></label>
    </div>
    <div class="chips">${[1, 5, 10, 50, 100].map(n => `<button type="button" data-ad="chip" data-id="${n}">+${n}</button>`).join('')}</div>
    <p class="err" id="dErr"></p>
    <h4 class="sub-h">History</h4><ul class="hist">${hist || '<li class="muted">No movements yet.</li>'}</ul>`,
    `${cancelBtn}<button class="btn">Apply change</button>`));
  $('#dlgForm').onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), n = Math.max(0, Math.floor(+f.qty || 0)), cur = tracked(p) ? +p.stock : 0;
    const d = f.mode === 'add' ? n : f.mode === 'sub' ? -n : n - cur;
    if (!d && tracked(p)) return ($('#dErr').textContent = 'Nothing to change.');
    if (f.mode === 'sub' && n > cur) return ($('#dErr').textContent = `Only ${cur} in stock.`);
    if (!tracked(p)) p.stock = 0;
    stockMove(p, d, f.note.trim() || { add: 'Stock received', sub: 'Stock removed', set: 'Stock count' }[f.mode], me_());
    persist(); closeDlg(); toast(`Stock updated: ${p.stock} on hand`); adShow(AD.sec);
  };
}

/* ===================================================================
   INVENTORY (all stock in one place)
   =================================================================== */
function invRows() {
  const q = AD.iq.trim().toLowerCase(), low = lowLevel();
  const l = DB.products.filter(p => p.kind === 'part' && (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q)) && (!AD.iF
      || (AD.iF === 'tracked' && tracked(p)) || (AD.iF === 'low' && stockState(p) === 'low')
      || (AD.iF === 'out' && stockState(p) === 'out') || (AD.iF === 'untracked' && !tracked(p))))
    .sort((a, b) => (tracked(a) ? a.stock : 1e9) - (tracked(b) ? b.stock : 1e9));
  if (!l.length) return `<tr><td colspan="6">${empty('No items match', 'Change the search or the filter.')}</td></tr>`;
  return l.map(p => {
    const last = (p.log || [])[0], s = stockState(p);
    return `<tr>
      <td><div class="prow">${imgTag(p.img, p.name, false)}<div><b>${esc(p.name)}</b><small>${esc(p.sku)}</small></div></div></td>
      <td>${esc(catName(p.cat))}</td>
      <td class="num">${tracked(p) ? `<b>${p.stock}</b><div class="meter"><i class="m-${s}" style="width:${Math.min(100, p.stock / Math.max(1, low * 3) * 100)}%"></i></div>` : '<span class="muted">—</span>'}</td>
      <td>${tracked(p) ? `<span class="sp sp-${s}">${STATE_LABEL[s]}</span>` : '<span class="sp sp-untracked">Not tracked</span>'}</td>
      <td>${last ? `<small>${fmtDate(last.t)}</small><span class="${last.d >= 0 ? 'pos' : 'neg'}">${last.d > 0 ? '+' : ''}${last.d}</span> <span class="muted">${esc(last.n || '')}</span>` : '<span class="muted">No movement yet</span>'}</td>
      <td class="acts"><button class="btn sm" data-ad="pstock" data-id="${esc(p.id)}">${tracked(p) ? 'Adjust' : 'Start tracking'}</button></td>
    </tr>`;
  }).join('');
}
function vInventory() {
  const tr = DB.products.filter(tracked), units = tr.reduce((a, p) => a + (+p.stock || 0), 0);
  const out = tr.filter(p => stockState(p) === 'out').length, lw = tr.filter(p => stockState(p) === 'low').length;
  const untr = DB.products.filter(p => p.kind === 'part' && !tracked(p)).length;
  const moves = DB.products.flatMap(p => (p.log || []).map(l => ({ ...l, p }))).sort((a, b) => b.t - a.t).slice(0, 40);
  return `<section class="kpis">
      ${kpi('Units on hand', units.toLocaleString('en-US'), `${tr.length} tracked item${tr.length === 1 ? '' : 's'}`)}
      ${kpi('Low stock', lw, `Level ≤ ${lowLevel()} units`, lw ? 'warn' : '')}
      ${kpi('Out of stock', out, 'Cannot be ordered', out ? 'bad' : '')}
      ${kpi('Not tracked', untr, 'Set a count to start tracking')}
    </section>
    <div class="toolbar">
      <label class="ad-search">${adIc('search')}<input id="iQ" placeholder="Search name or SKU" value="${esc(AD.iq)}"></label>
      <select id="iF" aria-label="Filter">${opts([['', 'All parts'], ['tracked', 'Tracked'], ['low', 'Low stock'], ['out', 'Out of stock'], ['untracked', 'Not tracked']], AD.iF)}</select>
      <span class="grow"></span>
      <button class="btn ghost" data-ad="csv-inv">${adIc('download')}<span>Export CSV</span></button>
    </div>
    <div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Category</th><th class="num">On hand</th><th>Status</th><th>Last movement</th><th></th></tr></thead><tbody id="iTb">${invRows()}</tbody></table></div>
    <section class="panel"><header class="ph"><h2>Movement history</h2><small class="muted">Latest 40 changes across all products</small></header>
      ${moves.length ? `<ul class="log">${moves.map(m => `<li><span class="lg-d ${m.d >= 0 ? 'pos' : 'neg'}">${m.d > 0 ? '+' : ''}${m.d}</span>
        <div><b>${esc(m.p.name)}</b><small>${esc(m.n || '')}${m.by ? ' · ' + esc(m.by) : ''}</small></div><span class="lg-t">${m.to} left</span><time>${fmtDate(m.t)}</time></li>`).join('')}</ul>`
        : empty('No stock movements yet', 'Every change to a tracked item is recorded here.')}
    </section>`;
}
function exportInventory() {
  exportCSV(`inventory-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['SKU', 'Product', 'Category', 'On hand', 'Status', 'Price'],
    ...DB.products.filter(p => p.kind === 'part').map(p => [p.sku, p.name, catName(p.cat), tracked(p) ? p.stock : '', tracked(p) ? STATE_LABEL[stockState(p)] : 'Not tracked', +p.price || 'Quote']),
  ]);
}

/* ===================================================================
   ORDERS
   =================================================================== */
function setStatus(o, st) {
  if (o.status === st) return;
  const was = o.status === 'cancelled', now = st === 'cancelled';
  if (was !== now) (o.items || []).forEach(i => { const p = find(i.id); if (p && tracked(p)) stockMove(p, now ? +i.qty : -i.qty, (now ? 'Cancelled ' : 'Reinstated ') + o.ref, me_()); });
  o.status = st; persist();
}
function ordersFiltered() {
  const q = AD.oq.trim().toLowerCase();
  return DB.orders.filter(o => (!AD.ost || o.status === AD.ost)
      && (!q || `${o.ref} ${o.customer?.name || ''} ${o.customer?.phone || ''} ${o.customer?.company || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
function orderRows() {
  const l = ordersFiltered();
  if (!l.length) return `<tr><td colspan="7">${empty('No orders found', 'Try another status or search term.')}</td></tr>`;
  return l.map(o => `<tr>
      <td><button class="link" data-ad="oview" data-id="${esc(o.ref)}">${esc(o.ref)}</button><small>${o.type === 'quote' ? 'Quote request' : 'Order'}</small></td>
      <td>${fmtDate(o.date)}</td>
      <td>${esc(o.customer?.name || '')}<small>${esc(o.customer?.phone || '')}</small></td>
      <td class="num">${(o.items || []).reduce((a, i) => a + (+i.qty || 0), 0)}</td>
      <td class="num">${o.total ? baht(o.total) : '<span class="muted">Quote</span>'}</td>
      <td><select class="ad-in sm st-${o.status}" data-ostat="${esc(o.ref)}" aria-label="Status">${opts(Object.entries(STATUS), o.status)}</select></td>
      <td class="acts"><button class="btn ghost sm" data-ad="oview" data-id="${esc(o.ref)}">View</button><button class="btn ghost sm danger" data-ad="odel" data-id="${esc(o.ref)}">Delete</button></td>
    </tr>`).join('');
}
function vOrders() {
  return `<div class="toolbar">
      <label class="ad-search">${adIc('search')}<input id="oQ" placeholder="Search reference, customer, phone" value="${esc(AD.oq)}"></label>
      <select id="oSt" aria-label="Status">${opts([['', 'All statuses'], ...Object.entries(STATUS)], AD.ost)}</select>
      <span class="grow"></span>
      <span class="muted count" id="oCount">${ordersFiltered().length} order(s)</span>
      <button class="btn ghost" data-ad="csv-orders">${adIc('download')}<span>Export CSV</span></button>
    </div>
    <div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Reference</th><th>Date</th><th>Customer</th><th class="num">Items</th><th class="num">Total</th><th>Status</th><th></th></tr></thead><tbody id="oTb">${orderRows()}</tbody></table></div>`;
}
function orderDialog(ref) {
  const o = DB.orders.find(x => x.ref === ref); if (!o) return;
  const c = o.customer || {};
  dlg(shell('Order ' + esc(o.ref), `<div class="kv"><span>Date</span><b>${fmtDate(o.date)}</b>
      <span>Customer</span><b>${esc(c.name)}${c.company ? ' · ' + esc(c.company) : ''}</b>
      <span>Phone</span><b>${esc(c.phone)}</b><span>Email</span><b>${esc(c.email)}</b>
      <span>Address</span><b>${esc(c.addr || '—')}</b><span>Note</span><b>${esc(c.note || '—')}</b></div>
    <table class="tbl compact"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Amount</th></tr></thead><tbody>
      ${(o.items || []).map(i => `<tr><td>${esc(i.name)}<small>${esc(i.sku || '')}</small></td><td class="num">${i.qty}</td><td class="num">${+i.price ? baht(i.price * i.qty) : 'Quote'}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Quote request, no items</td></tr>'}
    </tbody></table>
    <div class="kv tot"><span>Subtotal</span><b>${baht(o.sub)}</b>${o.disc ? `<span>Voucher ${esc(o.code)}</span><b>−${baht(o.disc)}</b>` : ''}<span>Shipping</span><b>${baht(o.ship)}</b><span>Total</span><b>${baht(o.total)}</b></div>
    <label class="full">Status<select class="ad-in" name="st">${opts(Object.entries(STATUS), o.status)}</select></label>`,
    `${cancelBtn}<button class="btn">Save status</button>`));
  $('#dlgForm').onsubmit = e => { e.preventDefault(); setStatus(o, new FormData(e.target).get('st')); closeDlg(); toast('Order updated'); adShow(AD.sec); };
}

/* ===================================================================
   CUSTOMERS
   =================================================================== */
function vCustomers() {
  const l = DB.users.filter(u => u.role !== 'admin');
  const rows = l.map(u => {
    const os = DB.orders.filter(o => o.uid === u.id && o.status !== 'cancelled');
    return `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.user)}</td><td>${esc(u.email)}<small>${esc(u.phone)}</small></td>
      <td class="num">${os.length}</td><td class="num">${baht(os.reduce((a, o) => a + (+o.total || 0), 0))}</td><td>${u.at ? fmtDate(u.at) : ''}</td>
      <td class="acts"><button class="btn ghost sm danger" data-ad="cdel" data-id="${esc(u.id)}">Delete</button></td></tr>`;
  }).join('');
  return `<div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Username</th><th>Contact</th><th class="num">Orders</th><th class="num">Spent</th><th>Joined</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="7">${empty('No customers yet', 'Accounts created in the shop appear here.')}</td></tr>`}</tbody></table></div>`;
}

/* ===================================================================
   BANNERS
   =================================================================== */
function vBanners() {
  const card = b => `<article class="card bcard">
      <div class="slide ${b.slot === 'side' ? 'sd' : ''} on bprev" style="--bg:${esc(b.bg)}"><div class="st"><em>${esc(b.tag)}</em><h2>${esc(b.title)}</h2><p>${esc(b.sub)}</p></div>${imgTag(b.img, '', false)}</div>
      <div class="bhead"><span class="pill">${b.slot === 'main' ? 'Main slider' : 'Side tile'} · ${esc(catName(b.cat) || 'All')}</span>
        <span class="acts"><button class="btn ghost sm" data-ad="bedit" data-id="${esc(b.id)}">Edit</button><button class="btn ghost sm danger" data-ad="bdel" data-id="${esc(b.id)}">Delete</button></span></div></article>`;
  return `<div class="toolbar"><span class="muted">Main slider: any number · Side tiles: the first 3 are shown</span><span class="grow"></span>
      <button class="btn" data-ad="badd">${adIc('plus')}<span>Add banner</span></button></div>
    <div class="bgrid">${DB.banners.map(card).join('') || empty('No banners yet', 'Add a banner to feature a category or offer.')}</div>`;
}
function bannerDialog(id) {
  const b = id ? DB.banners.find(x => x.id === id) : null;
  const d = b || { slot: 'main', tag: '', title: '', sub: '', bg: '#0f1b2d', cat: 'all', img: '' };
  dlg(shell(b ? 'Edit banner' : 'Add banner', `<div class="fgrid">
      <label>Position<select class="ad-in" name="slot">${opts([['main', 'Main slider'], ['side', 'Side tile']], d.slot)}</select></label>
      <label>Links to category<select class="ad-in" name="cat">${catOpts(d.cat, true)}</select></label>
      <label>Small tag<input class="ad-in" name="tag" value="${esc(d.tag)}"></label>
      <label>Background<input class="ad-in color" name="bg" type="color" value="${esc(d.bg)}"></label>
      <label class="full">Title<input class="ad-in" name="title" required value="${esc(d.title)}"></label>
      <label class="full">Sub-title<input class="ad-in" name="sub" value="${esc(d.sub)}"></label>
      <div class="full"><span class="lbl">Image</span>${pkHTML(d.img)}</div></div><p class="err" id="dErr"></p>`,
    `${cancelBtn}<button class="btn" id="dSave">Save banner</button>`));
  $('#dlgForm').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), btn = $('#dSave'); btn.disabled = true;
    try {
      const img = await pkResolve(), o = b || { id: uid('b') };
      Object.assign(o, { slot: f.slot, cat: f.cat, tag: f.tag.trim(), title: f.title.trim(), sub: f.sub.trim(), bg: f.bg, img });
      if (!b) DB.banners.push(o);
      persist(); closeDlg(); toast('Banner saved'); adShow('banners');
    } catch (x) { $('#dErr').textContent = x.message || 'Could not save'; btn.disabled = false; }
  };
}

/* ===================================================================
   VOUCHERS
   =================================================================== */
function vVouchers() {
  const rows = DB.vouchers.map((v, i) => `<tr><td><b>${esc(v.code)}</b></td><td class="num">${v.pct ? v.pct + '%' : baht(v.fix)}</td><td class="num">${v.min ? baht(v.min) : '—'}</td>
      <td><label class="sw"><input type="checkbox" data-von="${i}" ${v.on ? 'checked' : ''} aria-label="Active"><i></i></label></td>
      <td class="acts"><button class="btn ghost sm danger" data-ad="vdel" data-id="${i}">Delete</button></td></tr>`).join('');
  return `<div class="two-col">
      <section class="panel"><header class="ph"><h2>New voucher</h2></header>
        <form id="vForm" class="fgrid one"><label>Code<input class="ad-in" name="code" placeholder="e.g. WELCOME10" required style="text-transform:uppercase"></label>
          <label>Discount type<select class="ad-in" name="type"><option value="pct">Percent (%)</option><option value="fix">Fixed amount (฿)</option></select></label>
          <label>Value<input class="ad-in" name="val" type="number" min="1" step="any" required></label>
          <label>Minimum spend ฿<input class="ad-in" name="min" type="number" min="0" step="any" value="0"></label>
          <p class="err" id="vErr"></p><button class="btn">Add voucher</button></form></section>
      <section class="card tbl-wrap"><table class="tbl"><thead><tr><th>Code</th><th class="num">Discount</th><th class="num">Min spend</th><th>Active</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="5">${empty('No vouchers yet', 'Create a code on the left.')}</td></tr>`}</tbody></table></section>
    </div>`;
}

/* ===================================================================
   SETTINGS
   =================================================================== */
function vSettings() {
  const c = cfg(), u = me() || {};
  return `<div class="two-col">
    <section class="panel"><header class="ph"><h2>Store</h2></header>
      <form id="sForm" class="fgrid one">
        <label>Store name<input class="ad-in" name="storeName" value="${esc(c.storeName)}"></label>
        <label>Logo sub-title<input class="ad-in" name="logoSub" value="${esc(c.logoSub)}"></label>
        <label>Tagline (footer)<input class="ad-in" name="tagline" value="${esc(c.tagline)}"></label>
        <label>Announcement bar<input class="ad-in" name="announce" value="${esc(c.announce)}"></label>
        <label>Phone<input class="ad-in" name="phone" value="${esc(c.phone)}"></label>
        <label>Email<input class="ad-in" name="email" value="${esc(c.email)}"></label>
        <label>Address<input class="ad-in" name="address" value="${esc(c.address)}"></label>
        <div class="split"><label>Free shipping from ฿<input class="ad-in" name="freeShip" type="number" min="0" value="${+c.freeShip || 0}"></label>
          <label>Shipping fee ฿<input class="ad-in" name="shipFee" type="number" min="0" value="${+c.shipFee || 0}"></label></div>
        <label>Low-stock alert level <small>Units</small><input class="ad-in" name="lowStock" type="number" min="0" value="${+c.lowStock || 0}"></label>
        <div><button class="btn">Save settings</button></div>
      </form></section>
    <section class="panel"><header class="ph"><h2>Administrator login</h2></header>
      <form id="aForm" class="fgrid one">
        <label>Username<input class="ad-in" name="user" required value="${esc(u.user)}"></label>
        <label>Display name<input class="ad-in" name="name" required value="${esc(u.name)}"></label>
        <label>New password <small>Leave blank to keep</small><input class="ad-in" name="pass" type="password" minlength="4" autocomplete="new-password"></label>
        <p class="err" id="aErr"></p><div><button class="btn">Save login</button></div>
      </form>
      <p class="note-box">The default login is <b>123 / 123</b>. Change it before you publish the shop.</p></section>
  </div>`;
}

/* ---------- Section wiring ---------- */
const VIEWS = { dash: vDash, products: vProducts, inventory: vInventory, orders: vOrders, customers: vCustomers, banners: vBanners, vouchers: vVouchers, settings: vSettings };
const AFTER = {
  vouchers() {
    $('#vForm').onsubmit = e => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), code = f.code.trim().toUpperCase();
      if (DB.vouchers.some(v => v.code === code)) return ($('#vErr').textContent = 'That code already exists.');
      const v = { code, on: true, min: +f.min || 0 };
      f.type === 'pct' ? (v.pct = Math.min(100, +f.val)) : (v.fix = +f.val);
      DB.vouchers.push(v); persist(); toast('Voucher added'); adShow('vouchers');
    };
  },
  settings() {
    $('#sForm').onsubmit = e => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      ['freeShip', 'shipFee', 'lowStock'].forEach(k => f[k] = Math.max(0, +f[k] || 0));
      DB.settings = { ...DB.settings, ...f }; persist(); adShow('settings'); toast('Settings saved');
    };
    $('#aForm').onsubmit = async e => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), u = me(), err = $('#aErr'); err.textContent = '';
      try {
        const nu = f.user.trim();
        if (nu !== u.user) { const ex = await findUser(nu); if (ex && ex.id !== u.id) throw new Error('That username is already taken.'); }
        u.user = nu; u.name = f.name.trim(); if (f.pass) u.pass = await sha(f.pass);
        persist(); adShow('settings'); toast('Login saved');
      } catch (x) { err.textContent = x.message || 'Could not save'; }
    };
  },
};

/* ---------- Events (clicks inside the back office) ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'adlg') return closeDlg();
  const el = e.target.closest('[data-ad]'), inAdmin = e.target.closest('#admin') || e.target.closest('#adlg');
  if (!el || !inAdmin) return;
  const a = el.dataset.ad, id = el.dataset.id;
  if (a === 'go') return adShow(id);
  if (a === 'logout') { e.preventDefault(); return signOut(); }
  if (a === 'close') return closeDlg();
  if (a === 'padd') return prodDialog();
  if (a === 'pedit') return prodDialog(id);
  if (a === 'pstock') return stockDialog(id);
  if (a === 'pdel') {
    const p = find(id);
    if (p && confirm(`Delete “${p.name}”? This cannot be undone.`)) { DB.products = DB.products.filter(x => String(x.id) !== String(id)); persist(); toast('Product deleted'); adShow(AD.sec); }
    return;
  }
  if (a === 'pall') {
    if (DB.products.length && confirm(`Delete ALL ${DB.products.length} products? This cannot be undone.`)) { DB.products = []; persist(); toast('All products deleted'); adShow('products'); }
    return;
  }
  if (a === 'chip') { const f = $('#dlgForm'); if (f) { f.elements.qty.value = id; f.elements.mode.value = 'add'; } return; }
  if (a === 'oview') return orderDialog(id);
  if (a === 'odel') { if (confirm(`Delete order ${id}?`)) { DB.orders = DB.orders.filter(o => o.ref !== id); persist(); toast('Order deleted'); adShow('orders'); } return; }
  if (a === 'cdel') {
    const u = DB.users.find(x => x.id === id);
    if (u && u.role !== 'admin' && confirm(`Delete customer “${u.name}”?`)) { DB.users = DB.users.filter(x => x.id !== id); persist(); toast('Customer deleted'); adShow('customers'); }
    return;
  }
  if (a === 'badd') return bannerDialog();
  if (a === 'bedit') return bannerDialog(id);
  if (a === 'bdel') { if (confirm('Delete this banner?')) { DB.banners = DB.banners.filter(b => b.id !== id); persist(); adShow('banners'); } return; }
  if (a === 'vdel') { if (confirm('Delete this voucher?')) { DB.vouchers.splice(+id, 1); persist(); adShow('vouchers'); } return; }
  if (a === 'pkfile') return $('#pkFile').click();
  if (a === 'pkclear') { PK.val = ''; PK.blob = null; if ($('#pkUrl')) $('#pkUrl').value = ''; return pkPrev(''); }
  if (a === 'csv-inv') return exportInventory();
  if (a === 'csv-orders') {
    return exportCSV(`orders-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Reference', 'Date', 'Type', 'Status', 'Customer', 'Phone', 'Email', 'Company', 'Items', 'Subtotal', 'Discount', 'Shipping', 'Total'],
      ...ordersFiltered().map(o => [o.ref, fmtDate(o.date), o.type === 'quote' ? 'Quote' : 'Order', STATUS[o.status] || o.status,
        o.customer?.name, o.customer?.phone, o.customer?.email, o.customer?.company,
        (o.items || []).map(i => `${i.name} x${i.qty}`).join('; '), o.sub, o.disc, o.ship, o.total]),
    ]);
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'adQ') { AD.q = t.value; $('#adTb').innerHTML = prodRows(); }
  if (t.id === 'oQ') { AD.oq = t.value; $('#oTb').innerHTML = orderRows(); $('#oCount').textContent = `${ordersFiltered().length} order(s)`; }
  if (t.id === 'iQ') { AD.iq = t.value; $('#iTb').innerHTML = invRows(); }
  if (t.id === 'pkUrl') { PK.val = t.value.trim(); PK.blob = null; pkPrev(PK.val ? imgTag(PK.val, '', false) : ''); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'adCat') { AD.cat = t.value; $('#adTb').innerHTML = prodRows(); }
  if (t.id === 'adF') { AD.f = t.value; $('#adTb').innerHTML = prodRows(); }
  if (t.id === 'oSt') { AD.ost = t.value; $('#oTb').innerHTML = orderRows(); $('#oCount').textContent = `${ordersFiltered().length} order(s)`; }
  if (t.id === 'iF') { AD.iF = t.value; $('#iTb').innerHTML = invRows(); }
  if (t.id === 'pkFile') pkLoad(t.files[0]);
  if (t.dataset.vis) { const p = find(t.dataset.vis); if (p) { p.hidden = !t.checked; persist(); toast(p.hidden ? 'Hidden from the shop' : 'Visible in the shop'); adShow(AD.sec); } }
  if (t.dataset.von !== undefined) { const v = DB.vouchers[+t.dataset.von]; if (v) { v.on = t.checked; persist(); } }
  if (t.dataset.ostat) {
    const o = DB.orders.find(x => x.ref === t.dataset.ostat);
    if (o) { setStatus(o, t.value); t.className = `ad-in sm st-${o.status}`; toast('Status updated'); adShow(AD.sec); }
  }
});
/* paste / drop an image into the picker */
document.addEventListener('paste', e => {
  if (!$('#adlg').classList.contains('on') || !$('#pk')) return;
  const f = [...(e.clipboardData?.files || [])].find(x => /^image\//.test(x.type));
  if (f) { e.preventDefault(); pkLoad(f); }
});
document.addEventListener('dragover', e => { if ($('#pk') && e.target.closest('#pk')) { e.preventDefault(); $('#pkPrev')?.classList.add('drag'); } });
document.addEventListener('dragleave', () => $('#pkPrev')?.classList.remove('drag'));
document.addEventListener('drop', e => { if ($('#pk') && e.target.closest('#pk')) { e.preventDefault(); $('#pkPrev')?.classList.remove('drag'); pkLoad(e.dataTransfer.files[0]); } });

/* ---------- Live refresh from other devices ---------- */
function onDataChange() {
  if (!$('#admin').hidden && !$('#adlg').classList.contains('on') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) adShow(AD.sec);
}

/* ---------- Login gate ---------- */
$('#gateForm').onsubmit = async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target)), btn = $('#gBtn');
  btn.disabled = true; $('#gErr').textContent = '';
  try {
    await adminLogin(f.user, f.pass);
    await loadAll();
    showApp();
    toast(`Welcome, ${(me()?.name || 'administrator').split(' ')[0]}`);
  } catch (x) {
    $('#gErr').textContent = x.message || 'Could not log in.';
    btn.disabled = false;
  }
};

/* ---------- Start ---------- */
async function boot() {
  try {
    if (!window.supabase || typeof supabase === 'undefined' || !supabase.from) throw new Error('Could not load the Supabase library (check your internet connection).');
    await loadAll();
    if (isAdmin()) return showApp();
    showGate(meId ? 'This account has no back-office access. Log in as an administrator.' : '');
  } catch (e) {
    console.error(e);
    const m = String(e.message || e), perm = /permission denied|42501/i.test(m), setup = !perm && /relation|does not exist|schema cache|PGRST|42P01/i.test(m);
    $('#boot').innerHTML = `<div class="boot-err"><h2>Can’t connect to the database</h2><p>${esc(m)}</p>${perm ? '<p>The tables exist but the site is not allowed to use them. Run the updated <code>supabase-setup.sql</code> (it contains the grant lines) in Supabase → SQL Editor, then reload.</p>' : ''}${setup ? '<p>The tables have not been created yet. Run <code>supabase-setup.sql</code> in Supabase → SQL Editor, then reload.</p>' : ''}${!perm && !setup ? '<p>Check <code>config.js</code> (project URL and anon key) and your internet connection.</p>' : ''}</div>`;
  }
}
window.addEventListener('load', boot);
