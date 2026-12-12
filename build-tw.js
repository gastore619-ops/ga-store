/* تجهيز Tailwind وقت البناء (أسرع بكتير من ترجمته في المتصفح).
   أمان: لو أي خطوة فشلت (مش متثبّت / خطأ / كلاسات ناقصة) بنرجع للنسخة القديمة (CDN) والموقع يفضل شغال زي ما هو. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const esc = t => t.replace(/[^a-zA-Z0-9_-]/g, c => '\\' + c);
// شكل الكلاسات اللي Tailwind بيولّدها (فيها شرطة أو variant) — بنتجاهل أي كلمات عادية
const UTILITY_LIKE = /^(?:[a-z0-9]+:)*!?-?[a-z]+(?:-[a-z0-9.\/\[\]#%(),_]+)+$/i;

function collectTokens(rootDir, html) {
  const custom = new Set();
  const style = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  for (const m of style.matchAll(/\.([a-zA-Z_][\w-]*)/g)) custom.add(m[1]);
  const files = [html];
  const jsDir = path.join(rootDir, 'js');
  for (const f of fs.readdirSync(jsDir)) if (f.endsWith('.js')) files.push(fs.readFileSync(path.join(jsDir, f), 'utf8'));
  const tokens = new Set();
  const add = s => String(s).split(/\s+/).forEach(t => { if (t && UTILITY_LIKE.test(t) && !custom.has(t)) tokens.add(t); });
  for (const src of files) {
    for (const m of src.matchAll(/class=\\?"([^"$]*)"/g)) add(m[1]);                       // class="..." بدون تعبيرات ديناميكية
    for (const m of src.matchAll(/\$\{[^}]*\}/g)) for (const q of m[0].matchAll(/'([^']*)'/g)) add(q[1]);   // كلاسات جوه ${ cond ? 'a' : 'b' }
    for (const m of src.matchAll(/classList\.(?:add|remove|toggle)\(\s*'([^']+)'/g)) add(m[1]);
  }
  return { tokens: [...tokens], custom };
}

function validate(css, tokens) {
  return tokens.filter(t => !css.includes('.' + esc(t)));
}

function tryTailwind({ root, out, html, log = console.log }) {
  const cli = path.join(root, 'node_modules', 'tailwindcss', 'lib', 'cli.js');
  if (!fs.existsSync(cli)) { log('ℹ️ Tailwind غير مثبّت — هنستخدم النسخة القديمة (CDN)'); return null; }
  const outFile = path.join(out, 'tw.css');
  const r = spawnSync(process.execPath, [cli, '-c', path.join(root, 'tailwind.config.js'), '-i', path.join(root, 'tw-input.css'), '-o', outFile, '--minify'], { cwd: root, encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0 || !fs.existsSync(outFile)) { log('⚠️ فشل بناء Tailwind — هنستخدم النسخة القديمة (CDN):', String(r.stderr || r.error || '').slice(0, 300)); return null; }
  const css = fs.readFileSync(outFile, 'utf8');
  const { tokens } = collectTokens(root, html);
  const missing = validate(css, tokens);
  if (css.length < 5000 || missing.length) {
    log(`⚠️ نتيجة Tailwind ناقصة (${missing.length} كلاس ناقص${missing.length ? ': ' + missing.slice(0, 15).join(' ') : ''}) — هنستخدم النسخة القديمة (CDN)`);
    fs.rmSync(outFile, { force: true }); return null;
  }
  const hash = crypto.createHash('sha1').update(css).digest('hex').slice(0, 8);
  log(`✅ Tailwind اتبنى مسبقاً: ${(css.length / 1024).toFixed(1)}KB — اتفحص ${tokens.length} كلاس`);
  return { hash };
}

// بيستبدل سكريبتات الـ CDN برابط CSS جاهز
const CDN_BLOCK = /<script src="https:\/\/cdn\.tailwindcss\.com\/[^"]*"><\/script>\s*<script>\s*tailwind\.config = [\s\S]*?<\/script>/;
function useBuiltCss(shell, hash) {
  if (!CDN_BLOCK.test(shell)) return null;
  return shell.replace(CDN_BLOCK, `<link rel="stylesheet" href="/tw.css?v=${hash}">`);
}

module.exports = { tryTailwind, useBuiltCss, collectTokens, validate, esc };
