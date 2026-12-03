// تنضيف أي نص بيكتبه العميل قبل ما يتبعت أو يتعرض.
// القواعد في Firebase بتتأكد من نفس الحدود من ناحية السيرفر (merged-rules-v4*.json).

// حروف تحكم وحروف الاتجاه المخفية (بتتستخدم في الخداع)
const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

export const LIMITS = {
  name: 40, phone: 11, model: 60, notes: 300, message: 500, details: 1000, words: 120,
};

export function cleanText(v, max = 300) {
  let s = String(v == null ? '' : v);
  s = s.normalize ? s.normalize('NFC') : s;
  s = s.replace(CTRL, '');
  s = s.replace(/<[^>]*>/g, '');          // شيل وسوم HTML كاملة
  s = s.replace(/[<>]/g, '');            // وأي أقواس زاوية فاضلة
  s = s.replace(/\bjavascript\s*:/gi, '').replace(/\bdata\s*:\s*text\/html/gi, '').replace(/\bvbscript\s*:/gi, '');
  s = s.replace(/\t/g, ' ').replace(/[ ]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n');
  s = s.trim();
  if (s.length > max) s = s.slice(0, max).trim();
  return s;
}

export function wordCount(s) {
  const t = String(s || '').trim();
  return t ? t.split(/\s+/).length : 0;
}

// رقم موبايل مصري: أرقام بس (مع قبول الأرقام العربية)
export function cleanDigits(v, max = 11) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(ar.indexOf(d))).replace(/\D/g, '').slice(0, max);
}

export function cleanName(v) {
  return cleanText(v, LIMITS.name).replace(/\n/g, ' ');
}

// بترجع رسالة خطأ بالعربي لو النص طويل أو كلماته كتير، وإلا null
export function checkLongText(s, maxChars, maxWords = LIMITS.words) {
  if (String(s || '').length > maxChars) return `النص طويل. الحد الأقصى ${maxChars} حرف.`;
  if (wordCount(s) > maxWords) return `الكلام كتير. الحد الأقصى ${maxWords} كلمة.`;
  return null;
}
