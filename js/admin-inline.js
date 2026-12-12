/* وضع الإدارة داخل الموقع — يعتمد على المتغيرات المعرّفة في app.js */
const show = (id, on = true) => $(id).classList.toggle('hidden', !on);
const sizeBoxes = () => document.querySelectorAll('#pSizes input');
const pMsg = t => ($('#pMsg').textContent = t);
const storagePath = u => u.split('/products/').pop();
const removeFiles = urls => urls.length ? sb.storage.from('products').remove(urls.map(storagePath)) : null;

/* ضغط الصورة قبل الرفع (أسرع وأوفر) */
async function compress(file, max = 1600) {
  try {
    const bmp = await createImageBitmap(file);
    const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return (await new Promise(res => c.toBlob(res, 'image/jpeg', 0.86))) || file;
  } catch { return file; }
}
async function uploadImage(file, folder = '') {
  const blob = await compress(file);
  const path = `${folder}${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from('products').upload(path, blob, { contentType: blob.type || 'image/jpeg' });
  if (error) throw error;
  return sb.storage.from('products').getPublicUrl(path).data.publicUrl;
}

function applyAuth(session) {
  isAdmin = !!session;
  show('#adminBar', isAdmin); show('#adminLogin', !isAdmin);
  renderGrid();
}
async function refreshAuth() {
  const { data: { session } } = await sb.auth.getSession();
  applyAuth(session);
}

/* دخول / خروج */
$('#adminLogin').addEventListener('click', () => { $('#lErr').textContent = ''; show('#loginModal'); $('#lEmail').focus(); });
async function doLogin() {
  const btn = $('#lBtn'), err = $('#lErr');
  const email = $('#lEmail').value.trim(), password = $('#lPass').value;
  if (!email || !password) return (err.textContent = 'اكتب البريد وكلمة السر');
  btn.disabled = true; btn.textContent = 'جاري الدخول...'; err.textContent = '';
  try {
    const { data, error } = await Promise.race([
      sb.auth.signInWithPassword({ email, password }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))
    ]);
    if (error) throw error;
    $('#lPass').value = ''; show('#loginModal', false); toast('تم تسجيل الدخول'); applyAuth(data.session);
  } catch (e) {
    err.textContent = e.message === 'timeout' ? 'الاتصال بطيء، حاول تاني'
      : /invalid login|credentials/i.test(e.message || '') ? 'البريد أو كلمة السر غير صحيحة'
      : 'تعذر تسجيل الدخول: ' + (e.message || 'تأكد من الإنترنت');
  } finally { btn.disabled = false; btn.textContent = 'تسجيل الدخول'; }
}
$('#lBtn').addEventListener('click', doLogin);
['#lEmail', '#lPass'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doLogin(); } }));
$('#logout').addEventListener('click', async () => { await sb.auth.signOut(); applyAuth(null); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () =>
  ['#loginModal', '#prodModal', '#bannerModal', '#shipModal', '#ordersModal'].forEach(m => show(m, false))));

/* ---------- المنتجات (صور متعددة) ---------- */
let formImages = [];
function renderExisting() {
  $('#pExisting').innerHTML = formImages.map((u, i) => `
    <div class="relative w-16">
      <img src="${esc(u)}" data-main="${i}" alt="" class="w-16 h-20 object-cover bg-soft cursor-pointer ${i === 0 ? 'ring-2 ring-ink' : ''}">
      <button type="button" data-rm="${i}" aria-label="حذف الصورة" class="absolute -top-1 -left-1 bg-ink text-white w-5 h-5 text-xs leading-5 rounded-full">✕</button>
      ${i === 0 ? '<span class="text-[10px] block text-center">الرئيسية</span>' : ''}
    </div>`).join('');
}
$('#pExisting').addEventListener('click', e => {
  const rm = e.target.closest('[data-rm]'), mn = e.target.closest('[data-main]');
  if (rm) formImages.splice(+rm.dataset.rm, 1);
  else if (mn) formImages.unshift(formImages.splice(+mn.dataset.main, 1)[0]);
  else return;
  renderExisting();
});

/* مخزون كل (مقاس × لون) */
let stockDraft = {}, stockOne = 0;
const colorsList = () => $('#pColors').value.split(/[,،]/).map(s => s.trim()).filter(Boolean);
const checkedSizes = () => [...sizeBoxes()].filter(i => i.checked).map(i => i.value);
const num = v => Math.max(0, Math.floor(+v || 0));
function renderStockBox() {
  const sizes = checkedSizes(), colors = colorsList();
  const inp = (key, label) => `<label class="text-xs">${esc(label)}<input type="number" min="0" step="1" data-sk="${esc(key)}" value="${stockDraft[key] ?? 0}" class="w-full border border-line px-3 py-2 mt-0.5 text-sm"></label>`;
  let html;
  if (colors.length) {
    html = (sizes.length ? sizes : ['']).map(s =>
      `<p class="col-span-2 font-medium text-xs mt-1">${s ? 'مقاس ' + esc(sizeLabel(s)) : 'المخزون لكل لون'}</p>` + colors.map(c => inp(s + '|' + c, c)).join('')).join('');
  } else if (sizes.length) html = sizes.map(s => inp(s, sizeLabel(s))).join('');
  else html = `<label class="col-span-2 text-xs">المخزون (منتج بدون مقاسات أو ألوان)<input type="number" min="0" step="1" id="pStockOne" value="${stockOne}" class="w-full border border-line px-3 py-2 mt-0.5 text-sm"></label>`;
  $('#pStockBox').innerHTML = html;
}
$('#pStockBox').addEventListener('input', e => {
  const i = e.target, v = num(i.value);
  if (i.dataset.sk !== undefined) stockDraft[i.dataset.sk] = v; else if (i.id === 'pStockOne') stockOne = v;
});
$('#pSizes').addEventListener('change', renderStockBox);
$('#pColors').addEventListener('input', renderStockBox);

function openForm(p) {
  $('#pForm').reset(); pMsg('');
  $('#pId').value = p?.id || '';
  stockDraft = p ? { ...(p.size_stock || {}), ...(p.variant_stock || {}) } : {}; stockOne = p && !(p.sizes || []).length && !(p.colors || []).length ? (Number(p.stock) || 0) : 0;
  $('#pTitle').textContent = p ? 'تعديل المنتج' : 'إضافة منتج جديد';
  formImages = p ? [...imgs(p)] : []; renderExisting();
  if (p) {
    $('#pName').value = p.name; $('#pPrice').value = p.price; $('#pDesc').value = p.description || '';
    $('#pSeason').value = p.season; $('#pCat').value = p.category || ''; $('#pColors').value = (p.colors || []).join(', ');
    $('#pBest').checked = p.is_best_seller;
    sizeBoxes().forEach(i => (i.checked = (p.sizes || []).includes(i.value)));
  }
  renderStockBox();
  show('#prodModal');
}
$('#addProduct').addEventListener('click', () => openForm(null));

$('#pForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#pSave'); btn.disabled = true; pMsg('جاري رفع الصور والحفظ...');
  try {
    const id = $('#pId').value, old = products.find(p => p.id === id);
    const added = [];
    for (const f of $('#pImage').files) added.push(await uploadImage(f));
    const images = [...formImages, ...added];
    if (!images.length) throw new Error('ارفع صورة واحدة على الأقل');
    const sizes = checkedSizes(), colors = colorsList();
    let variant_stock = {}, size_stock = {}, stock;
    if (colors.length) {
      for (const s of (sizes.length ? sizes : [''])) for (const c of colors) variant_stock[s + '|' + c] = num(stockDraft[s + '|' + c]);
      stock = Object.values(variant_stock).reduce((n, v) => n + v, 0);
      for (const s of sizes) size_stock[s] = colors.reduce((n, c) => n + variant_stock[s + '|' + c], 0);
    } else if (sizes.length) {
      for (const s of sizes) size_stock[s] = num(stockDraft[s]);
      stock = Object.values(size_stock).reduce((n, v) => n + v, 0);
    } else stock = num(stockOne);
    const row = {
      name: $('#pName').value.trim(), price: +$('#pPrice').value, description: $('#pDesc').value.trim(),
      season: $('#pSeason').value, category: $('#pCat').value, is_best_seller: $('#pBest').checked,
      images, image_url: images[0],
      sizes, colors, size_stock, variant_stock, stock
    };
    const { error } = id ? await sb.from('products').update(row).eq('id', id) : await sb.from('products').insert(row);
    if (error) throw error;
    if (old) await removeFiles(imgs(old).filter(u => !images.includes(u)));
    show('#prodModal', false); toast('تم الحفظ'); await loadProducts();
  } catch (err) { pMsg('حدث خطأ: ' + (err.message || 'تأكد من تسجيل الدخول')); }
  finally { btn.disabled = false; }
});

/* أزرار التحكم على كل منتج */
$('#grid').addEventListener('click', async e => {
  const b = e.target.closest('[data-adm]'); if (!b || !isAdmin) return;
  const p = products.find(x => x.id === b.dataset.id); if (!p) return;
  if (b.dataset.adm === 'edit') openForm(p);
  else if (b.dataset.adm === 'best') {
    const { error } = await sb.from('products').update({ is_best_seller: !p.is_best_seller }).eq('id', p.id);
    if (error) return toast('تعذر التحديث'); loadProducts();
  } else if (b.dataset.adm === 'del') {
    if (!confirm(`حذف "${p.name}"؟`)) return;
    const { error } = await sb.from('products').delete().eq('id', p.id);
    if (error) return toast('تعذر الحذف');
    await removeFiles(imgs(p)); toast('تم الحذف'); loadProducts();
  }
});

/* ---------- البانرات ---------- */
let adminBanners = [];
const bMsg = t => ($('#bMsg').textContent = t);
async function loadAdminBanners() {
  const { data } = await sb.from('banners').select('*').order('sort_order').order('created_at', { ascending: false });
  adminBanners = data || [];
  $('#bList').innerHTML = adminBanners.map(b => `
    <div class="flex gap-3 items-center border border-line p-2">
      <img src="${esc(b.image_url)}" alt="" class="w-20 h-12 object-cover bg-soft">
      <div class="flex-1 min-w-0"><p class="truncate">${esc(b.title || '(بدون نص)')}</p>
        <p class="text-xs text-stone">ترتيب ${b.sort_order}${b.link_url ? ' · فيه رابط' : ''}</p></div>
      <div class="flex flex-col gap-1 text-center">
        <label class="text-xs border border-line px-2 py-1 cursor-pointer">تغيير الصورة<input type="file" accept="image/*" data-bimg="${b.id}" class="hidden"></label>
        <button data-bact="toggle" data-id="${b.id}" class="text-xs border border-line px-2 py-1 ${b.is_active ? 'bg-ink text-white' : ''}">${b.is_active ? 'ظاهر' : 'مخفي'}</button>
        <button data-bact="del" data-id="${b.id}" class="text-xs border border-line px-2 py-1 text-red-700">حذف</button>
      </div>
    </div>`).join('') || '<p class="text-stone">لا توجد بانرات بعد.</p>';
  $('#bOrder').placeholder = `الترتيب (الأصغر يظهر أولاً) — مثال: ${adminBanners.length}`;
}
$('#bannersBtn').addEventListener('click', () => { bMsg(''); show('#bannerModal'); loadAdminBanners(); });
$('#bList').addEventListener('click', async e => {
  const b = e.target.closest('[data-bact]'); if (!b) return;
  const row = adminBanners.find(x => x.id === b.dataset.id); if (!row) return;
  if (b.dataset.bact === 'toggle') await sb.from('banners').update({ is_active: !row.is_active }).eq('id', row.id);
  else {
    if (!confirm('حذف البانر؟')) return;
    await sb.from('banners').delete().eq('id', row.id); await removeFiles([row.image_url]);
  }
  await loadAdminBanners(); loadBanners();
});
$('#bList').addEventListener('change', async e => {
  const inp = e.target.closest('[data-bimg]'); if (!inp || !inp.files[0]) return;
  const row = adminBanners.find(x => x.id === inp.dataset.bimg); if (!row) return;
  bMsg('جاري تغيير الصورة...');
  try {
    const image_url = await uploadImage(inp.files[0], 'banners/');
    const { error } = await sb.from('banners').update({ image_url }).eq('id', row.id);
    if (error) throw error;
    await removeFiles([row.image_url]); bMsg('تم تغيير الصورة'); await loadAdminBanners(); loadBanners();
  } catch (err) { bMsg('حدث خطأ: ' + (err.message || 'تأكد من تسجيل الدخول')); }
});
$('#bForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#bSave'); btn.disabled = true; bMsg('جاري الرفع...');
  try {
    const file = $('#bImage').files[0];
    const image_url = await uploadImage(file, 'banners/');
    const row = {
      image_url, title: $('#bTitle').value.trim() || null, link_url: $('#bLink').value.trim() || null,
      sort_order: $('#bOrder').value === '' ? adminBanners.length : +$('#bOrder').value
    };
    const { error } = await sb.from('banners').insert(row);
    if (error) throw error;
    $('#bForm').reset(); bMsg('تمت الإضافة'); await loadAdminBanners(); loadBanners();
  } catch (err) { bMsg('حدث خطأ: ' + (err.message || 'تأكد من تسجيل الدخول')); }
  finally { btn.disabled = false; }
});

/* ---------- الطلبات (قبول / رفض + إرجاع المخزون) ---------- */
const oMsg = t => ($('#oMsg').textContent = t);
const ST = { pending: ['قيد المراجعة', 'bg-soft'], approved: ['مقبول', 'bg-ink text-white'], cancelled: ['مرفوض / ملغي', 'text-red-700 border border-red-200'] };
const money = n => `${Number(n).toLocaleString('en-US')} EGP`;
let adminOrders = [];
async function loadOrders() {
  oMsg('جاري التحميل...');
  const { data, error } = await sb.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(300);
  if (error) { oMsg('تعذر تحميل الطلبات، تأكد من تسجيل الدخول'); return; }
  adminOrders = data; oMsg(data.length ? '' : 'لا توجد طلبات بعد.');
  $('#oBody').innerHTML = data.map(o => {
    let [lbl, cls] = ST[o.status] || [o.status, ''];
    if (o.status === 'cancelled' && o.cancel_reason === 'expired') lbl = 'ملغي تلقائياً (انتهت مهلة الحجز)';
    let hold = '';
    if (o.status === 'pending' && o.hold_expires_at) {
      const ms = new Date(o.hold_expires_at) - Date.now(), h = Math.floor(ms / 3600000), m = Math.max(0, Math.floor((ms % 3600000) / 60000));
      hold = `<div class="text-[11px] text-stone mt-1">${ms <= 0 ? 'المهلة انتهت (هتلغى تلقائياً)' : `الحجز ينتهي خلال ${h ? h + ' ساعة ' : ''}${m} دقيقة`}</div>`;
    }
    const act = o.status === 'cancelled' ? '<span class="text-stone text-xs">—</span>'
      : `<div class="flex gap-1.5">${o.status === 'pending' ? `<button data-oact="approved" data-id="${o.id}" class="bg-ink text-white px-3 py-1.5 text-xs">قبول</button>` : ''}<button data-oact="cancelled" data-id="${o.id}" class="border border-red-300 text-red-700 px-3 py-1.5 text-xs">رفض / إلغاء</button></div>`;
    return `<tr class="border-t border-line align-top">
      <td class="p-2 whitespace-nowrap font-medium">#${o.order_no}<div class="text-[11px] text-stone font-normal">${new Date(o.created_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}</div></td>
      <td class="p-2">${(o.order_items?.length ? o.order_items : [{ product_name: o.product_name, size: o.size, color: o.color, quantity: o.quantity }]).map(it => `<div class="mb-1">${esc(it.product_name)} <b>× ${it.quantity}</b><div class="text-xs text-stone">${esc([it.size && sizeLabel(it.size), it.color].filter(Boolean).join(' | ') || '—')}</div></div>`).join('')}</td>
      <td class="p-2"><div>${esc(o.customer_name)}</div><a dir="ltr" href="tel:${esc(o.phone)}" class="text-xs underline">${esc(o.phone)}</a><div class="text-xs text-stone">${esc(o.governorate)} - ${esc(o.address)}</div></td>
      <td class="p-2 whitespace-nowrap text-xs">منتجات (${o.quantity} قطعة): ${money(o.subtotal)}<br>شحن: ${money(o.shipping_cost)}<br><b class="text-sm">الإجمالي: ${money(o.total)}</b></td>
      <td class="p-2"><span class="inline-block px-2 py-1 text-xs ${cls}">${lbl}</span>${hold}</td>
      <td class="p-2">${act}</td></tr>`;
  }).join('');
}
$('#oClear').addEventListener('click', async () => {
  if (!confirm('تحذير: هيتم مسح سجل الطلبات بالكامل نهائياً ولا يمكن التراجع. متأكد؟')) return;
  const restore = confirm('هل نرجّع قطع الطلبات "قيد المراجعة" للمخزون؟\n\nموافق = نرجّعها للمخزون\nإلغاء = نسيب المخزون زي ما هو');
  const btn = $('#oClear'); btn.disabled = true; oMsg('جاري المسح...');
  const { data, error } = await sb.rpc('clear_orders', { p_restore_pending: restore });
  btn.disabled = false;
  if (error) { oMsg('تعذر المسح: ' + (error.message || '')); return; }
  toast(`تم مسح ${data?.deleted ?? 0} طلب وبدأ السجل من جديد`);
  await loadOrders(); loadProducts();
});
$('#ordersBtn').addEventListener('click', () => { show('#ordersModal'); loadOrders(); });
$('#oReload').addEventListener('click', loadOrders);
$('#oBody').addEventListener('click', async e => {
  const b = e.target.closest('[data-oact]'); if (!b) return;
  const status = b.dataset.oact;
  if (status === 'cancelled' && !confirm('رفض/إلغاء الطلب؟ هيتم إرجاع القطعة للمخزون.')) return;
  b.disabled = true;
  const { error } = await sb.rpc('set_order_status', { p_order_id: b.dataset.id, p_status: status });
  if (error) { b.disabled = false; return toast(error.message.includes('already_cancelled') ? 'الطلب ملغي بالفعل' : 'تعذر تنفيذ الإجراء'); }
  toast(status === 'approved' ? 'تم قبول الطلب' : 'تم إلغاء الطلب وإرجاع القطع للمخزون');
  await loadOrders(); loadProducts();
});

/* ---------- أسعار الشحن ---------- */
const sMsg = t => ($('#sMsg').textContent = t);
async function openShip() {
  sMsg('جاري التحميل...'); show('#shipModal');
  await loadCheckoutData();
  $('#sList').innerHTML = shipRates.map(r => `<div class="flex items-center gap-2"><span class="flex-1">${esc(r.governorate)}</span>
    <input type="number" min="0" step="1" data-gov="${esc(r.governorate)}" data-ord="${r.sort_order}" value="${r.price}" class="w-24 border border-line px-2 py-1.5 text-left" dir="ltr"><span class="text-xs text-stone">ج.م</span></div>`).join('');
  sMsg('');
}
$('#shipBtn').addEventListener('click', openShip);
$('#sSave').addEventListener('click', async () => {
  const btn = $('#sSave'); btn.disabled = true; sMsg('جاري الحفظ...');
  try {
    const rows = [...document.querySelectorAll('#sList [data-gov]')].map(i => ({ governorate: i.dataset.gov, price: Math.max(0, +i.value || 0), sort_order: +i.dataset.ord || 0, updated_at: new Date().toISOString() }));
    const { error } = await sb.from('shipping_rates').upsert(rows, { onConflict: 'governorate' });
    if (error) throw error;
    await loadCheckoutData(); sMsg('تم الحفظ ✔'); toast('تم حفظ أسعار الشحن');
  } catch (err) { sMsg('حدث خطأ: ' + (err.message || 'تأكد من تسجيل الدخول')); }
  finally { btn.disabled = false; }
});

// مهم: ممنوع استدعاء أي دالة auth جوه الـ callback (بيعمل deadlock ويعلّق تسجيل الدخول) — نستخدم الـ session الممرّرة ونأجّل بـ setTimeout
sb.auth.onAuthStateChange((_event, session) => { setTimeout(() => applyAuth(session), 0); });
