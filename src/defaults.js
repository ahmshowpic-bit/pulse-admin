// القيم الافتراضية المشتركة بين التطبيق واللوحة

export const DEFAULT_SETTINGS = {
  storeName: 'المتخصص Store',
  welcome: 'كل اللي موبايلك محتاجه، في مكان واحد',
  heroBadge: 'عرض الأسبوع',
  heroTitle: 'صيانة في نفس اليوم',
  heroText: 'سِّلم موبايلك واستلمه في نفس اليوم، وخصم 20% على الشاشات',
  walletNumber: '',
  whatsappNumber: '',
  cloudName: '',
  uploadPreset: '',
};

export const CATEGORIES = ['موبايلات جديدة', 'موبايلات مستعملة', 'جرابات', 'اسكرينات', 'صيانة'];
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
    { label: 'رصيد فودافون كاش', code: '*9*13#' },
    { label: 'تحويل فودافون كاش', code: '*9*7#' },
    { label: 'شحن كارت', code: '*858#' },
    { label: 'معرفة رقمك', code: '*878#' },
  ],
  'أورانج': [
    { label: 'معرفة رصيدك', code: '#100#' },
    { label: 'أورانج كاش (القائمة)', code: '#7115#' },
    { label: 'باقات الإنترنت', code: '#222#' },
  ],
  'اتصالات': [
    { label: 'معرفة رصيدك', code: '*555#' },
    { label: 'شحن كارت', code: '*555#' },
    { label: 'تحويل رصيد', code: '*770#' },
    { label: 'اتصالات كاش — تحويل', code: '*777*1#' },
    { label: 'رصيد اتصالات كاش', code: '*777*4#' },
    { label: 'معرفة رقمك', code: '*947#' },
  ],
  'وي': [
    { label: 'معرفة رصيدك', code: '*550#' },
    { label: 'شحن كارت', code: '*555#' },
    { label: 'تحويل رصيد', code: '*551#' },
    { label: 'المتبقي من الباقة', code: '*414#' },
    { label: 'محفظة WE Pay (القائمة)', code: '*7#' },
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
