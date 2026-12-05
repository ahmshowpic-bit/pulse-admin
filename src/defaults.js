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

