// إعدادات مشتركة لدوال الـ SEO (الـ anon key عام بطبيعته ومحمي بقواعد RLS)
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ahbniwzyvwdsdczebkjw.supabase.co').trim();
const SUPABASE_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFoYm5pd3p5dndkc2RjemVia2p3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2ODEzNDMsImV4cCI6MjExMTI1NzM0M30.S1GwMExogWpxx0bk_zbed06m-Orm-7PsvwFotjMaa4k').trim();
const SITE = (process.env.SITE_URL || 'https://ga-store-eta.vercel.app').replace(/\/$/, '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function sbGet(pathAndQuery) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Accept: 'application/json' } });
  if (!r.ok) throw new Error('supabase ' + r.status);
  return r.json();
}
module.exports = { SITE, UUID_RE, esc, sbGet };
