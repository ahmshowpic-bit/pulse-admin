/* anim-slots.js — جدول أوقات اليوم
   نفس الملف بالحرف في اللوحة (src) والتطبيق (src). مفيش نسختين.
   كل وقت ليه بداية ونهاية بساعات كاملة (0–23)، والتطبيق بيختار الوقت من ساعة الجهاز نفسه — مفيش سيرفر.
   الجدول اللي تحت هو الافتراضي المدمج. اللي بيتعدل من اللوحة بيتحفظ في settings/animeSlots
   وبيوصل للتطبيق مع باقي الإعدادات، ولو مش موجود أو بايظ التطبيق بيرجع للجدول ده. */

export const DEFAULT_SLOTS = [
  { id: 's1', label: 'صحوة من السرير', from: 5, to: 8 },
  { id: 's2', label: 'مشي/فطار', from: 8, to: 12 },
  { id: 's3', label: 'قاعدة بالموبايل + ننة', from: 12, to: 17 },
  { id: 's4', label: 'شاي وتتاوب', from: 17, to: 21 },
  { id: 's5', label: 'تجهيز للنوم', from: 21, to: 23 },
  { id: 's6', label: 'نوم', from: 23, to: 5 },
];

export const SLOT_ID_RE = /^s\d{1,2}$/;
export const MAX_SLOTS = 12;
export const MAX_SLOT_LABEL = 40;

export const pad2 = (h) => String(h).padStart(2, '0');
export const hhmm = (h) => `${pad2(h)}:00`;
// الأرقام مع الشرطة بتتقلب في العربي من غير عزل اتجاه (LRI…PDI) — من غيرها 05:00–08:00 بتطلع 08:00–05:00
export const slotRange = (s) => `\u2066${hhmm(s.from)}–${hhmm(s.to)}\u2069`;
export const slotLength = (s) => ((((s.to - s.from) % 24) + 24) % 24) || 24;
// نص ساعة المنتصف: بستخدمه عشان ألاقي أقرب وقت لما مفيش أنمي للوقت الحالي
export const slotCenter = (s) => (s ? (s.from + Math.floor(slotLength(s) / 2)) % 24 : 0);

const hour = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 23 ? n : null;
};

// الوقت بيشمل ساعة البداية ومايشملش ساعة النهاية. لو النهاية أصغر من البداية يبقى الوقت بيلف على اليوم
export function inRange(from, to, h) {
  const x = ((Math.floor(Number(h) || 0) % 24) + 24) % 24;
  const f = hour(from);
  const t = hour(to);
  if (f == null || t == null || f === t) return true;
  return f < t ? (x >= f && x < t) : (x >= f || x < t);
}

// جدول جاي من السيرفر (object أو array) → { slots, error }. أي خطأ = نرجع للافتراضي
export function normalizeSlots(raw) {
  let list = raw;
  if (list && !Array.isArray(list) && typeof list === 'object') {
    list = Object.entries(list).map(([id, v]) => ({ id, ...(v || {}) }));
  }
  if (!Array.isArray(list) || !list.length) return { slots: DEFAULT_SLOTS, error: '' };
  if (list.length > MAX_SLOTS) return { slots: DEFAULT_SLOTS, error: `أقصى عدد أوقات ${MAX_SLOTS}` };
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const r = list[i] || {};
    const id = String(r.id || '').trim();
    if (!SLOT_ID_RE.test(id)) return { slots: DEFAULT_SLOTS, error: `الوقت رقم ${i + 1}: معرّف غلط` };
    if (seen.has(id)) return { slots: DEFAULT_SLOTS, error: `الوقت رقم ${i + 1}: معرّف مكرر` };
    seen.add(id);
    const from = hour(r.from);
    const to = hour(r.to);
    if (from == null || to == null) return { slots: DEFAULT_SLOTS, error: `الوقت رقم ${i + 1}: الساعات لازم 0–23 بساعات كاملة` };
    if (from === to) return { slots: DEFAULT_SLOTS, error: `الوقت رقم ${i + 1}: البداية والنهاية متساويين` };
    const label = String(r.label || '').trim().slice(0, MAX_SLOT_LABEL) || `وقت ${i + 1}`;
    out.push({ id, label, from, to });
  }
  out.sort((a, b) => a.from - b.from);
  return { slots: out, error: '' };
}

export const slotById = (slots, id) => (slots || []).find((s) => s.id === id) || null;

// أوقات النسخة القديمة (morning / day / evening / night): بنحوّلها لأقرب وقت في الجدول
// بدل ما نرفض السجل القديم أو نخليه يختفي من التطبيق
export const LEGACY_SLOT_HOUR = { morning: 8, day: 14, evening: 19, night: 1 };
export function legacySlotId(slots, id) {
  const h = LEGACY_SLOT_HOUR[id];
  if (h == null) return null;
  const list = Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS;
  const inside = list.find((s) => inRange(s.from, s.to, h));
  if (inside) return inside.id;
  let best = null;
  let bd = 99;
  list.forEach((s) => { const c = slotCenter(s); const d = Math.min(Math.abs(c - h), 24 - Math.abs(c - h)); if (d < bd) { bd = d; best = s.id; } });
  return best;
}
export const slotByIdOrLegacy = (slots, id) => slotById(slots, id) || slotById(slots, legacySlotId(slots, id));

export function slotOfHour(slots, h) {
  const list = Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS;
  const hit = list.find((s) => inRange(s.from, s.to, h));
  return hit ? hit.id : (list[0] ? list[0].id : null);
}

export function slotLabel(slots, id) {
  if (!id || id === 'any') return 'أي وقت';
  if (id === 'custom') return 'وقت مخصص';
  const s = slotById(Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS, id);
  return s ? `${s.label} (${slotRange(s)})` : 'وقت غير موجود في الجدول';
}

// خيارات المحرر: أي وقت + أوقات الجدول + وقت مخصص
export const slotOptions = (slots) => [['any', 'أي وقت'], ...(Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS).map((s) => [s.id, `${s.label} (${slotRange(s)})`]), ['custom', 'وقت مخصص']];
