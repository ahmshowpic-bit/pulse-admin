// القيم الافتراضية المشتركة بين التطبيق واللوحة

export const DEFAULT_SETTINGS = {
  storeName: 'المتخصص Store',
  welcome: 'كل اللي موبايلك محتاجه، في مكان واحد',
  heroBadge: 'عرض الأسبوع',
  heroTitle: 'صيانة في نفس اليوم',
  heroText: 'سِّلم موبايلك واستلمه في نفس اليوم، وخصم 20% على الشاشات',
  walletNumber: '',
  whatsappNumber: '',
  callNumber: '',
  shopStatus: 'open',
  statusNote: '',
  contactWa: true,
  contactCall: true,
  contactMsg: true,
  fixBannerOn: true,
  fixTag: 'ورشة المتخصص',
  fixTitle: 'عندك مشكلة في موبايلك؟',
  fixStat1v: '+2000', fixStat1l: 'جهاز اتصلح',
  fixStat2v: '90%', fixStat2l: 'إصلاح من أول مرة',
  fixStat3v: 'سنة', fixStat3l: 'ضمان على الإصلاح',
  fixLine: 'فحص مجاني ونقولك السعر قبل ما نبدأ',
  fixWaMsg: 'السلام عليكم، عندي استفسار عن صيانة موبايل',
  cloudName: '',
  uploadPreset: '',
};

// نفس أقسام التطبيق الأربعة (شاشة الرئيسية > الأقسام)
export const CATEGORIES = ['موبايلات جديدة', 'موبايلات مستعملة', 'جراب أو اسكرينة', 'صيانة'];
// الاسم المختصر اللي بيتعرض في رأس القسم جوه اللوحة
export const CAT_SHORT = {
  'موبايلات جديدة': 'جديدة',
  'موبايلات مستعملة': 'مستعملة',
  'جراب أو اسكرينة': 'جراب أو اسكرينة',
  'صيانة': 'صيانة',
};
export const catLabel = (c) => CAT_SHORT[c] || c || 'من غير قسم';
export const DEVICE_TYPES = ['iPhone', 'Android', 'أخرى'];
export const DESTS = [
  ['', 'من غير وجهة (يفتح الأقسام)'],
  ['tab:fix', 'صفحة الصيانة'],
  ['tab:services', 'صفحة خدماتي'],
  ['tab:acc', 'جراب أو اسكرينة'],
  ['tab:contact', 'صفحة التواصل'],
  ['tab:requests', 'طلباتي'],
  ['cat:موبايلات جديدة', 'موبايلات جديدة'],
  ['cat:موبايلات مستعملة', 'موبايلات مستعملة'],
];
export const NETWORKS = ['فودافون', 'أورانج', 'اتصالات', 'وي'];

// قالب كود التحويل للمحل لكل شبكة ({wallet} بيتستبدل برقم المحفظة)
export const TRANSFER_TEMPLATES = {
  'فودافون': '*9*7*{wallet}*',
  'أورانج': '',
  'اتصالات': '',
  'وي': '',
};

// الأكواد الافتراضية (متحققة من مصادر رسمية نوفمبر 2026)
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

export function companiesFrom(raw) {
  const fallback = NETWORKS.map((n, i) => ({ id: n, name: n, order: i + 1, active: true, builtin: true }));
  const node = raw && raw.companies;
  if (!node || typeof node !== 'object') return fallback;
  const list = Object.entries(node).map(([id, v]) => ({
    id,
    name: String((v && v.name) || '').trim(),
    order: Number(v && v.order) || 0,
    active: !(v && v.active === false),
    createdAt: Number(v && v.createdAt) || 0,
  })).filter((c) => c.name);
  list.sort((a, b) => (a.order - b.order) || (a.createdAt - b.createdAt) || a.name.localeCompare(b.name));
  return list.length ? list : fallback;
}
