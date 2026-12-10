// تصدير/استيراد عنصر واحد (حركة أو عرض) كملف Markdown واحد فيه الشرح + JSON.
// الهدف: أي وكيل يستلم الملف يفهم المفاتيح والوحدات والمدى ويعدّل صح من غير شرح من صاحب المتجر.
// الاستيراد بيقبل .md (بيستخرج بلوك الـ JSON المسوّر) أو .json خام، والتحقق صارم زي ما هو.
import { ANIM_TYPES, EASINGS, ASPECTS, SHAPES, FONTS } from '../anim-renderer';
import { DESTS } from '../defaults';

export const SCHEMA_VERSION = 1;
export const KIND_ANIMATION = 'almotakhasess/animation@1';
export const KIND_OFFER = 'almotakhasess/offer@1';

const IMG_HOSTS = ['res.cloudinary.com'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const ANIM_TYPE = ANIM_TYPES.map(([k]) => k);
const EASE = EASINGS.map(([k]) => k);
const ASPECT = ASPECTS.slice();
const SHAPE = SHAPES.map(([k]) => k);
const FONT = FONTS.map(([k]) => k);
const ALIGN = ['right', 'center', 'left'];
const FIT = ['cover', 'contain'];
const STATUS = ['draft', 'live', 'paused'];
const LAYER_TYPES = ['text', 'image', 'shape'];
const DEST_KEYS = DESTS.map(([k]) => k).filter(Boolean);

class Bad extends Error {}
const fail = (m) => { throw new Bad(m); };

function obj(v, keys, label) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${label}: لازم يكون كائن { }`);
  const extra = Object.keys(v).filter((k) => !keys.includes(k));
  if (extra.length) fail(`${label}: مفاتيح غير معروفة (${extra.slice(0, 4).join(', ')})`);
  return v;
}

function str(v, max, label, dflt = '') {
  if (v == null) return dflt;
  if (typeof v !== 'string') fail(`${label}: لازم يكون نص`);
  if (/[<>]/.test(v)) fail(`${label}: ممنوع HTML أو رموز < >`);
  if (/[\u0000-\u001F]/.test(v)) fail(`${label}: فيه رموز تحكم مش مسموحة`);
  const s = v.normalize ? v.normalize('NFC') : v;
  if (s.length > max) fail(`${label}: أطول من ${max} حرف`);
  return s;
}

function hex(v, label, dflt) {
  if (v == null || v === '') return dflt;
  if (typeof v !== 'string' || !HEX.test(v)) fail(`${label}: لازم لون بصيغة #RRGGBB`);
  return v;
}

function num(v, min, max, label, dflt) {
  if (v == null || v === '') return dflt;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(`${label}: لازم رقم`);
  if (n < min || n > max) fail(`${label}: لازم بين ${min} و ${max}`);
  return n;
}

function bool(v, label, dflt) {
  if (v == null) return dflt;
  if (typeof v !== 'boolean') fail(`${label}: لازم true أو false`);
  return v;
}

function one(v, list, label, dflt) {
  if (v == null || v === '') return dflt;
  if (!list.includes(v)) fail(`${label}: قيمة غير مسموحة (${list.join(' / ')})`);
  return v;
}

function img(v, label, required = false) {
  if (v == null || v === '') {
    if (required) fail(`${label}: رابط الصورة مطلوب`);
    return '';
  }
  if (typeof v !== 'string' || v.length > 600) fail(`${label}: رابط غير صالح`);
  let u = null;
  try { u = new URL(v); } catch (e) { fail(`${label}: مش رابط صالح`); }
  if (u.protocol !== 'https:') fail(`${label}: لازم يبدأ بـ https`);
  if (!IMG_HOSTS.includes(u.hostname)) fail(`${label}: دومين غير مسموح (${IMG_HOSTS.join(', ')})`);
  return v;
}

/* ── الحركة ── */

const LAYER_KEYS = [
  'type', 'x', 'y', 'w', 'h', 'rotate', 'opacity',
  'text', 'fontFamily', 'fontSize', 'fontWeight', 'color', 'align', 'lineHeight',
  'url', 'radius', 'objectFit', 'shape', 'fill', 'anim',
];
const LAYER_ANIM_KEYS = ['type', 'delayMs', 'durationMs', 'easing', 'loop'];

function layerIn(raw, i) {
  const label = `الطبقة ${i + 1}`;
  obj(raw, LAYER_KEYS, label);
  const type = one(raw.type, LAYER_TYPES, `${label}: النوع`, 'text');
  const out = {
    type,
    x: num(raw.x, 0, 100, `${label}: x`, 8),
    y: num(raw.y, 0, 100, `${label}: y`, 12),
    w: num(raw.w, 1, 100, `${label}: العرض`, 84),
    h: num(raw.h, 1, 100, `${label}: الارتفاع`, type === 'text' ? 12 : 20),
    rotate: num(raw.rotate, -180, 180, `${label}: الدوران`, 0),
    opacity: num(raw.opacity, 0, 1, `${label}: الشفافية`, 1),
  };
  if (type === 'text') {
    out.text = str(raw.text, 200, `${label}: النص`, '');
    out.fontFamily = one(raw.fontFamily, FONT, `${label}: الخط`, 'IBM Plex Sans Arabic');
    out.fontSize = num(raw.fontSize, 2, 40, `${label}: حجم الخط`, 7);
    out.fontWeight = num(raw.fontWeight, 100, 900, `${label}: سُمك الخط`, 700);
    out.color = hex(raw.color, `${label}: اللون`, '#ffffff');
    out.align = one(raw.align, ALIGN, `${label}: المحاذاة`, 'right');
    out.lineHeight = num(raw.lineHeight, 0.8, 2.4, `${label}: تباعد السطور`, 1.4);
  } else if (type === 'image') {
    out.url = img(raw.url, `${label}: الصورة`);
    out.radius = num(raw.radius, 0, 100, `${label}: الاستدارة`, 16);
    out.objectFit = one(raw.objectFit, FIT, `${label}: ملء الصورة`, 'cover');
  } else {
    out.shape = one(raw.shape, SHAPE, `${label}: الشكل`, 'rect');
    out.fill = hex(raw.fill, `${label}: لون الشكل`, '#FF7A28');
    out.radius = num(raw.radius, 0, 100, `${label}: الاستدارة`, 14);
  }
  const a = raw.anim == null ? {} : obj(raw.anim, LAYER_ANIM_KEYS, `${label}: الحركة`);
  out.anim = {
    type: one(a.type, ANIM_TYPE, `${label}: نوع الحركة`, 'fadeIn'),
    delayMs: num(a.delayMs, 0, 20000, `${label}: يبدأ بعد`, 0),
    durationMs: num(a.durationMs, 100, 20000, `${label}: المدة`, 800),
    easing: one(a.easing, EASE, `${label}: التسارع`, 'cubic-bezier(.2,.8,.2,1)'),
    loop: bool(a.loop, `${label}: تكرار`, false),
  };
  return out;
}

const BG_KEYS = ['type', 'color', 'from', 'to', 'angle'];
const ANIM_KEYS = ['name', 'aspect', 'durationMs', 'loop', 'status', 'fit', 'bannerH', 'bg', 'layers'];

export function animationIn(raw) {
  obj(raw, ANIM_KEYS, 'الحركة');
  const bgRaw = raw.bg == null ? {} : obj(raw.bg, BG_KEYS, 'خلفية الحركة');
  const layers = Array.isArray(raw.layers) ? raw.layers : fail('الحركة: لازم يكون فيها layers');
  if (layers.length < 1) fail('الحركة: لازم طبقة واحدة على الأقل');
  if (layers.length > 12) fail('الحركة: أقصى عدد طبقات 12');
  return {
    name: str(raw.name, 60, 'اسم الحركة', 'حركة مستوردة') || 'حركة مستوردة',
    aspect: one(raw.aspect, ASPECT, 'المقاس', '4:5'),
    durationMs: num(raw.durationMs, 1000, 20000, 'مدة الحركة', 4000),
    loop: bool(raw.loop, 'تكرار الحركة', true),
    status: one(raw.status, STATUS, 'الحالة', 'draft'),
    // fit اختياري: أي ملف قديم من غير الحقل بيتقرا contain
    fit: one(raw.fit, FIT, 'ملء الكارت', 'contain'),
    bannerH: num(raw.bannerH, 120, 420, 'ارتفاع الكارت', 220),
    bg: {
      type: one(bgRaw.type, ['gradient', 'solid'], 'نوع الخلفية', 'gradient'),
      color: hex(bgRaw.color, 'لون الخلفية', '#0F1419'),
      from: hex(bgRaw.from, 'تدرّج من', '#241a12'),
      to: hex(bgRaw.to, 'تدرّج إلى', '#0F1419'),
      angle: num(bgRaw.angle, 0, 360, 'زاوية التدرّج', 160),
    },
    layers: layers.map(layerIn),
  };
}

/* ── العرض ── */

const OFFER_KEYS = [
  'type', 'title', 'text', 'badge', 'btnLabel', 'image', 'caption', 'dest',
  'hero', 'appBg', 'bgOverlayColor', 'bgOverlayOpacity', 'bgTextColor', 'active',
];

export function offerIn(raw) {
  obj(raw, OFFER_KEYS, 'العرض');
  const type = one(raw.type, ['text', 'image'], 'نوع العرض', 'text');
  const out = {
    type,
    title: str(raw.title, 120, 'العنوان', ''),
    text: str(raw.text, 300, 'النص', ''),
    badge: str(raw.badge, 40, 'الشارة', ''),
    btnLabel: str(raw.btnLabel, 40, 'نص الزر', ''),
    image: type === 'image' ? img(raw.image, 'صورة العرض', true) : '',
    caption: str(raw.caption, 120, 'سطر على الصورة', ''),
    dest: str(raw.dest, 60, 'الوجهة', ''),
    hero: bool(raw.hero, 'في الشرائح', false),
    appBg: type === 'image' ? bool(raw.appBg, 'خلفية التطبيق', false) : false,
    bgOverlayColor: hex(raw.bgOverlayColor, 'لون التعتيم', '#0F1419'),
    bgOverlayOpacity: num(raw.bgOverlayOpacity, 0, 100, 'قوة التعتيم', 0),
    bgTextColor: one(raw.bgTextColor, ['dark', 'light'], 'لون نص التطبيق', 'dark'),
    active: bool(raw.active, 'مفعّل', false),
  };
  if (type === 'text' && (!out.title || !out.text)) fail('العرض النصي: العنوان والنص مطلوبين');
  return out;
}

/* ── الملفات (كائن) ── */

// الحقول الداخلية اللي التطبيق بيضيفها (id/createdAt/...) مش جزء من الملف،
// وكانت بتخلي المدقق يرفض التصدير. بنشيلها قبل التحقق.
const INTERNAL = ['id', 'createdAt', 'updatedAt', 'savedAt', 'imagePublicId', 'deletedAt'];
function stripInternal(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const out = { ...v };
  INTERNAL.forEach((k) => { delete out[k]; });
  return out;
}

export function animToFile(anim) {
  return { kind: KIND_ANIMATION, schemaVersion: SCHEMA_VERSION, animation: animationIn(stripInternal(anim)) };
}

export function offerToFile(offer) {
  return { kind: KIND_OFFER, schemaVersion: SCHEMA_VERSION, offer: offerIn(stripInternal(offer)) };
}

/* ── قراءة ملف .md أو .json ── */

const FENCE = /```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)```/g;

// بيرجّع كل كائنات JSON اللي في الملف: JSON خام = واحد، أو كل بلوكات الـ ``` الصالحة
function extractObjects(text) {
  const t = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
  if (!t) fail('الملف فاضي');
  if (t.startsWith('{')) {
    try { return [JSON.parse(t)]; } catch (e) { fail('الملف مش JSON صالح'); }
  }
  const blocks = [];
  let m = null;
  FENCE.lastIndex = 0;
  while ((m = FENCE.exec(t)) !== null) {
    const b = m[1].trim();
    if (!b.startsWith('{')) continue;
    try { blocks.push(JSON.parse(b)); } catch (e) { /* بلوك مش JSON: تجاهل */ }
  }
  if (!blocks.length) {
    fail('الملف لازم يكون JSON خام أو Markdown فيه بلوك JSON بين ``` ');
  }
  return blocks;
}

function readFile(text, kind, key, label) {
  const all = extractObjects(text);
  const match = all.filter((o) => o && typeof o === 'object' && !Array.isArray(o) && o.kind === kind);
  // آخر بلوك مطابق هو ملف البيانات نفسه (اللي قبله ممكن يكون مثال في الشرح)
  const raw = match.length ? match[match.length - 1] : all[all.length - 1];
  obj(raw, ['kind', 'schemaVersion', key], 'الملف');
  if (raw.kind !== kind) fail(`الملف ده مش ${label} (${String(raw.kind || 'من غير نوع')})`);
  if (Number(raw.schemaVersion) !== SCHEMA_VERSION) fail(`نسخة الملف (${raw.schemaVersion}) مش مدعومة (المدعوم ${SCHEMA_VERSION})`);
  return raw;
}

export function importAnimation(text) {
  try {
    const raw = readFile(text, KIND_ANIMATION, 'animation', 'حركة');
    return { ok: true, value: animationIn(raw.animation) };
  } catch (e) {
    return { ok: false, error: e instanceof Bad ? e.message : 'الملف مش JSON صالح' };
  }
}

export function importOffer(text) {
  try {
    const raw = readFile(text, KIND_OFFER, 'offer', 'عرض');
    return { ok: true, value: offerIn(raw.offer) };
  } catch (e) {
    return { ok: false, error: e instanceof Bad ? e.message : 'الملف مش JSON صالح' };
  }
}

/* ── الملفات (Markdown فيه الشرح + JSON) ── */

const row = (k, t, r, d) => `| §${k}§ | ${t} | ${r} | ${d} |`;
const HEAD = '| المفتاح | النوع | المدى / القيم المسموحة | المعنى |\n| --- | --- | --- | --- |';
const jsonBlock = (o) => '§§§json\n' + JSON.stringify(o, null, 2) + '\n§§§';
const q = (x) => '§' + x + '§';
const qlist = (arr) => arr.map(q).join(' / ');
const unfence = (md) => md.split('§').join('\u0060');

const ANIM_DOC = [
  'none', 'fadeIn', 'slideUp', 'slideDown', 'slideRight', 'slideLeft',
  'scaleIn', 'write', 'pulse', 'float', 'glowShift',
];

function animTypesTable() {
  const desc = {
    none: 'مفيش حركة: الطبقة ظاهرة ثابتة من أول لحظة',
    fadeIn: 'تظهر من شفافية 0 لـ 1 في مكانها',
    slideUp: 'تدخل من تحت مكانها وتثبت',
    slideDown: 'تدخل من فوق مكانها وتنزل',
    slideRight: 'تدخل من ناحية اليمين',
    slideLeft: 'تدخل من ناحية الشمال',
    scaleIn: 'تبدأ أصغر (0.86) وتكبر لحجمها الطبيعي',
    write: 'تكشف النص حرف بحرف بـ clip-path (للعناوين القصيرة)',
    pulse: 'نبضة حجم صغيرة متكررة (المفروض loop=true)',
    float: 'تطلع وتنزل بهدوء (المفروض loop=true)',
    glowShift: 'توهج بيتحرك على العنصر (المفروض loop=true)',
  };
  return ['| القيمة | اللي بتعمله |', '| --- | --- |']
    .concat(ANIM_DOC.map((k) => `| ${q(k)} | ${desc[k]} |`)).join('\n');
}

export function animToMarkdown(anim) {
  const file = animToFile(anim);
  const a = file.animation;
  const example = {
    kind: KIND_ANIMATION,
    schemaVersion: SCHEMA_VERSION,
    animation: {
      name: 'مثال',
      aspect: '4:5',
      durationMs: 3000,
      loop: false,
      status: 'draft',
      bannerH: 220,
      bg: { type: 'solid', color: '#0F1419' },
      layers: [
        { type: 'text', x: 8, y: 18, w: 84, text: 'خصم ٢٠٪', fontSize: 11, color: '#ffffff', anim: { type: 'fadeIn', delayMs: 0, durationMs: 700 } },
        { type: 'image', x: 8, y: 46, w: 84, h: 34, url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', radius: 16, anim: { type: 'slideUp', delayMs: 300, durationMs: 700 } },
      ],
    },
  };
  const md = `# ${a.name} — ملف حركة قابل للتعديل

ده ملف حركة واحدة من لوحة متجر **المتخصص** (تطبيق أندرويد + لوحة تحكم ويب).
الحركة بتظهر للعميل ككارت/بانر في الصفحة الرئيسية للتطبيق.
الملف ده **مستند ذاتي الشرح**: فيه وصف كل مفتاح، والوحدات، والمدى المسموح، وقواعد الحركة، وفي الآخر الـ JSON نفسه.
أي وكيل (أو إنسان) يقدر يعدّل الـ JSON ويستورده تاني في اللوحة (صفحة «الحركات» ← «استيراد»)، والاستيراد بيعمل **عنصر جديد** ومش بينشر حاجة للعملاء.

## إزاي تستخدم الملف
1. عدّل الكائن اللي في بلوك الـ JSON اللي في آخر الملف. متغيّرش أسماء المفاتيح ولا تضيف مفاتيح جديدة.
2. سيب بلوك الكود زي ما هو: الأسطر اللي فيها شرطات مائلة (fence) فوق الكائن وتحته متغيّرهاش.
3. أي قيمة خارج المدى أو أي مفتاح غريب = الملف مرفوض بالكامل برسالة عربية، ومفيش أي تغيير في اللوحة.

## مرجع الحقول — المستوى الأول

${HEAD}
${row('kind', 'نص ثابت', q(KIND_ANIMATION), 'معرّف نوع الملف. **متغيّرش**')}
${row('schemaVersion', 'رقم', q(String(SCHEMA_VERSION)), 'نسخة الصيغة. **متغيّرش**')}
${row('animation', 'كائن', '-', 'كل بيانات الحركة (تحته)')}

### animation

${HEAD}
${row('name', 'نص', '1–60 حرف', 'اسم الحركة كما يظهر في اللوحة')}
${row('aspect', 'نص', qlist(ASPECT), 'نسبة الكارت: عرض:ارتفاع. §4:5§ هو الافتراضي، و§3:2§/§16:9§ للكروت العريضة')}
${row('durationMs', 'رقم', '1000–20000', 'مدة الحركة الكلية بالمللي ثانية')}
${row('loop', 'boolean', 'true / false', 'الكارت يعيد الحركة بلا نهاية (مناسب لـ pulse/float/glowShift)')}
${row('status', 'نص', qlist(STATUS), 'حالة العرض. الاستيراد بيتجاهلها وبيعمل مسودة')}
${row('fit', 'نص', qlist(FIT), 'إزاي الحركة تتظبط جوه الكارت: §contain§ تبان كاملة والخلفية تكمّل (الافتراضي)، §cover§ تملأ الكارت وتقص الجناب. اختياري: الغياب = contain')}
${row('bannerH', 'رقم', '120–420', 'ارتفاع كارت الحركة على شاشة التطبيق (بكسل منطقي). الافتراضي 220')}
${row('bg', 'كائن', '-', 'خلفية الكارت (تحته)')}
${row('layers', 'مصفوفة', '1–12 عنصر', 'طبقات الكارت بالترتيب: أول طبقة تترسم الأول واللي بعدها فوقها')}

### animation.bg

${HEAD}
${row('type', 'نص', q('gradient') + ' / ' + q('solid'), 'تدرّج أو لون واحد. في §solid§ بيتستخدم §color§ بس')}
${row('color', 'لون', '#RRGGBB', 'لون الخلفية في حالة solid')}
${row('from', 'لون', '#RRGGBB', 'بداية التدرّج')}
${row('to', 'لون', '#RRGGBB', 'نهاية التدرّج')}
${row('angle', 'رقم', '0–360', 'زاوية التدرّج بالدرجات')}

### animation.layers[] — مشترك في كل الطبقات

${HEAD}
${row('type', 'نص', qlist(LAYER_TYPES), 'نوع الطبقة: نص / صورة / شكل')}
${row('x', 'رقم', '0–100', 'المسافة من **يسار** الكارت كنسبة من عرضه (٪)')}
${row('y', 'رقم', '0–100', 'المسافة من **فوق** كنسبة من ارتفاع منطقة العرض (٪)')}
${row('w', 'رقم', '1–100', 'العرض كنسبة من عرض الكارت (٪)')}
${row('h', 'رقم', '1–100', 'الارتفاع كنسبة من عرض الكارت (٪). للصور والأشكال؛ النص بياخد ارتفاعه من محتواه')}
${row('rotate', 'رقم', '-180–180', 'دوران الطبقة بالدرجات')}
${row('opacity', 'رقم', '0–1', 'شفافية ثابتة للطبقة (1 = كامل الظهور)')}
${row('anim', 'كائن', '-', 'حركة الطبقة (تحته)')}

### طبقة النص — مفاتيح إضافية

${HEAD}
${row('text', 'نص', '0–200 حرف', 'النص المعروض. ممنوع HTML: أي §<§ أو §>§ = رفض')}
${row('fontFamily', 'نص', qlist(FONT), 'الخط. الافتراضي IBM Plex Sans Arabic')}
${row('fontSize', 'رقم', '2–40', 'حجم الخط **كنسبة من عرض الكارت (٪)**، مش بكسل: 7 ≈ 27px على شاشة 390px')}
${row('fontWeight', 'رقم', '100–900', 'سُمك الخط (400 عادي، 700 عريض، 800 ثقيل)')}
${row('color', 'لون', '#RRGGBB', 'لون النص')}
${row('align', 'نص', qlist(ALIGN), 'محاذاة النص جوه عرض الطبقة')}
${row('lineHeight', 'رقم', '0.8–2.4', 'تباعد السطور (مضاعف حجم الخط)')}

### طبقة الصورة — مفاتيح إضافية

${HEAD}
${row('url', 'نص', 'https + دومين ' + IMG_HOSTS.join(' / '), 'رابط الصورة. لازم https ومن دومين مسموح، وإلا الملف مرفوض')}
${row('radius', 'رقم', '0–100', 'استدارة الأركان (٪ من العرض؛ 50 = دايرة كاملة لو مربعة)')}
${row('objectFit', 'نص', qlist(FIT), '§cover§ يملأ ويقص، §contain§ يظهر الصورة كاملة')}

### طبقة الشكل — مفاتيح إضافية

${HEAD}
${row('shape', 'نص', qlist(SHAPE), 'مستطيل / دايرة / خط')}
${row('fill', 'لون', '#RRGGBB', 'لون الشكل')}
${row('radius', 'رقم', '0–100', 'استدارة أركان المستطيل')}

### animation.layers[].anim — حركة الطبقة

${HEAD}
${row('type', 'نص', qlist(ANIM_DOC), 'نوع الحركة (الجدول تحت)')}
${row('delayMs', 'رقم', '0–20000', 'تأخير بداية الحركة من لحظة ظهور الكارت (مللي ثانية)')}
${row('durationMs', 'رقم', '100–20000', 'مدة الحركة نفسها (مللي ثانية)')}
${row('easing', 'نص', qlist(EASE), 'منحنى السرعة. الافتراضي §cubic-bezier(.2,.8,.2,1)§')}
${row('loop', 'boolean', 'true / false', 'الحركة تتكرر بلا نهاية بدل مرة واحدة')}

## أنواع الحركة

${animTypesTable()}

## نموذج الحركة (إزاي التوقيت بيتحسب)

- كل الطبقات بتبدأ من نفس اللحظة (لحظة ظهور الكارت). مفيش تايم لاين مشترك: الترتيب بيتعمل بـ §delayMs§ لكل طبقة على حدة.
- الطبقة تبدأ عند §delayMs§ وتخلص عند §delayMs + durationMs§.
- الحركة بتثبت على آخر حالة بعد ما تخلص (fill-mode: both)، فمفيش رجوع مفاجئ.
- خلي آخر طبقة تخلص في حدود §durationMs§ الكارت، وإلا الكارت بيخلص والحركة لسه شغالة.
- §loop: true§ على مستوى الطبقة = تكرار لا نهائي. §loop: true§ على مستوى الحركة = الكارت كله بيعيد. الأفضل تخلي الحركة الكلية §false§ للعروض الترويجية، وتستخدم التكرار بس للعناصر التزيينية (نبضة/عوم/توهج).
- ترتيب مقترح: تأخير 0 / 200 / 350 / 500 مللي، ومدة 600–900 مللي لكل طبقة.
- §bannerH§ ارتفاع الكارت بالبكسل، و§aspect§ نسبة منطقة العرض جواه. المسرح بيتظبط جوه الكارت على النسبة دي: §fit: contain§ (الافتراضي) بيخلي الحركة تبان كاملة وباقي الكارت ياخد لون §bg§، و§fit: cover§ بيملأ الكارت كله ويقص الجناب. كل المقاسات النسبية (الخط والاستدارة) بتتقاس من أصغر بُعد في المسرح، مش من عرض الكارت.
- كل الحركة بـ transform / opacity / clip-path بس: مفيش فيديو ولا GIF، ومفيش حاجة بتغيّر تخطيط الصفحة (فمفيش قفزات).
- لو النظام طالب تقليل الحركة (reduced motion) التطبيق بيوقف الحركة، فمتعتمدش على الحركة عشان توصل معلومة أساسية.

## اللي مينفعش يتغيّر
- §kind§ و §schemaVersion§: تغييرهم = الملف مرفوض.
- أسماء المفاتيح وقيمها المسموحة (زيادة مفتاح أو تغيير اسم = رفض).
- الملف مفيهوش §id§ ولا تواريخ عن قصد: الاستيراد بيعمل عنصر جديد دايمًا، فمفيش تعارض مع عناصر موجودة.
- أي نص فيه §<§ أو §>§ بيترفض (ممنوع HTML/سكربت).

## مثال صغير صالح (طبقتين)

${jsonBlock(example)}

## الملف نفسه (ده اللي بيتعدّل)

${jsonBlock(file)}
`;
  return unfence(md);
}

export function offerToMarkdown(offer) {
  const file = offerToFile(offer);
  const o = file.offer;
  const example = {
    kind: KIND_OFFER,
    schemaVersion: SCHEMA_VERSION,
    offer: {
      type: 'text',
      title: 'خصم ٢٠٪ على الصيانة',
      text: 'العرض ساري آخر الأسبوع',
      badge: 'عرض',
      btnLabel: 'احجز',
      dest: 'tab:fix',
      active: false,
    },
  };
  const md = `# ${o.title || 'عرض'} — ملف عرض قابل للتعديل

ده ملف عرض واحد من لوحة متجر **المتخصص** (تطبيق أندرويد + لوحة تحكم ويب).
العرض بيظهر للعميل كبانر في الصفحة الرئيسية، أو كصورة خلفية للتطبيق، أو في شرائح العرض.
الملف **مستند ذاتي الشرح**: فيه وصف كل مفتاح ومداه، وفي الآخر الـ JSON نفسه.
أي وكيل يقدر يعدّل الـ JSON ويستورده تاني في اللوحة (صفحة «العروض» ← «استيراد»)، والاستيراد بيعمل **مسودة جديدة** ومش بينشر للعملاء.

## إزاي تستخدم الملف
1. عدّل الكائن اللي في بلوك الـ JSON اللي في آخر الملف، من غير ما تغيّر أو تضيف مفاتيح.
2. سيب بلوك الكود زي ما هو: الأسطر اللي فيها شرطات مائلة (fence) فوق الكائن وتحته متغيّرهاش.
3. أي مفتاح غريب أو قيمة خارج المدى = الملف مرفوض كله برسالة عربية، ومفيش أي تغيير.

## مرجع الحقول

### الجذر

${HEAD}
${row('kind', 'نص ثابت', q(KIND_OFFER), 'معرّف نوع الملف. **متغيّرش**')}
${row('schemaVersion', 'رقم', q(String(SCHEMA_VERSION)), 'نسخة الصيغة. **متغيّرش**')}
${row('offer', 'كائن', '-', 'كل بيانات العرض (تحته)')}

### offer

${HEAD}
${row('type', 'نص', q('text') + ' / ' + q('image'), 'عرض نصي (بطاقة بكلام وزر) أو عرض بصورة')}
${row('title', 'نص', '0–120 حرف', 'العنوان. **مطلوب** لو النوع §text§')}
${row('text', 'نص', '0–300 حرف', 'السطر التوضيحي. **مطلوب** لو النوع §text§')}
${row('badge', 'نص', '0–40 حرف', 'شارة صغيرة فوق العنوان (مثال: «عرض» أو «جديد»). سيبة فاضي لو مش عايزها')}
${row('btnLabel', 'نص', '0–40 حرف', 'نص الزر (للعرض النصي)')}
${row('image', 'نص', 'https + دومين ' + IMG_HOSTS.join(' / '), 'رابط الصورة. **مطلوب** لو النوع §image§، ولازم https ودومين مسموح')}
${row('caption', 'نص', '0–120 حرف', 'سطر قصير بيتكتب فوق الصورة')}
${row('dest', 'نص', qlist(DEST_KEYS) + ' أو فاضي', 'الصفحة اللي تفتح لما العميل يدوس. فاضي = الأقسام')}
${row('hero', 'boolean', 'true / false', 'يظهر في شرائح العرض الكبيرة أعلى الرئيسية')}
${row('appBg', 'boolean', 'true / false', 'يستخدم الصورة كخلفية للتطبيق كله (صور بس). افتراضي false')}
${row('bgOverlayColor', 'لون', '#RRGGBB', 'لون طبقة التعتيم فوق صورة الخلفية')}
${row('bgOverlayOpacity', 'رقم', '0–100', 'قوة التعتيم **٪**: 0 = الصورة زي ما هي، 100 = مغطاة بالكامل. افتراضي 0')}
${row('bgTextColor', 'نص', q('dark') + ' / ' + q('light'), 'لون نص واجهة التطبيق فوق الخلفية (العنوان والترحيب وعناوين الأقسام و«عرض الكل»). افتراضي §dark§')}
${row('active', 'boolean', 'true / false', 'ظاهر للعملاء أو مخفي. الاستيراد بيحط مسودة (false) دايمًا')}

## قواعد مهمة
- عرض من نوع §image§ لازم يكون فيه §image§ صالح؛ عرض §text§ لازم يكون فيه §title§ و §text§.
- §appBg§ بيشتغل مع صور بس. لما يشتغل، الصورة بتتحول خلفية للتطبيق، و§bgOverlayOpacity§ هي أداة التعتيم الوحيدة، و§bgTextColor§ بيغيّر لون نص الواجهة فوقها. لون النص **مش بيتغيّر أوتوماتيك**، ده اختيار.
- الاستيراد بيعمل عنصر جديد بحالة مخفية، ومش بينشر ومش بيلمس العروض الموجودة. النشر خطوة يدوية من اللوحة.
- الملف مفيهوش §id§ ولا تواريخ ولا §imagePublicId§: استيراد نفس الملف مرتين بيعمل عرضين منفصلين، وده مقصود.
- النص ممنوع فيه §<§ أو §>§ (مفيش HTML/سكربت).

## مثال صغير صالح

${jsonBlock(example)}

## الملف نفسه (ده اللي بيتعدّل)

${jsonBlock(file)}
`;
  return unfence(md);
}

export function downloadText(filename, text) {
  try {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(url); a.remove(); } catch (e) { /* تجاهل */ } }, 1500);
    return true;
  } catch (e) { return false; }
}

export function downloadJson(filename, data) {
  return downloadText(filename, JSON.stringify(data, null, 2));
}

export function safeFileName(s) {
  const base = String(s || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 40);
  return base || 'item';
}
