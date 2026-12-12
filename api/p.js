// صفحة المنتج للـ SEO ومعاينة الروابط (واتساب / فيسبوك / جوجل):
// بنجيب الـ index.html، ونحقن فيه عنوان ووصف وصورة وبيانات المنتج (Schema.org) من Supabase.
// الواجهة بتشتغل بعد كده زي ما هي. لو حصل أي خطأ بنرجّع الصفحة العادية (مفيش كسر).
const { SITE, UUID_RE, esc, sbGet } = require('./_lib');

function build(html, p) {
  const imgs = Array.isArray(p.images) && p.images.length ? p.images : (p.image_url ? [p.image_url] : []);
  const url = `${SITE}/${p.id}`;
  const price = Number(p.price) || 0;
  const inStock = Number(p.stock) > 0;
  const title = `${p.name} | G.A Store`;
  // وصف قصير زي "Offer" مش مفيد لمحركات البحث — بنركّب وصف من بيانات المنتج
  const CAT = { men: 'رجالي', women: 'حريمي', kids: 'أطفال' }, SEASON = { summer: 'صيفي', winter: 'شتوي' };
  const SZ = { ONE: 'وان سايز', '2XL': 'XXL' };
  const sizes = (p.sizes || []).map(s => SZ[s] || s).join(' / '), colors = (p.colors || []).slice(0, 6).join(' / ');
  const text = p.description && p.description.trim().length >= 30 ? p.description.trim()
    : [p.name, [CAT[p.category], SEASON[p.season]].filter(Boolean).join(' '), sizes && `المقاسات: ${sizes}`, colors && `الألوان: ${colors}`, 'من G.A Store'].filter(Boolean).join(' — ');
  const desc = `${text.replace(/\s+/g, ' ').slice(0, 170)} — ${price} ج.م`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: desc, url,
    image: imgs, brand: { '@type': 'Brand', name: 'G.A Store' },
    offers: { '@type': 'Offer', url, priceCurrency: 'EGP', price: price.toFixed(2), itemCondition: 'https://schema.org/NewCondition',
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' }
  };
  const block = `<!--SEO-->
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="G.A Store">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
${imgs[0] ? `<meta property="og:image" content="${esc(imgs[0])}">` : ''}
<meta property="product:price:amount" content="${price.toFixed(2)}">
<meta property="product:price:currency" content="EGP">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<!--/SEO-->`;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
             .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`)
             .replace(/<!--SEO-->[\s\S]*?<!--\/SEO-->/, block);
  const noscript = `<noscript><main><h1>${esc(p.name)}</h1><p>${esc(desc)}</p>${imgs[0] ? `<img src="${esc(imgs[0])}" alt="${esc(p.name)}">` : ''}</main></noscript>`;
  return html.replace('</body>', noscript + '</body>');
}

module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || '');
  let html;
  try {
    const r = await fetch(`https://${req.headers.host}/shell.html`);
    if (!r.ok) throw new Error('template ' + r.status);
    html = await r.text();
  } catch { res.statusCode = 302; res.setHeader('Location', '/'); return res.end(); }

  if (UUID_RE.test(id)) {
    try {
      const rows = await sbGet(`products?id=eq.${id}&select=id,name,price,description,images,image_url,stock,category,season,sizes,colors&limit=1`);
      if (rows[0]) html = build(html, rows[0]);
    } catch { /* نرجّع الصفحة العادية */ }
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
  res.end(html);
};
module.exports.build = build;
