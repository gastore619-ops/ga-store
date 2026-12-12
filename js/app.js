const { SUPABASE_URL, SUPABASE_ANON_KEY, WHATSAPP_NUMBER, STORE_NAME, CURRENCY, SITE_URL } = window.GA;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const FILTERS = [['all', 'الكل'], ['summer', 'صيفي'], ['winter', 'شتوي'], ['best', 'الأكثر مبيعاً']];
const CATS = [['all', 'كل الأقسام'], ['women', 'حريمي'], ['men', 'رجالي'], ['kids', 'أطفال']];
const CAT_LABEL = { women: 'حريمي', men: 'رجالي', kids: 'أطفال' };
const sizeLabel = s => (s === 'ONE' ? 'وان سايز 50–90' : s === '2XL' ? 'XXL' : s);
const price = p => `${Number(p.price).toLocaleString('ar-EG')} ${CURRENCY}`;

const sizeQty = (p, s) => (p.sizes && p.sizes.length) ? Math.max(0, Number(p.size_stock?.[s]) || 0) : Math.max(0, Number(p.stock) || 0);
const needsColor = p => (p.colors || []).length > 0;
const variantQty = (p, size, color) => needsColor(p) ? Math.max(0, Number(p.variant_stock?.[(size || '') + '|' + (color || '')]) || 0) : sizeQty(p, size);
const colorTotal = (p, c) => (needsSize(p) ? p.sizes : ['']).reduce((n, s) => n + variantQty(p, s, c), 0);
const needsSize = p => (p.sizes || []).length > 0;
const soldOut = p => !(Number(p.stock) > 0);
const stockLine = p => soldOut(p) ? '' : `<p class="text-xs ${lowStock(p) ? 'text-red-700' : 'text-stone'} mt-1">المتاح في المخزن: ${Number(p.stock)} ${Number(p.stock) === 1 ? 'قطعة' : 'قطع'}</p>`;
const lowStock = p => Number(p.stock) > 0 && Number(p.stock) < 3;
const imgs = p => (p.images?.length ? p.images : p.image_url ? [p.image_url] : []);
const safeLink = u => { u = (u || '').trim(); return /^(https?:\/\/|#|\/)/i.test(u) ? u : ''; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* سلايدر خفيف: سحب باللمس (scroll-snap) + نقاط + مصغرات + تشغيل تلقائي اختياري */
function makeSlider(root, { auto = 0 } = {}) {
  const track = root.querySelector('[data-track]'); if (!track) return;
  const dots = [...root.querySelectorAll('[data-dot]')], thumbs = [...root.querySelectorAll('[data-thumb]')];
  const n = track.children.length; let i = 0, timer;
  // الصور التانية في السلايدر بتتحمّل أول ما العميل يلمس/يمرّر/يقف بالماوس (توفير كبير في أول تحميل)
  const wake = () => track.querySelectorAll('img[data-src]').forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); });
  ['touchstart', 'pointerdown', 'mouseenter', 'focusin'].forEach(ev => root.addEventListener(ev, wake, { once: true, passive: true }));
  const mark = k => [...dots, ...thumbs].forEach((d, j) => d.setAttribute('aria-current', String(j % n === k)));
  const go = k => { wake(); i = (k + n) % n; track.scrollTo({ left: i * track.clientWidth, behavior: reduced ? 'auto' : 'smooth' }); mark(i); };
  track.addEventListener('scroll', () => { wake(); const k = Math.round(track.scrollLeft / (track.clientWidth || 1)); if (k !== i) { i = k; mark(k); } }, { passive: true });
  [...dots, ...thumbs].forEach((d, j) => d.addEventListener('click', () => go(j % n)));
  mark(0);
  if (auto && n > 1 && !reduced) {
    const stop = () => clearInterval(timer), start = () => { stop(); timer = setInterval(() => go(i + 1), auto); };
    ['touchstart', 'mouseenter'].forEach(ev => root.addEventListener(ev, stop, { passive: true }));
    ['touchend', 'mouseleave'].forEach(ev => root.addEventListener(ev, start, { passive: true }));
    start();
  }
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
let products = [], filter = 'all', cat = 'all', q = '', rating = 0, isAdmin = false, cur = null;
const picks = {}; // product id -> { size, color }

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.opacity = 0), 2400);
}

/* ---------- Tabs / Categories / Search ---------- */
function renderTabs() {
  $('#tabs').innerHTML = FILTERS.map(([k, l]) =>
    `<button role="tab" data-f="${k}" aria-selected="${k === filter}" class="tab py-3.5 whitespace-nowrap">${l}</button>`).join('');
}
function renderCats() {
  $('#cats').innerHTML = CATS.map(([k, l]) =>
    `<button data-c="${k}" aria-pressed="${k === cat}" class="chip whitespace-nowrap">${l}</button>`).join('');
}
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  filter = b.dataset.f; renderTabs(); renderGrid();
  b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
});
$('#cats').addEventListener('click', e => {
  const b = e.target.closest('[data-c]'); if (!b) return;
  cat = b.dataset.c; renderCats(); renderGrid();
});
$('#searchBtn').addEventListener('click', () => {
  const bar = $('#searchBar'); bar.classList.toggle('hidden');
  if (bar.classList.contains('hidden')) { q = ''; $('#q').value = ''; renderGrid(); } else $('#q').focus();
});
$('#q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); renderGrid(); });

/* ---------- Grid ---------- */
function card(p, i) {
  const im = imgs(p), multi = im.length > 1;
  const sizes = (p.sizes || []).map(sizeLabel).join(' · ');
  const eager = i < 2;   // أول كارتين فوق الشاشة: أولوية عالية، الباقي lazy
  const slides = im.length
    ? im.map((u, k) => `<div data-open="${p.id}" class="aspect-[4/5] cursor-pointer"><img ${k ? `data-src="${esc(u)}"` : `src="${esc(u)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}`} alt="${k ? '' : esc(p.name)}" decoding="async" class="w-full h-full object-cover" draggable="false"></div>`).join('')
    : `<div data-open="${p.id}" class="aspect-[4/5]"></div>`;
  return `<article class="card reveal" style="--d:${(i % 4) * 80}ms">
    <div data-slider dir="ltr" class="card-media">
      <div data-track class="track">${slides}</div>
      ${multi ? `<div class="absolute bottom-2 inset-x-0 flex justify-center gap-1 pointer-events-none">${im.map((_, j) => `<span data-dot class="dot" style="width:6px;height:6px"></span>`).join('')}</div>` : ''}
      ${p.is_best_seller ? `<span class="absolute top-2 right-2 bg-ink text-white text-[11px] px-2 py-1 pointer-events-none">الأكثر مبيعاً</span>` : ''}
      ${soldOut(p) ? `<div class="absolute inset-0 bg-white/60 flex items-center justify-center pointer-events-none"><span class="bg-ink text-white text-xs px-3 py-1.5">نفذت الكمية</span></div>` : lowStock(p) ? `<span class="absolute bottom-2 right-2 bg-white text-red-700 text-[11px] px-2 py-1 border border-red-200 pointer-events-none">باقي ${p.stock} ${p.stock === 1 ? 'قطعة' : 'قطع'} فقط!</span>` : ''}
    </div>
    <button data-open="${p.id}" class="block w-full text-right p-4">
      <h3 class="text-sm font-semibold uppercase tracking-wider">${esc(p.name)}</h3>
      <p class="text-sm text-stone mt-1 tracking-wide">${price(p)}</p>
      <div class="flex flex-wrap gap-1 mt-1.5">${(p.sizes || []).map(s => `<span class="text-[11px] border border-line px-1.5 py-0.5 ${sizeQty(p, s) > 0 ? 'text-stone' : 'text-stone/60 line-through opacity-60'}">${esc(sizeLabel(s))}</span>`).join('')}</div>
      ${needsColor(p) ? `<div class="flex flex-wrap gap-x-2 gap-y-0.5 mt-1.5">${p.colors.map(c => `<span class="text-[11px] ${colorTotal(p, c) > 0 ? 'text-stone' : 'text-stone/60 line-through opacity-60'}">${esc(c)}</span>`).join('')}</div>` : ''}
      ${soldOut(p) ? '<p class="text-xs text-red-700 mt-1">نفذت الكمية / Out of Stock</p>' : stockLine(p)}
    </button>
    ${isAdmin ? `<p class="text-xs text-stone px-4">المخزون: ${Number(p.stock) || 0}${needsSize(p) ? ' (' + p.sizes.map(s => sizeLabel(s) + ':' + sizeQty(p, s)).join(' · ') + ')' : ''}</p><div class="flex gap-1.5 mt-1 px-4 pb-4 text-xs">
      <button data-adm="best" data-id="${p.id}" class="flex-1 border border-line py-1.5 ${p.is_best_seller ? 'bg-ink text-white' : ''}">الأكثر مبيعاً</button>
      <button data-adm="edit" data-id="${p.id}" class="flex-1 border border-line py-1.5">تعديل</button>
      <button data-adm="del" data-id="${p.id}" class="flex-1 border border-line py-1.5 text-red-700">حذف</button></div>` : ''}
  </article>`;
}
// Staggered scroll-reveal (+ على الأجهزة اللي فيها ماوس: نحمّل الصورة التانية قبل الـ hover عشان الـ crossfade يبقى فوري)
const FINE_POINTER = matchMedia('(hover:hover) and (pointer:fine)').matches;
const revealIO = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    const el = en.target; el.classList.add('in'); revealIO.unobserve(el);
    if (FINE_POINTER) el.querySelectorAll('img[data-src]').forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); });
  });
}, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' }) : null;
function observeReveal() { document.querySelectorAll('.reveal:not(.in)').forEach(el => (revealIO ? revealIO.observe(el) : el.classList.add('in'))); }

function renderGrid() {
  const list = products.filter(p =>
    (filter === 'all' ? true : filter === 'best' ? p.is_best_seller : p.season === filter) &&
    (cat === 'all' || p.category === cat) &&
    (!q || p.name.toLowerCase().includes(q)));
  $('#grid').innerHTML = list.map(card).join('');
  document.querySelectorAll('#grid [data-slider]').forEach(r => makeSlider(r));
  $('#empty').classList.toggle('hidden', list.length > 0);
  $('#countLbl').textContent = list.length ? `${list.length} ${list.length === 1 ? 'item' : 'items'}` : '';
  observeReveal();
}
$('#grid').addEventListener('click', e => {
  const b = e.target.closest('[data-open]'); if (b) openProduct(b.dataset.open);
});

/* ---------- Product detail + fixed order bar ---------- */
function renderDetail() {
  const p = products.find(x => x.id === cur); if (!p) return;
  const pick = picks[p.id] = picks[p.id] || {};
  if (pick.size && (needsColor(p) ? (pick.color ? variantQty(p, pick.size, pick.color) : sizeQty(p, pick.size)) : sizeQty(p, pick.size)) <= 0) pick.size = undefined;
  if (pick.color && needsColor(p) && (pick.size || !needsSize(p)) && variantQty(p, pick.size, pick.color) <= 0) pick.color = undefined;
  syncOrderBtn(p);
  const sizes = (p.sizes || []).map(s => {
    const out = (needsColor(p) && pick.color ? variantQty(p, s, pick.color) : sizeQty(p, s)) <= 0;
    return `<button class="chip" data-size="${esc(s)}" aria-pressed="${pick.size === s}" ${out ? 'disabled' : ''}>${esc(sizeLabel(s))}${out ? ' <span class="text-[10px]">· غير متاح</span>' : ''}</button>`;
  }).join('');
  const colors = (p.colors || []).map(c => {
    const out = (pick.size ? variantQty(p, pick.size, c) : colorTotal(p, c)) <= 0;
    return `<button class="chip" data-color="${esc(c)}" aria-pressed="${pick.color === c}" ${out ? 'disabled' : ''}>${esc(c)}${out ? ' <span class="text-[10px]">· غير متاح</span>' : ''}</button>`;
  }).join('');
  // الكمية (حد أقصى = المتاح من المقاس المختار بعد خصم اللي في العربة)
  let qtyHtml = '';
  if (!soldOut(p)) {
    if ((needsSize(p) && !pick.size) || (needsColor(p) && !pick.color)) qtyHtml = `<p class="mt-5 text-xs text-stone">اختار ${[needsSize(p) && !pick.size ? 'المقاس' : '', needsColor(p) && !pick.color ? 'اللون' : ''].filter(Boolean).join(' و')} عشان تحدد الكمية</p>`;
    else {
      const total = variantQty(p, pick.size, pick.color), max = availFor(p, pick.size, pick.color), inC = total - max;
      pick.qty = Math.max(1, Math.min(pick.qty || 1, Math.max(1, max)));
      qtyHtml = max < 1
        ? `<p class="mt-5 text-sm text-red-700">وصلت للحد الأقصى المتاح من هذا الاختيار في العربة (${inC})</p>`
        : `<p class="mt-5 mb-2 text-sm font-medium">الكمية</p>
           <div class="flex items-center gap-3"><div class="flex items-center border border-line" dir="ltr">
             <button type="button" data-qty="-1" aria-label="تقليل" class="w-10 h-10 text-lg ${pick.qty <= 1 ? 'opacity-30' : ''}" ${pick.qty <= 1 ? 'disabled' : ''}>−</button>
             <span class="w-10 text-center font-medium">${pick.qty}</span>
             <button type="button" data-qty="1" aria-label="زيادة" class="w-10 h-10 text-lg ${pick.qty >= max ? 'opacity-30' : ''}" ${pick.qty >= max ? 'disabled' : ''}>+</button></div>
             <span class="text-xs ${total < 3 ? 'text-red-700' : 'text-stone'}">المتاح من هذا الاختيار: ${total} ${total === 1 ? 'قطعة' : 'قطع'}${inC ? ` (في العربة ${inC})` : ''}</span></div>`;
    }
  }
  $('#dBody').innerHTML = `
    ${p.category ? `<p class="text-xs text-stone mb-1">${CAT_LABEL[p.category]}</p>` : ''}
    <h2 class="text-xl font-medium">${esc(p.name)}</h2>
    <p class="mt-1 text-lg">${price(p)}</p>
    ${soldOut(p) ? '<p class="mt-3 text-sm text-red-700">نفذت الكمية / Out of Stock</p>' : `<p class="mt-3 text-sm ${lowStock(p) ? 'text-red-700' : 'text-stone'}">المتاح في المخزن: ${Number(p.stock)} ${Number(p.stock) === 1 ? 'قطعة' : 'قطع'}${lowStock(p) ? ' — باقي ' + p.stock + ' فقط!' : ''}</p>`}
    ${p.description ? `<p class="mt-4 text-sm leading-7 text-stone">${esc(p.description)}</p>` : ''}
    ${needsSize(p) ? `<p class="mt-6 mb-2 text-sm font-medium">المقاس <span class="text-red-700">*</span></p><div class="flex flex-wrap gap-2">${sizes}</div>` : ''}
    ${colors ? `<p class="mt-5 mb-2 text-sm font-medium">اللون <span class="text-red-700">*</span></p><div class="flex flex-wrap gap-2">${colors}</div>` : ''}
    ${qtyHtml}`;
}
function syncOrderBtn(p) {
  const out = soldOut(p);
  [['#dAdd', 'أضف إلى العربة'], ['#dOrder', 'طلب الآن']].forEach(([id, txt]) => {
    const b = $(id); b.disabled = out; b.textContent = out ? 'نفذت الكمية' : txt;
    b.classList.toggle('opacity-50', out); b.classList.toggle('cursor-not-allowed', out);
  });
}
function renderGallery(p) {
  const list = imgs(p), g = $('#dGallery');
  if (!list.length) { g.innerHTML = '<div class="bg-soft aspect-[3/4]"></div>'; return; }
  const multi = list.length > 1;
  g.innerHTML = `<div dir="ltr" class="relative">
      <div data-track class="track bg-soft">${list.map(u => `<div class="aspect-[3/4]"><img src="${esc(u)}" alt="${esc(p.name)}" class="w-full h-full object-cover" draggable="false"></div>`).join('')}</div>
      ${multi ? `<div class="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">${list.map((_, j) => `<button data-dot aria-label="صورة ${j + 1}" class="dot"></button>`).join('')}</div>` : ''}
    </div>
    ${multi ? `<div dir="ltr" class="hidden md:flex gap-2 mt-3">${list.map(u => `<button data-thumb class="thumb w-16 aspect-[3/4] bg-soft overflow-hidden"><img src="${esc(u)}" alt="" class="w-full h-full object-cover"></button>`).join('')}</div>` : ''}`;
  makeSlider(g);
}
const BASE_TITLE = document.title;
function openProduct(id) {
  if (!products.some(p => p.id === id)) return;
  cur = id; picks[id] = picks[id] || {}; renderDetail(); renderGallery(products.find(p => p.id === id));
  $('#detail').scrollTop = 0; $('#detail').classList.add('open');
  document.body.style.overflow = 'hidden';
  history.replaceState(null, '', '/' + id);
  document.title = products.find(p => p.id === id).name + ' | G.A Store';
}
function closeProduct() {
  cur = null; $('#detail').classList.remove('open'); document.body.style.overflow = '';
  history.replaceState(null, '', '/');
  document.title = BASE_TITLE;
}
$('#dClose').addEventListener('click', closeProduct);
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#checkoutModal').classList.contains('hidden')) closeCheckout(); else if ($('#cartDrawer').classList.contains('open')) closeCart(); else if (cur) closeProduct(); });
$('#dBody').addEventListener('click', e => {
  const s = e.target.closest('[data-size]'), c = e.target.closest('[data-color]'), m = e.target.closest('[data-qty]');
  if (!cur) return;
  if (s) { if (s.disabled) return; picks[cur].size = s.dataset.size; picks[cur].qty = 1; }
  else if (c) { if (c.disabled) return; picks[cur].color = c.dataset.color; picks[cur].qty = 1; }
  else if (m) { if (m.disabled) return; picks[cur].qty = (picks[cur].qty || 1) + (+m.dataset.qty); }
  else return;
  renderDetail();
});

/* ---------- عربة التسوق ---------- */
const CART_KEY = 'ga_cart_v1';
const egp = n => `${Number(n).toLocaleString('en-US')} EGP`;
let cart = [];
try { cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]').filter(l => l && l.pid && l.qty > 0); } catch { cart = []; }
const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} };
const prodOf = id => products.find(x => x.id === id);
const lineKey = l => [l.pid, l.size || '', l.color || ''].join('|');
const inCart = (pid, size, color) => cart.filter(l => l.pid === pid && (l.size || '') === (size || '') && (l.color || '') === (color || '')).reduce((n, l) => n + l.qty, 0);
const availFor = (p, size, color) => Math.max(0, variantQty(p, size, color) - inCart(p.id, size, color));
const cartPieces = () => cart.reduce((n, l) => n + l.qty, 0);
const cartSubtotal = () => cart.reduce((n, l) => { const p = prodOf(l.pid); return n + (p ? Number(p.price) * l.qty : 0); }, 0);

// تظبيط العربة حسب المخزون الحالي (حذف اللي خلص وتقليل الكميات الزايدة)
function normalizeCart() {
  if (!products.length) return;
  const used = {}; let changed = false;
  cart = cart.filter(l => {
    const p = prodOf(l.pid);
    if (!p || (needsSize(p) && !(p.sizes || []).includes(l.size)) || (needsColor(p) && !(p.colors || []).includes(l.color))) { changed = true; return false; }
    const k = l.pid + '|' + (l.size || '') + '|' + (l.color || ''), left = variantQty(p, l.size, l.color) - (used[k] || 0);
    if (left <= 0) { changed = true; return false; }
    if (l.qty > left) { l.qty = left; changed = true; }
    used[k] = (used[k] || 0) + l.qty; return true;
  });
  if (changed) { saveCart(); toast('تم تحديث العربة حسب المتاح في المخزون'); }
}
function readPick(p) {
  const k = picks[p.id] || {};
  if (needsSize(p) && !k.size) { toast('اختار المقاس أولاً'); return null; }
  if ((p.colors || []).length && !k.color) { toast('اختار اللون أولاً'); return null; }
  const max = availFor(p, k.size, k.color);
  if (max < 1) { toast('الكمية المتاحة من هذا الاختيار موجودة بالكامل في العربة'); return null; }
  return { pid: p.id, size: k.size || '', color: k.color || '', qty: Math.min(Math.max(1, k.qty || 1), max) };
}
function addToCart(line) {
  const ex = cart.find(l => lineKey(l) === lineKey(line));
  if (ex) ex.qty += line.qty; else cart.push({ ...line });
  saveCart(); renderCart();
}
function renderCart() {
  const n = cartPieces(), b = $('#cartBadge');
  b.textContent = n > 99 ? '99+' : n; b.classList.toggle('hidden', !n);
  if (n > (renderCart.prev || 0)) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  renderCart.prev = n;
  $('#cartCount').textContent = n ? `(${n} ${n === 1 ? 'قطعة' : 'قطع'})` : '';
  $('#cartFoot').classList.toggle('hidden', !n);
  $('#cartSub').textContent = egp(cartSubtotal());
  $('#cartBody').innerHTML = n ? cart.map((l, i) => {
    const p = prodOf(l.pid); if (!p) return '';
    const im = imgs(p)[0], max = variantQty(p, l.size, l.color), variant = [l.size ? sizeLabel(l.size) : '', l.color].filter(Boolean).join(' | ');
    const canPlus = availFor(p, l.size, l.color) > 0;
    return `<div class="flex gap-3">
      ${im ? `<img src="${esc(im)}" alt="" class="w-16 h-20 object-cover bg-soft shrink-0">` : '<div class="w-16 h-20 bg-soft shrink-0"></div>'}
      <div class="flex-1 min-w-0">
        <p class="truncate">${esc(p.name)}</p>
        <p class="text-xs text-stone mt-0.5">${variant ? 'المقاس/اللون: ' + esc(variant) : ''}</p>
        <p class="mt-0.5">${egp(p.price)} <span class="text-xs text-stone">للقطعة</span></p>
        <div class="flex items-center justify-between mt-2">
          <div class="flex items-center border border-line" dir="ltr">
            <button data-cq="-1" data-i="${i}" aria-label="تقليل" class="w-8 h-8 ${l.qty <= 1 ? 'opacity-30' : ''}" ${l.qty <= 1 ? 'disabled' : ''}>−</button>
            <span class="w-8 text-center">${l.qty}</span>
            <button data-cq="1" data-i="${i}" aria-label="زيادة" class="w-8 h-8 ${canPlus ? '' : 'opacity-30'}" ${canPlus ? '' : 'disabled'}>+</button>
          </div>
          <button data-crm="${i}" class="text-xs text-red-700 underline">حذف</button>
        </div>
        <p class="text-xs text-stone mt-1">${l.qty >= max ? 'وصلت للحد الأقصى المتاح' : `الإجمالي: ${egp(Number(p.price) * l.qty)}`}</p>
      </div></div>`;
  }).join('') : '<p class="text-center text-stone py-16">العربة فاضية</p>';
}
function openCart() { renderCart(); $('#cartOverlay').classList.add('open'); $('#cartDrawer').classList.add('open'); $('#cartDrawer').setAttribute('aria-hidden', 'false'); }
function closeCart() { $('#cartOverlay').classList.remove('open'); $('#cartDrawer').classList.remove('open'); $('#cartDrawer').setAttribute('aria-hidden', 'true'); }
$('#cartBtn').addEventListener('click', openCart);
$('#cartClose').addEventListener('click', closeCart);
$('#cartOverlay').addEventListener('click', closeCart);
$('#cartBody').addEventListener('click', e => {
  const q = e.target.closest('[data-cq]'), r = e.target.closest('[data-crm]');
  if (q) {
    const l = cart[+q.dataset.i], p = l && prodOf(l.pid); if (!l || !p) return;
    const d = +q.dataset.cq;
    if (d > 0 && availFor(p, l.size, l.color) < 1) return;
    l.qty = Math.max(1, l.qty + d);
  } else if (r) cart.splice(+r.dataset.crm, 1); else return;
  saveCart(); renderCart();
});
$('#cartCheckout').addEventListener('click', openCheckout);
$('#dAdd').addEventListener('click', () => {
  const p = products.find(x => x.id === cur); if (!p || soldOut(p)) return;
  const line = readPick(p); if (!line) return;
  addToCart(line); picks[p.id].qty = 1; closeProduct(); openCart(); toast('تمت الإضافة للعربة ✔');
});
$('#dOrder').addEventListener('click', () => {
  const p = products.find(x => x.id === cur); if (!p || soldOut(p)) return;
  const line = readPick(p); if (!line) return;
  addToCart(line); picks[p.id].qty = 1; closeProduct(); openCheckout();
});

/* ---------- Checkout (من العربة) + شحن ثابت + validation + Supabase + WhatsApp ---------- */
const toLatinDigits = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const PHONE_RE = /^01[0-9]{9}$/;
const CO_FIELDS = ['coName', 'coPhone', 'coGov', 'coAddr'];
let coBusy = false, shipRates = [];
const rateOf = gov => shipRates.find(r => r.governorate === gov);

async function loadCheckoutData() {
  const r = await sb.from('shipping_rates').select('*').order('sort_order');
  if (r.data) shipRates = r.data.map(x => ({ ...x, price: Number(x.price) }));
  fillGovs();
}
function fillGovs() {
  const sel = $('#coGov'); if (!sel || !shipRates.length) return;
  const keep = sel.value;
  sel.innerHTML = '<option value="">اختار المحافظة</option>' + shipRates.map(r => `<option value="${esc(r.governorate)}">${esc(r.governorate)}</option>`).join('');
  sel.value = shipRates.some(r => r.governorate === keep) ? keep : '';
}
function renderSummary() {
  $('#coSummary').innerHTML = cart.map(l => {
    const p = prodOf(l.pid); if (!p) return '';
    const im = imgs(p)[0], variant = [l.size ? sizeLabel(l.size) : '', l.color].filter(Boolean).join(' | ');
    return `<div class="flex gap-3 items-center">${im ? `<img src="${esc(im)}" alt="" class="w-12 h-[60px] object-cover bg-soft">` : ''}
      <div class="flex-1 min-w-0"><p class="truncate">${esc(p.name)}</p><p class="text-xs text-stone">${esc(variant)}${variant ? ' · ' : ''}× ${l.qty}</p></div>
      <span class="text-xs whitespace-nowrap">${egp(Number(p.price) * l.qty)}</span></div>`;
  }).join('') + '<button type="button" id="coEdit" class="text-xs underline text-stone">تعديل العربة</button>';
  $('#coEdit').addEventListener('click', () => { closeCheckout(); openCart(); });
}
function updateTotals() {
  const gov = $('#coGov').value, r = gov ? rateOf(gov) : null, sub = cartSubtotal(), n = cartPieces();
  $('#tSubLbl').textContent = `مجموع المنتجات (${n} ${n === 1 ? 'قطعة' : 'قطع'})`;
  $('#tSub').textContent = egp(sub);
  $('#tShipLbl').textContent = gov ? `مصاريف الشحن (${gov}) — مرة واحدة للطلب` : 'مصاريف الشحن (مرة واحدة للطلب)';
  $('#tShip').textContent = r ? egp(r.price) : 'اختار المحافظة';
  $('#tTotal').textContent = egp(sub + (r ? r.price : 0));
}
function setErr(id, msg) {
  const el = document.querySelector(`[data-err="${id}"]`), f = document.getElementById(id);
  if (el) el.textContent = msg || '';
  if (f) f.classList.toggle('bad', !!msg);
}
function clearErrs() { CO_FIELDS.forEach(id => setErr(id, '')); $('#coMsg').textContent = ''; }

/* ---------- Captcha (Cloudflare Turnstile) ---------- */
const TS_KEY = (window.GA && window.GA.TURNSTILE_SITE_KEY) || '';
let tsWidget = null, tsToken = '', tsScript = null, tsFailed = false;
function loadTurnstile() {
  if (tsScript) return tsScript;
  tsScript = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
    s.onload = () => res(window.turnstile); s.onerror = () => { tsScript = null; tsFailed = true; rej(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return tsScript;
}
async function mountCaptcha() {
  if (!TS_KEY) return;
  const say = t => { $('#coMsg').textContent = t; };
  try {
    const ts = await loadTurnstile();
    if (tsWidget !== null) { ts.reset(tsWidget); tsToken = ''; return; }
    tsWidget = ts.render('#coCaptcha', {
      sitekey: TS_KEY, appearance: 'always', size: 'flexible', language: 'ar',
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      callback: t => { tsToken = t; if ($('#coMsg').textContent.startsWith('تعذر')) say(''); },
      'expired-callback': () => { tsToken = ''; },
      'error-callback': code => { tsToken = ''; say(`تعذر تشغيل التحقق الأمني (كود ${code || '؟'}) — حدّث الصفحة وحاول تاني`); return true; },
      'timeout-callback': () => { tsToken = ''; }
    });
  } catch { say('تعذر تحميل التحقق الأمني — عطّل مانع الإعلانات أو تأكد من الإنترنت وحدّث الصفحة'); }
}
function resetCaptcha() { tsToken = ''; try { if (tsWidget !== null && window.turnstile) window.turnstile.reset(tsWidget); } catch {} }
// بيبدّل التوكن بتصريح موقّع من السيرفر (null = الكابتشا مش مفعّلة على السيرفر)
async function getCaptchaPass() {
  if (!TS_KEY || !tsToken) return null;
  // أي فشل هنا مش بيوقف العميل بنفسه — قاعدة البيانات هي اللي بتقرر (لو الكابتشا مفعّلة بترفض الطلب)
  try {
    const r = await fetch('/api/captcha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: tsToken }) });
    if (!r.ok) return null;
    return (await r.json()).pass || null;
  } catch { return null; }
}

function openCheckout() {
  normalizeCart();
  if (!cart.length) return toast('العربة فاضية');
  closeCart(); clearErrs(); renderSummary(); updateTotals();
  $('#coSubmit').disabled = false; coBusy = false;
  $('#checkoutModal').classList.remove('hidden');
  mountCaptcha();
  Promise.all([loadCheckoutData(), loadProducts()]).then(() => {
    normalizeCart(); renderCart();
    if (!cart.length) { closeCheckout(); return; }
    renderSummary(); updateTotals();
  });
}
function closeCheckout() { $('#checkoutModal').classList.add('hidden'); }

function validateCheckout() {
  clearErrs();
  const v = { name: $('#coName').value.trim(), phone: toLatinDigits($('#coPhone').value).replace(/\s|-/g, ''), gov: $('#coGov').value, addr: $('#coAddr').value.trim() };
  let first = null; const bad = (id, msg) => { setErr(id, msg); first = first || id; };
  if (!v.name) bad('coName', 'من فضلك اكتب الاسم بالكامل');
  else if (v.name.length < 3) bad('coName', 'الاسم قصير جداً');
  if (!v.phone) bad('coPhone', 'من فضلك اكتب رقم التليفون');
  else if (!PHONE_RE.test(v.phone)) bad('coPhone', 'رقم التليفون لازم يكون 11 رقم ويبدأ بـ 01');
  if (!v.gov) bad('coGov', 'من فضلك اختار المحافظة');
  else if (!rateOf(v.gov)) bad('coGov', 'سعر الشحن لهذه المحافظة غير متاح حالياً');
  if (!v.addr) bad('coAddr', 'من فضلك اكتب العنوان بالتفصيل');
  else if (v.addr.length < 5) bad('coAddr', 'العنوان قصير، اكتب المنطقة والشارع ورقم العمارة');
  if (first) { document.getElementById(first).scrollIntoView({ block: 'center', behavior: 'smooth' }); $('#coMsg').textContent = 'من فضلك أكمل البيانات المطلوبة المعلّمة بالأحمر'; return null; }
  return v;
}

function whatsappText(v, o, lines) {
  const base = (SITE_URL || location.origin).replace(/\/$/, '');
  const list = o.items.map((it, i) => {
    const variant = [it.size ? sizeLabel(it.size) : '', it.color || ''].filter(Boolean).join(' | ');
    return `${i + 1}) ${it.name}${variant ? ` (${variant})` : ''}\n   الكمية: ${it.qty} × ${egp(it.unit_price)} = ${egp(it.line_total)}${lines[i] ? `\n   ${base}/${lines[i].pid}` : ''}`;
  });
  return [
    `طلب جديد من متجر ${STORE_NAME} 🛍️${o.order_no ? ` (طلب رقم ${o.order_no})` : ''}`, '',
    '🛒 المنتجات:', ...list, '',
    'بيانات العميل:',
    `الاسم: ${v.name}`,
    `التليفون: ${v.phone}`,
    `العنوان: ${v.gov} - ${v.addr}`, '',
    'تفاصيل الحساب:',
    `عدد القطع: ${o.pieces}`,
    `المجموع الفرعي: ${egp(o.subtotal)}`,
    `مصاريف الشحن (${v.gov}): ${egp(o.shipping_cost)}`,
    `💰 الإجمالي النهائي: ${egp(o.total)}`
  ].join('\n');
}

$('#coClose').addEventListener('click', closeCheckout);
$('#checkoutModal').addEventListener('click', e => { if (e.target.id === 'checkoutModal') closeCheckout(); });
CO_FIELDS.forEach(id => { const f = document.getElementById(id); f.addEventListener('input', () => setErr(id, '')); f.addEventListener('change', () => setErr(id, '')); });
$('#coGov').addEventListener('change', updateTotals);
$('#coForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (coBusy) return;
  if ($('#coWebsite').value) { closeCheckout(); toast('تم تسجيل طلبك ✔'); return; }   // honeypot: بوت
  normalizeCart(); if (!cart.length) return closeCheckout();
  const v = validateCheckout(); if (!v) return;
  if (TS_KEY && !tsToken && !tsFailed) { $('#coMsg').textContent = 'استنى ثواني لحد ما يخلص التحقق الأمني وبعدين اضغط تاني. لو مش بيظهر، عطّل مانع الإعلانات وحدّث الصفحة'; return; }
  const btn = $('#coSubmit'), label = btn.textContent, lines = cart.map(l => ({ ...l }));
  coBusy = true; btn.disabled = true; btn.textContent = 'جاري تسجيل الطلب...'; $('#coMsg').textContent = '';
  const pass = await getCaptchaPass();
  // 1) خصم المخزون لكل مقاس + تسجيل الأوردر (عملية واحدة ذرّية في Supabase)
  const { data, error } = await sb.rpc('place_cart_order', {
    p_name: v.name, p_phone: v.phone, p_gov: v.gov, p_address: v.addr, p_url: (SITE_URL || location.origin), p_pass: pass,
    p_items: lines.map(l => ({ product_id: l.pid, size: l.size || null, color: l.color || null, qty: l.qty }))
  });
  coBusy = false; btn.disabled = false; btn.textContent = label; resetCaptcha();
  if (error) {
    const m = error.message || '', part = m.split('|');
    if (m.includes('captcha_failed')) { $('#coMsg').textContent = passMissing ? 'إعدادات التحقق الأمني ناقصة على السيرفر (كود 503) — بلّغ الإدارة' : 'فشل التحقق الأمني (التصريح مرفوض)، حدّث الصفحة وحاول تاني'; return; }
    const vt = (s, c) => [s ? 'مقاس ' + sizeLabel(s) : '', c ? 'لون ' + c : ''].filter(Boolean).join(' ');
    if (m.includes('insufficient_stock')) $('#coMsg').textContent = `المتاح من "${part[2]}" ${vt(part[3], part[4])} هو ${part[1]} فقط، قلّل الكمية`;
    else if (m.includes('out_of_stock')) $('#coMsg').textContent = `للأسف نفذت كمية "${part[1]}" ${vt(part[2], part[3])}`;
    else if (m.includes('rate_limited')) { $('#coMsg').textContent = 'عدد الطلبات من رقمك أو جهازك كتير مؤقتاً، حاول تاني بعد ساعة أو كلّمنا على الواتساب'; return; }
    else if (m.includes('too_many_pending')) { $('#coMsg').textContent = 'عندك 3 طلبات قيد المراجعة بالفعل، استنى لحد ما نراجعها'; return; }
    else if (m.includes('governorate_not_supported')) $('#coMsg').textContent = 'الشحن لهذه المحافظة غير متاح حالياً';
    else { $('#coMsg').textContent = 'تعذر تسجيل الطلب، تأكد من الإنترنت وحاول تاني'; return; }
    await loadProducts(); normalizeCart(); renderCart(); renderSummary(); updateTotals(); return;
  }
  // 2) فتح الواتساب بالرسالة المجمّعة (الأرقام الرسمية من السيرفر)
  const text = whatsappText(v, data, lines);
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  cart = []; saveCart(); renderCart();
  closeCheckout(); $('#coForm').reset(); toast('تم تسجيل طلبك ✔');
  loadProducts().then(() => { if (cur) renderDetail(); });
  const w = window.open(url, '_blank');
  if (!w) location.href = url;
});

async function loadProducts() {
  const { data, error } = await sb.from('products').select('*').order('created_at', { ascending: false });
  if (error) { toast('تعذر تحميل المنتجات'); return; }
  products = data; normalizeCart(); renderGrid(); renderCart();
  if (cur) { renderDetail(); }
  else { const m = location.pathname.match(UUID_RE); if (m) openProduct(m[0]); else if (location.hash.startsWith('#p-')) openProduct(location.hash.slice(3)); }
}

/* ---------- Banners ---------- */
let banners = [];
async function loadBanners() {
  const { data } = await sb.from('banners').select('*').eq('is_active', true)
    .order('sort_order', { ascending: true }).order('created_at', { ascending: false });
  banners = data || []; renderBanner();
}
function renderBanner() {
  const el = $('#banner');
  if (!banners.length) return;                      // الهيرو الافتراضي (مكتوب في الـ HTML) يفضل زي ما هو
  const sig = JSON.stringify(banners.map(b => [b.id, b.image_url, b.title, b.link_url]));
  if (renderBanner.sig === sig) return; renderBanner.sig = sig;      // نفس البيانات: ما نعيدش الرسم (عشان الأنيميشن ما يتكررش)
  const slide = (b, k) => {
    const link = safeLink(b.link_url);
    const img = `<img ${k ? `data-src="${esc(b.image_url)}"` : `src="${esc(b.image_url)}" fetchpriority="high"`} alt="${esc(b.title || 'G.A Store')}" decoding="async" class="absolute inset-0 w-full h-full object-cover" draggable="false">`;
    const cap = b.title ? `<p dir="rtl" class="absolute bottom-4 inset-x-4 text-xs md:text-sm tracking-[.16em] uppercase text-center text-white/80">${esc(b.title)}</p>` : '';
    const cls = 'relative block h-[68svh] md:h-[82vh] bg-soft overflow-hidden';
    const inner = `${img}<div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"></div>${cap}`;
    return link ? `<a href="${esc(link)}" class="${cls}">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
  };
  el.innerHTML = `<div dir="ltr" class="relative">
    <div data-track class="track">${banners.map(slide).join('')}</div>
    <div class="hero-over absolute inset-0 pointer-events-none flex items-end md:items-center text-white">
      <div class="max-w-6xl mx-auto w-full px-4 pb-16 md:pb-0">
        <p class="eyebrow hero-line" style="--i:0;color:rgba(255,255,255,.7)">New Drop · 2026</p>
        <h1 class="display hero-title hero-line mt-3" style="--i:1">G.A<br>Store</h1>
        <a href="#catalog" class="cta hero-line btn-spring mt-8 pointer-events-auto" style="--i:2">Shop the drop <span aria-hidden="true">→</span></a>
      </div>
    </div>
    ${banners.length > 1 ? `<div class="absolute bottom-5 inset-x-0 flex justify-center gap-1.5">${banners.map((_, j) => `<button data-dot aria-label="بانر ${j + 1}" class="dot"></button>`).join('')}</div>` : ''}
  </div>`;
  makeSlider(el, { auto: 5500 });
}
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#p-')) openProduct(location.hash.slice(3));
});

/* ---------- Reviews ---------- */
const stars = n => [1, 2, 3, 4, 5].map(i => `<span class="star ${i <= n ? 'on' : ''}">★</span>`).join('');
const reviewCard = r => `<div class="bg-white p-4 border border-line"><div class="text-sm">${stars(r.rating)}</div>
  <p class="text-sm mt-2 leading-6">${esc(r.comment)}</p><p class="text-xs text-stone mt-3">${esc(r.customer_name)}</p></div>`;
function renderRatingInput() {
  $('#rStars').innerHTML = [1, 2, 3, 4, 5].map(i =>
    `<button type="button" role="radio" aria-checked="${i === rating}" aria-label="${i}" data-r="${i}" class="star ${i <= rating ? 'on' : ''}">★</button>`).join('');
}
$('#rStars').addEventListener('click', e => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  rating = +b.dataset.r; renderRatingInput();
});
async function loadReviews() {
  const { data } = await sb.from('reviews').select('*').order('created_at', { ascending: false }).limit(20);
  $('#reviewList').innerHTML = data?.length ? data.map(reviewCard).join('') : '<p class="text-stone text-sm">كن أول من يشاركنا رأيه.</p>';
}
$('#rSend').addEventListener('click', async () => {
  const customer_name = $('#rName').value.trim(), comment = $('#rText').value.trim();
  if (!customer_name || !comment || !rating) return toast('اكتب اسمك ورأيك واختار التقييم');
  const { error } = await sb.from('reviews').insert({ customer_name, comment, rating });
  if (error) return toast('تعذر إرسال التقييم، حاول تاني');
  $('#rName').value = $('#rText').value = ''; rating = 0; renderRatingInput();
  toast('شكراً لتقييمك'); loadReviews();
});

/* ---------- الوضع الفاتح / الغامق ---------- */
const THEME_ICON = {
  light: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
  dark: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
};
function applyTheme(t, save) {
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === 'dark' ? '#0b0b0c' : '#ffffff';
  const b = $('#themeBtn'); if (b) { b.innerHTML = THEME_ICON[t]; b.setAttribute('aria-label', t === 'dark' ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الغامق'); }
  if (save) { try { localStorage.setItem('ga_theme', t); } catch {} }
}
applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
$('#themeBtn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));

/* ---------- Init ---------- */
renderTabs(); renderCats(); renderRatingInput(); renderCart();
// إخفاء السبلاش (مرة واحدة) — مع شبكة أمان: بعد 2.5 ثانية بحد أقصى مهما حصل
function hideSplash() {
  const s = document.getElementById('splash'); if (!s || s.dataset.done) return;
  s.dataset.done = '1'; s.style.opacity = 0; s.style.pointerEvents = 'none';
  setTimeout(() => { s.classList.add('hidden'); s.style.display = 'none'; s.remove(); }, 500);
}
setTimeout(hideSplash, 2500);
// المنتجات اللي السيرفر جهّزها مع الصفحة (بتتعرض فوراً، وبعدها بنجيب النسخة الحيّة من Supabase)
if (Array.isArray(window.__PRODUCTS__) && window.__PRODUCTS__.length) { products = window.__PRODUCTS__; normalizeCart(); renderGrid(); renderCart(); hideSplash(); }
if (Array.isArray(window.__BANNERS__) && window.__BANNERS__.length) { banners = window.__BANNERS__; renderBanner(); }
observeReveal();
Promise.all([loadProducts(), loadReviews(), loadBanners(), loadCheckoutData()]).catch(() => {}).finally(hideSplash);

/* ---------- Service Worker: تحديث تلقائي آمن ---------- */
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return; // أول تثبيت: لا تعيد التحميل. وبعدها مرة واحدة فقط (بدون loop)
    reloaded = true; location.reload();
  });
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    window.addEventListener('pageshow', e => { if (e.persisted) reg.update().catch(() => {}); });
  }).catch(() => {});
}
