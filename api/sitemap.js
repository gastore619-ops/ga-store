// sitemap.xml ديناميكي: الصفحة الرئيسية + كل منتج
const { SITE, esc, sbGet } = require('./_lib');
module.exports = async (req, res) => {
  let rows = [];
  try { rows = await sbGet('products?select=id,created_at&order=created_at.desc&limit=1000'); } catch {}
  const urls = [`<url><loc>${esc(SITE)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`]
    .concat(rows.map(p => `<url><loc>${esc(SITE)}/${esc(p.id)}</loc>${p.created_at ? `<lastmod>${esc(String(p.created_at).slice(0, 10))}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>0.8</priority></url>`));
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
};
