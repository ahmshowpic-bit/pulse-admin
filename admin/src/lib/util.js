// أدوات عامة: تنضيف، تحقق، روابط آمنة.

// تنضيف نص متخزّن قبل العرض أو إعادة الاستخدام (React بيعمل escape افتراضيًا، ده خط إضافي)
const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
export function cleanText(v, max = 500) {
  let s = String(v == null ? '' : v);
  s = s.normalize ? s.normalize('NFC') : s;
  s = s.replace(CTRL, '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '');
  return s.length > max ? s.slice(0, max) : s;
}

// رقم موبايل مصري
export const validPhone = (v) => /^01[0-9]{9}$/.test(String(v || '').trim());
export const digits = (v) => String(v || '').replace(/[^0-9]/g, '');

// روابط خارجية آمنة: بروتوكولات مسموحة بس
export function safeUrl(url, allowed = ['https:', 'tel:', 'mailto:', 'sms:']) {
  try {
    const u = new URL(String(url || ''), 'https://x.invalid');
    return allowed.includes(u.protocol) ? String(url) : '';
  } catch (e) { return ''; }
}

// روابط واتساب/اتصال من أرقام متخزّنة بعد التحقق
export function waHref(number, text) {
  const d = digits(number);
  if (d.length < 10 || d.length > 13) return '';
  const intl = d.startsWith('2') ? d : `2${d}`;
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
export function telHref(number) {
  const d = digits(number);
  return d.length >= 10 && d.length <= 13 ? `tel:${d}` : '';
}

// صور المنتجات: دومينات مسموحة بس (بيمنع تحميل صور من مصادر مجهولة)
const IMG_HOSTS = ['res.cloudinary.com'];
export function safeImage(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && IMG_HOSTS.includes(u.hostname) ? String(url) : '';
  } catch (e) { return ''; }
}

export function fmt(ts) {
  try { return ts ? new Date(Number(ts)).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; } catch (e) { return ''; }
}
