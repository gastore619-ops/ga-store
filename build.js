/* Build بسيط لـ Vercel: ينسخ الملفات إلى public/ ويولّد js/config.js من متغيرات البيئة
   (المفاتيح مش مكتوبة في الكود). المطلوب في Vercel > Settings > Environment Variables:
   NEXT_PUBLIC_SUPABASE_URL  و  NEXT_PUBLIC_SUPABASE_ANON_KEY */
const fs = require('fs');
const path = require('path');

// القيم الافتراضية = مشروعك على Supabase (الـ anon key عام بطبيعته ومحمي بقواعد RLS)، ولو ضفت متغيرات في Vercel هتاخد الأولوية
const DEFAULT_URL = 'https://ahbniwzyvwdsdczebkjw.supabase.co';
const DEFAULT_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFoYm5pd3p5dndkc2RjemVia2p3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2ODEzNDMsImV4cCI6MjExMTI1NzM0M30.S1GwMExogWpxx0bk_zbed06m-Orm-7PsvwFotjMaa4k';
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_URL).trim();
const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_KEY).trim();
if (!url || !key) {
  console.error('\n❌ ناقص متغيرات البيئة: NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY\n');
  process.exit(1);
}

const SITE = (process.env.SITE_URL || 'https://ga-store-eta.vercel.app').replace(/\/$/, '');
// الصفحة الرئيسية وصفحات المنتجات بتتولّد من دوال Vercel (api/) — لو المجلد ده ناقص نوقف البناء بدل ما الموقع يقع
['api/home.js', 'api/p.js', 'api/captcha.js', 'api/sitemap.js', 'api/_lib.js'].forEach(f => {
  if (!fs.existsSync(path.join(__dirname, f))) { console.error('\n❌ ملف ناقص: ' + f + ' — لازم ترفع مجلد api كامل مع المشروع\n'); process.exit(1); }
});
const OUT = path.join(__dirname, 'public');
const FILES = ['sw.js', 'manifest.json', 'logo.jpg', 'logo-mark.png', 'icon-192x192.png', 'icon-512x512.png', 'apple-touch-icon.png', 'favicon-32.png'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });
FILES.forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(OUT, f)));
// ملفات فيها رابط الموقع (للـ SEO): بنستبدل __SITE_URL__ وقت البناء
// index.html بيتحفظ باسم shell.html (قالب الصفحة)، والصفحة الرئيسية بتتقدّم من api/home.js
const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
let shell = rawHtml.replace(/__SITE_URL__/g, SITE).replace(/__SUPABASE_URL__/g, url);
try {
  const tw = require('./build-tw').tryTailwind({ root: __dirname, out: OUT, html: rawHtml });
  if (tw) {
    const swapped = require('./build-tw').useBuiltCss(shell, tw.hash);
    if (swapped) shell = swapped; else { console.log('⚠️ مش لاقي سكريبت Tailwind CDN في القالب — هنستخدم النسخة القديمة'); fs.rmSync(path.join(OUT, 'tw.css'), { force: true }); }
  }
} catch (e) { console.log('⚠️ خطوة Tailwind اتخطّت بسبب خطأ:', e.message); fs.rmSync(path.join(OUT, 'tw.css'), { force: true }); }
fs.writeFileSync(path.join(OUT, 'shell.html'), shell);
fs.writeFileSync(path.join(OUT, 'robots.txt'), fs.readFileSync(path.join(__dirname, 'robots.txt'), 'utf8').replace(/__SITE_URL__/g, SITE));
['app.js', 'admin-inline.js'].forEach(f => fs.copyFileSync(path.join(__dirname, 'js', f), path.join(OUT, 'js', f)));

const cfg = {
  STORE_NAME: 'G.A Store',
  SITE_URL: SITE,
  SUPABASE_URL: url,
  SUPABASE_ANON_KEY: key,
  TURNSTILE_SITE_KEY: (process.env.TURNSTILE_SITE_KEY || '0x4AAAAAAGdhKO1I1Of0DYr3').trim(),
  WHATSAPP_NUMBER: process.env.WHATSAPP_NUMBER || '201123670511',
  CURRENCY: 'ج.م'
};
fs.writeFileSync(path.join(OUT, 'js', 'config.js'), 'window.GA = ' + JSON.stringify(cfg, null, 2) + ';\n');
console.log('✅ build done -> public/');
