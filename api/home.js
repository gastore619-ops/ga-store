// الصفحة الرئيسية: بنحقن قائمة المنتجات جاهزة في الـ HTML (للـ SEO وللسرعة)
// + بيانات منظّمة ItemList + المنتجات كـ window.__PRODUCTS__ عشان الواجهة تعرضها فوراً.
// لو Supabase وقع بنرجّع الصفحة العادية من غير منتجات (مفيش كسر).
const { SITE, esc, sbGet } = require('./_lib');

function render(html, rows, banners = []) {
  const card = p => {
    const im = (Array.isArray(p.images) && p.images[0]) || p.image_url || '';
    const out = !(Number(p.stock) > 0);
    return `<article><a href="/${esc(p.id)}">${im ? `<img src="${esc(im)}" alt="${esc(p.name)}" loading="lazy">` : ''}<h3>${esc(p.name)}</h3><p>${esc(Number(p.price))} ج.م${out ? ' — نفذت الكمية' : ''}</p></a></article>`;
  };
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: rows.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/${p.id}`, name: p.name })) };
  const safe = s => JSON.stringify(s).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const bjson = safe((banners || []).map(b => ({ id: b.id, image_url: b.image_url, title: b.title || '', link_url: b.link_url || '' })));
  // أول بانر هو الـ LCP: نحمّله بأولوية عالية من أول لحظة
  const first = banners && banners[0] && /^https:\/\//.test(String(banners[0].image_url || '')) ? banners[0].image_url : '';
  const preload = first ? `<link rel="preload" as="image" href="${esc(first)}" fetchpriority="high">\n` : '';
  const json = JSON.stringify(rows).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return html
    .replace(/<div id="grid"([^>]*)><\/div>/, (_, attrs) => `<div id="grid"${attrs}>${rows.map(card).join('')}</div>`)
    .replace('<!--/SEO-->', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n<!--/SEO-->`)
    .replace('</head>', `${preload}<script>window.__PRODUCTS__=${json};window.__BANNERS__=${bjson};</script>\n</head>`);
}

module.exports = async (req, res) => {
  let html;
  try {
    const r = await fetch(`https://${req.headers.host}/shell.html`);
    if (!r.ok) throw new Error('template ' + r.status);
    html = await r.text();
  } catch { res.statusCode = 502; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('الموقع بيتحدّث، جرّب بعد لحظات'); }

  try {
    const [pr, br] = await Promise.allSettled([
      sbGet('products?select=*&order=created_at.desc&limit=200'),
      sbGet('banners?select=id,image_url,title,link_url&is_active=eq.true&order=sort_order.asc,created_at.desc&limit=10')
    ]);
    const rows = pr.status === 'fulfilled' ? pr.value : [], banners = br.status === 'fulfilled' ? br.value : [];
    if (Array.isArray(rows) && rows.length) html = render(html, rows, banners);
  } catch { /* نرجّع القالب كما هو */ }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=300');
  res.end(html);
};
module.exports.render = render;
