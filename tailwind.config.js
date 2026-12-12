// نفس إعدادات Tailwind اللي كانت مكتوبة داخل index.html (نسخة 3.4.17) — بتتستخدم وقت البناء بدل ترجمة الـ CSS في المتصفح
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: { extend: {
    colors: { ink: 'rgb(var(--c-ink) / <alpha-value>)', soft: 'rgb(var(--c-soft) / <alpha-value>)', stone: 'rgb(var(--c-stone) / <alpha-value>)', line: 'rgb(var(--c-line) / <alpha-value>)' },
    fontFamily: { sans: ['"IBM Plex Sans Arabic"', 'sans-serif'] }
  } }
};
