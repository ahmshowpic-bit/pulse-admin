// القيم الافتراضية اللي بتشتغل لو قاعدة البيانات فاضية.
// الأدمن يقدر يعدل كل ده من اللوحة (بتتخزن في settings و codes).

export const DEFAULT_SETTINGS = {
  storeName: 'المتخصص Store',
  welcome: 'كل اللي موبايلك محتاجه، في مكان واحد',
  heroBadge: 'عرض الأسبوع',
  heroTitle: 'صيانة في نفس اليوم',
  heroText: 'سِّلم موبايلك واستلمه في نفس اليوم، وخصم 20% على الشاشات',
  walletNumber: '', // رقم محفظة المحل — بيتحط من اللوحة
  whatsappNumber: '', // رقم واتساب المحل — بيتحط من اللوحة
  callNumber: '', // رقم الاتصال — لو فاضي بنستخدم رقم الواتساب
  shopStatus: 'open', // open | busy | closed
  statusNote: '',
  contactWa: true,
  contactCall: true,
  contactMsg: true,
  fixBannerOn: true,
  fixTag: 'خبرة في الصيانة',
  fixTitle: 'عندك مشكلة في موبايلك أو موبايل حد تعرفه؟',
  fixStat1v: '', fixStat1l: '',
  fixStat2v: '', fixStat2l: '',
  fixStat3v: '', fixStat3l: '',
  fixLine: 'تقدر تستفسر على واتساب، والرد سريع.',
  fixWaMsg: 'السلام عليكم، عندي استفسار عن صيانة موبايل',
};

// حالات المحل
export const SHOP_STATUS = {
  open: { label: 'المحل متاح دلوقتي', sub: 'بنرد عليك في أقرب وقت', bg: '#E8F7EE', fg: '#14532D', dot: '#16A34A' },
  busy: { label: 'المحل مشغول شوية', sub: 'ممكن الرد يتأخر', bg: '#FEF3C7', fg: '#78350F', dot: '#D97706' },
  closed: { label: 'المحل خارج الخدمة دلوقتي', sub: 'ابعت طلبك وهنرد أول ما نرجع', bg: '#F1EFEA', fg: '#3A3F46', dot: '#6B7178' },
};

// أنواع الأجهزة في المنتجات
export const DEVICE_TYPES = ['iPhone', 'Android', 'أخرى'];

// رقم واتساب بصيغة دولية: 01xxxxxxxxx -> 201xxxxxxxxx
export function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}

// لينك واتساب جاهز، أو نص فاضي لو الطريقة مقفولة من اللوحة أو مفيش رقم
export function waLink(settings, text) {
  if (!settings || settings.contactWa === false) return '';
  const d = waDigits(settings.whatsappNumber);
  if (d.length < 10) return '';
  return `https://wa.me/${d}?text=${encodeURIComponent(text || '')}`;
}

// لينك اتصال tel: بالرقم من اللوحة (أو رقم الواتساب لو مفيش)
export function callLink(settings) {
  if (!settings || settings.contactCall === false) return '';
  const n = String(settings.callNumber || settings.whatsappNumber || '').replace(/[^\d+]/g, '');
  return n.length >= 8 ? `tel:${n}` : '';
}

// الفنيين (settings/technicians): قائمة من {name, role, phone, wa, on}. لو فاضية بنفضل على رقم المحل العادي.
export function technicianList(settings) {
  const raw = settings && settings.technicians;
  const arr = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []);
  return arr.filter((t) => t && t.on !== false)
    .map((t) => ({ name: String(t.name || '').trim(), role: String(t.role || '').trim(), phone: String(t.phone || '').replace(/[^\d+]/g, ''), wa: String(t.wa || t.phone || '').replace(/[^\d+]/g, '') }))
    .filter((t) => t.name && (t.phone.length >= 8 || t.wa.length >= 8));
}
export function techWaLink(t, text) {
  const d = waDigits(t.wa);
  return d.length >= 10 ? `https://wa.me/${d}?text=${encodeURIComponent(text || '')}` : '';
}

// شبكات الموبايل
export const NETWORKS = ['فودافون', 'أورانج', 'اتصالات', 'وي'];

// شركات المحمول اللي بتظهر في «أكواد جاهزة»:
// الأولوية للي الأدمن كتبه في اللوحة (codes/companies)، ولو العقدة فاضية نرجع للأربعة المكتوبين فوق.
// بيرجع [{ id, name }] — الـ id هو مفتاح الشركة في codes/{id}، والاسم اللي بيتعرض للعميل.
export function networksFrom(codesData) {
  const fallback = NETWORKS.map((n) => ({ id: n, name: n }));
  const node = codesData && codesData.companies;
  if (!node || typeof node !== 'object') return fallback;
  const list = Object.entries(node).map(([id, v]) => ({
    id,
    name: String((v && v.name) || '').trim(),
    order: Number(v && v.order) || 0,
    active: !(v && v.active === false),
  })).filter((c) => c.name && c.active);
  list.sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));
  return list.length ? list.map(({ id, name }) => ({ id, name })) : fallback;
}


// مبالغ الشحن السريعة
export const AMOUNTS = [10, 20, 50, 100];

// طرق الدفع المعروضة للزبون
export const PAY_METHODS = [
  { id: 'wallet', title: 'محفظة إلكترونية', desc: 'تحويل فودافون كاش / أورانج موني على رقم المحل' },
  { id: 'instapay', title: 'انستاباي', desc: 'تحويل لحظي على رقم المحل' },
  { id: 'cash', title: 'كاش في المحل', desc: 'تدفع عند الاستلام أو التنفيذ' },
];

// قالب كود التحويل للمحل لكل شبكة: {wallet} بيتستبدل برقم المحفظة من اللوحة، والمبلغ بيكتبه العميل (فودافون: *9*7*رقم*المبلغ#).
// لو القالب فاضي، التحويل بيتم من قائمة الشبكة (مفيش كود مباشر).
export const TRANSFER_TEMPLATES = {
  'فودافون': '*9*7*{wallet}*',
  'أورانج': '',
  'اتصالات': '',
  'وي': '',
};

// الأكواد الافتراضية لكل شبكة. الأقواس {card} {number} {amount} بيملاها العميل في التطبيق
// (مبنخزنهاش ومبنبعتهاش لأي حد). أكواد المحافظ (فودافون كاش / اتصالات كاش) بتتعرض كبطاقات
// جاهزة من الكود نفسه (components/Services.jsx) بعد ما اتجربت على موبايل حقيقي: الرقم السري
// بيكتبه العميل بنفسه في الاتصال.
export const DEFAULT_CODES = {
  'فودافون': [
    { label: 'معرفة رصيدك', code: '*868*1#' },
    { label: 'شحن كارت', code: '*858*{card}#' },
    { label: 'معرفة رقمك', code: '*878#' },
  ],
  'أورانج': [
    { label: 'معرفة رصيدك', code: '#100#' },
    { label: 'شحن كارت', code: '#102#' },
    { label: 'أورانج كاش (القائمة)', code: '#7115#' },
    { label: 'باقات الإنترنت', code: '#222#' },
  ],
  'اتصالات': [
    { label: 'معرفة رصيدك', code: '*555#' },
    { label: 'شحن كارت', code: '*556*{card}#' },
    { label: 'تحويل رصيد', code: '*557*{number}*{amount}#' },
    { label: 'معرفة رقمك', code: '*947#' },
  ],
  'وي': [
    { label: 'معرفة رصيدك', code: '*550#' },
    { label: 'شحن كارت', code: '*555*{card}#' },
    { label: 'تحويل رصيد', code: '*551*{number}*{amount}#' },
    { label: 'المتبقي من الباقة', code: '*414#' },
    { label: 'معرفة رقمك', code: '*688#' },
  ],
};

// أكواد قديمة غلط كانت متخزنة في قاعدة البيانات (اللوحة بتزرع الافتراضي القديم).
// بنصلحها وقت العرض من غير ما حد يلمس اللوحة: drop = تتشال (بقت بطاقات جاهزة)، swap = تتبدل.
export const OLD_CODE_FIXES = {
  'فودافون': { drop: ['*9*13#', '*9*7#'], swap: { '*858#': '*858*{card}#' } },
  'أورانج': { drop: [], swap: {} },
  'اتصالات': { drop: ['*777*1#', '*777*4#', '*777#'], swap: { '*770#': '*557*{number}*{amount}#' }, swapIfLabel: { '*555#': ['شحن', '*556*{card}#'] } },
  'وي': { drop: ['*7#'], swap: { '*551#': '*551*{number}*{amount}#' }, swapIfLabel: { '*555#': ['شحن', '*555*{card}#'] } },
};

export function fixDbCodes(network, list) {
  const fx = OLD_CODE_FIXES[network] || { drop: [], swap: {} };
  return (list || []).filter((c) => !fx.drop.includes(String(c.code || '').trim())).map((c) => {
    const code = String(c.code || '').trim();
    if (fx.swap[code]) return { ...c, code: fx.swap[code] };
    const sl = fx.swapIfLabel && fx.swapIfLabel[code];
    if (sl && String(c.label || '').includes(sl[0])) return { ...c, code: sl[1] };
    return c;
  });
}

// تحويل رابط Cloudinary لنسخة مضغوطة سريعة
export function optimizedImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_600/');
  }
  return url;
}

// صورة بانر (شريحة عرض): نفس فكرة optimizedImage لكن بعرض أكبر
export function bannerImage(url) {
  if (!url) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_auto,q_auto,w_900/');
  }
  return url;
}

// روابط الاتصال بالأكواد: علامة # لازم تتعملها encode كـ %23
export function telLink(code) {
  return 'tel:' + String(code || '').replace(/#/g, '%23');
}

// ملء أقواس الكود: {card} {number} {amount}. بترجع نص فاضي لو فيه قيمة ناقصة.
export function fillCode(code, vals) {
  let ok = true;
  const out = String(code || '').replace(/\{(\w+)\}/g, (m, k) => { const v = String((vals && vals[k]) || '').replace(/\D/g, ''); if (!v) ok = false; return v; });
  return ok ? out : '';
}
export const codeParams = (code) => [...String(code || '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

// تنسيق السعر بفاصلة الآلاف: 80000 ← 80,000 (يقبل رقم أو نص رقمي، وغير الرقمي يرجع زي ما هو)
export function fmtPrice(v) {
  const s = String(v ?? '').trim();
  if (!/^[\d,٬\s.]+$/.test(s)) return s;
  const clean = s.replace(/[,٬\s]/g, '');
  const dot = clean.indexOf('.');
  const int = dot === -1 ? clean : clean.slice(0, dot);
  if (!int) return s;
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dot === -1 ? grouped : grouped + clean.slice(dot);
}
