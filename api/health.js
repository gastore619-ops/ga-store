// فحص سريع لإعدادات السيرفر (بيرجّع true/false فقط، من غير أي أسرار): افتح /api/health
module.exports = (req, res) => {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({
    ok: true,
    turnstile_secret_set: !!process.env.TURNSTILE_SECRET_KEY,
    captcha_pass_secret_set: !!process.env.CAPTCHA_PASS_SECRET,
    time: new Date().toISOString()
  }));
};
