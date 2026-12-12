// بيتحقق من Cloudflare Turnstile ويرجّع "تصريح" موقّع (HMAC) صالح 5 دقايق ولمرة واحدة.
// قاعدة البيانات (place_cart_order) هي اللي بتتحقق من التصريح — فمفيش طريق لتخطّي الكابتشا.
const crypto = require('crypto');

module.exports = async (req, res) => {
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
  if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' });
  const secret = process.env.TURNSTILE_SECRET_KEY, signKey = process.env.CAPTCHA_PASS_SECRET;
  if (!secret || !signKey) return send(503, { error: 'not_configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const token = String((body && body.token) || '').slice(0, 2048);
  if (!token) return send(400, { error: 'missing_token' });

  try {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const form = new URLSearchParams({ secret, response: token });
    if (ip) form.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const d = await r.json();
    if (!d || !d.success) return send(403, { error: 'captcha_failed', codes: (d && d['error-codes']) || [] });
    const exp = Math.floor(Date.now() / 1000) + 300;
    const nonce = crypto.randomBytes(16).toString('hex');
    const sig = crypto.createHmac('sha256', signKey).update(`${exp}.${nonce}`).digest('hex');
    return send(200, { pass: `${exp}.${nonce}.${sig}` });
  } catch {
    return send(502, { error: 'verify_unavailable' });
  }
};
