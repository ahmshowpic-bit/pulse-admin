// استيراد/تصدير قسم «الأنمي» كملف واحد (JSON أو TXT) فيه كل الأنمي + المواصفات الكاملة.
// أي إيجنت خارجي يقدر يقرا الملف لوحده، يعدّل، ويرجّعه بالاستيراد من غير شرح إضافي.
// التحقق صارم: أي مفتاح مش في المواصفات أو قيمة بره الحدود = رفض الملف كله برسالة فيها مسار الحقل.
import { ASPECTS, lottieMeta } from '../anim-renderer';
import { SLOT_ID_RE, normalizeSlots, LEGACY_SLOT_HOUR } from '../anim-slots';
import { ANIME_KIND, ANIME_SCHEMA, ANIME_APP, ANIME_SPEC, ANIME_README } from './anim-spec';

const byteLen = (o) => {
  const t = typeof o === 'string' ? o : JSON.stringify(o);
  try { return new TextEncoder().encode(t).length; } catch (e) { return t.length; }
};

const MAX_BYTES = 819200; // 800KB للملف الواحد
const MAX_TOTAL_BYTES = 25165824; // 24MB لكل الأنمي في الملف
const MAX_ANIMATIONS = 60;
const MAX_CLIPS = 8; // أقصى عدد مشاهد في الأنمي الواحد
const MAX_DURATION = 40000;
const MAX_LAYERS = 300;
const HEX = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[a-zA-Z0-9-]{1,40}$/;
const STATUS = ['draft', 'live', 'paused'];
const FITS = ['contain', 'cover'];
const BGS = ['solid', 'gradient'];
const ALIGN = ['right', 'center', 'left'];
const ANCHORS = ['center', 'bottom-left', 'bottom-right'];
const SURFACES = ['home-hero'];

// وقت الظهور: any / معرّف من جدول الأوقات (s1, s2, …) / custom
const timeSlotId = (v, label) => {
  const x = String(v == null ? '' : v).trim() || 'any';
  if (x === 'any' || x === 'custom') return x;
  if (SLOT_ID_RE.test(x)) return x;
  if (LEGACY_SLOT_HOUR[x] != null) return x; // سجل قديم من النسخة اللي فاتت: بنقبله زي ما هو
  return fail(`${label}: وقت غير معروف (any / معرّف وقت من جدول الأوقات / custom)`);
};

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
  if (/[<>]/.test(v)) fail(`${label}: ممنوع رموز < >`);
  if (/javascript:/i.test(v)) fail(`${label}: ممنوع javascript:`);
  if (/[\u0000-\u001F]/.test(v)) fail(`${label}: فيه رموز تحكم مش مسموحة`);
  const s = v.normalize ? v.normalize('NFC') : v;
  if (s.length > max) fail(`${label}: أطول من ${max} حرف`);
  return s;
}

function hex(v, label, dflt) {
  if (v == null || v === '') return dflt;
  if (typeof v !== 'string' || !HEX.test(v)) fail(`${label}: لازم لون بصيغة #RRGGBB`);
  return v.toUpperCase();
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

function httpsUrl(v, label) {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || v.length > 600) fail(`${label}: رابط غير صالح`);
  let u = null;
  try { u = new URL(v); } catch (e) { fail(`${label}: مش رابط صالح`); }
  if (u.protocol !== 'https:') fail(`${label}: لازم يبدأ بـ https`);
  return v;
}

// ملف Lottie نفسه: بنتأكد إنه JSON سليم، مفيهوش expressions ولا أصول خارجية، ومش أكبر من الحد
export function lottieDataIn(raw, label) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) fail(`${label}: لازم يكون كائن JSON`);
  const j = raw;
  const v = j.v;
  if (v == null || (typeof v !== 'string' && typeof v !== 'number')) fail(`${label}: مش ملف Lottie (ناقص v)`);
  ['w', 'h', 'fr', 'ip', 'op'].forEach((k) => {
    if (!Number.isFinite(Number(j[k]))) fail(`${label}: مش ملف Lottie (ناقص ${k})`);
  });
  if (!Array.isArray(j.layers) || !j.layers.length) fail(`${label}: مفيهوش طبقات`);
  if (j.layers.length > MAX_LAYERS) fail(`${label}: فيه ${j.layers.length} طبقة، الحد ${MAX_LAYERS}`);
  if (Array.isArray(j.assets)) {
    j.assets.forEach((a, i) => {
      const u = a && typeof a.u === 'string' ? a.u : '';
      const p = a && typeof a.p === 'string' ? a.p : '';
      if (u && !/^data:/i.test(u) && !/^data:/i.test(p)) fail(`${label}.assets[${i}]: أصل خارجي (${u}) — لازم يكون مدمج`);
    });
  }
  let text = '';
  try { text = JSON.stringify(j); } catch (e) { fail(`${label}: مش JSON صالح`); }
  if (/"x"\s*:\s*"var[\s(]/.test(text) || /\$\{/.test(text)) fail(`${label}: فيه expressions — ممنوعة`);
  if (/data:text\/html/i.test(text)) fail(`${label}: فيه data:text/html`);
  return j;
}

// ملف واحد من ملفات الأنمي (الأساسي أو واحد من الـsequence)
function clipIn(raw, label, allowExtra = []) {
  obj(raw, [...CLIP_KEYS, ...allowExtra], label);
  const data = lottieDataIn(raw.data == null ? null : raw.data, `${label}.data`);
  const src = httpsUrl(raw.src, `${label}.src`);
  if (!data && !src) fail(`${label}: لازم data (ملف Lottie مدمج) أو src (رابط https)`);
  const meta = data ? lottieMeta(data) : null;
  const bytes = data ? byteLen(data) : num(raw.bytes, 1, MAX_BYTES, `${label}.bytes`, 0);
  if (bytes > MAX_BYTES) fail(`${label}.bytes: أكبر من ${MAX_BYTES}`);
  const durationMs = meta && meta.durationMs ? meta.durationMs : num(raw.durationMs, 800, MAX_DURATION, `${label}.durationMs`, 0);
  if (durationMs < 800 || durationMs > MAX_DURATION) fail(`${label}.durationMs: لازم بين 800 و ${MAX_DURATION}`);
  return {
    src,
    bytes,
    w: meta && meta.w ? meta.w : num(raw.w, 1, 2048, `${label}.w`, 0),
    h: meta && meta.h ? meta.h : num(raw.h, 1, 2048, `${label}.h`, 0),
    fps: meta && meta.fps ? meta.fps : num(raw.fps, 24, 60, `${label}.fps`, 30),
    durationMs,
    data,
  };
}

const LOTTIE_KEYS = ['src', 'bytes', 'w', 'h', 'fps', 'durationMs', 'loop', 'speed', 'transparent', 'assetsEmbedded', 'data'];

// مسار الفيديو: رابط https أو ملف مدمج في التطبيق بيبدأ بـ/
function mediaUrl(v, label, required = false) {
  if (v == null || v === '') {
    if (required) fail(`${label}: مطلوب رابط الفيديو`);
    return '';
  }
  if (typeof v !== 'string' || v.length > 600) fail(`${label}: رابط غير صالح`);
  if (v.startsWith('/')) {
    if (!/\.(mp4|webm)$/i.test(v)) fail(`${label}: لازم ملف .mp4 أو .webm`);
    return v;
  }
  let u = null;
  try { u = new URL(v); } catch (e) { fail(`${label}: مش رابط صالح`); }
  if (u.protocol !== 'https:') fail(`${label}: لازم يبدأ بـ https`);
  if (!/\.(mp4|webm)$/i.test(u.pathname)) fail(`${label}: لازم ملف .mp4 أو .webm`);
  return v;
}

// بوستر الفيديو = صورة، مش فيديو. Cloudinary بيولّده من الفيديو نفسه
// (/video/upload/so_1,w_800/<publicId>.jpg) فبنقبل دومينه حتى لو الرابط من غير امتداد.
const IMG_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;
function imgUrl(v, label) {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || v.length > 600) fail(`${label}: رابط غير صالح`);
  let u = null;
  try { u = new URL(v); } catch (e) { fail(`${label}: مش رابط صالح`); }
  if (u.protocol !== 'https:') fail(`${label}: لازم يبدأ بـ https`);
  if (/\.(mp4|webm|mov|m4v|mkv)$/i.test(u.pathname)) fail(`${label}: لازم رابط صورة (jpg / png / webp) مش فيديو`);
  if (!IMG_EXT.test(u.pathname) && u.hostname !== 'res.cloudinary.com') fail(`${label}: لازم رابط صورة (jpg / png / webp)`);
  return v;
}

function videoIn(raw, label) {
  obj(raw, VIDEO_KEYS, label);
  const src = mediaUrl(raw.src, `${label}.src`, true);
  const fallbackSrc = mediaUrl(raw.fallbackSrc, `${label}.fallbackSrc`);
  const bytes = num(raw.bytes, 1, MAX_VIDEO_BYTES, `${label}.bytes`, 0);
  if (bytes > MAX_VIDEO_BYTES) fail(`${label}.bytes: أكبر من ${MAX_VIDEO_BYTES}`);
  const durationMs = num(raw.durationMs, 800, MAX_VIDEO_MS, `${label}.durationMs`, 0);
  if (durationMs < 800 || durationMs > MAX_VIDEO_MS) fail(`${label}.durationMs: لازم بين 800 و ${MAX_VIDEO_MS}`);
  return {
    src,
    playSrc: mediaUrl(raw.playSrc, `${label}.playSrc`) || src,
    poster: imgUrl(raw.poster, `${label}.poster`),
    fallbackSrc,
    publicId: str(raw.publicId, 200, `${label}.publicId`, ''),
    fallbackPublicId: str(raw.fallbackPublicId, 200, `${label}.fallbackPublicId`, ''),
    bytes,
    w: num(raw.w, 1, 1920, `${label}.w`, 0),
    h: num(raw.h, 1, 1920, `${label}.h`, 0),
    durationMs,
    loop: bool(raw.loop, `${label}.loop`, true),
    muted: bool(raw.muted, `${label}.muted`, true),
    transparent: bool(raw.transparent, `${label}.transparent`, false),
  };
}
const CLIP_KEYS = ['src', 'bytes', 'w', 'h', 'fps', 'durationMs', 'data'];
const VIDEO_KEYS = ['src', 'playSrc', 'poster', 'fallbackSrc', 'publicId', 'fallbackPublicId', 'bytes', 'w', 'h', 'durationMs', 'loop', 'muted', 'transparent'];
const MAX_VIDEO_BYTES = 52428800; // 50MB
const MAX_VIDEO_MS = 120000; // 120 ثانية
const BG_KEYS = ['type', 'color', 'from', 'to', 'angle'];
const OV_KEYS = ['enabled', 'title', 'subtitle', 'badge', 'bubble', 'color', 'align', 'x', 'y'];
const ROLES = ['greeting', 'idle'];
const BOX_KEYS = ['x', 'y', 'w', 'h', 'anchor'];
const PLACE_KEYS = ['surface', 'order'];
const SRC_KEYS = ['author', 'license', 'url'];
const ANIME_KEYS = ['id', 'name', 'role', 'asset', 'timeSlot', 'fromHour', 'toHour', 'status', 'aspect', 'fit', 'bannerH', 'bg', 'lottie', 'sequence', 'video', 'overlay', 'lottieBox', 'placement', 'source', 'createdAt', 'updatedAt'];

export function animeIn(raw, at) {
  const label = at == null ? 'الأنمي' : `animations[${at}]`;
  obj(raw, ANIME_KEYS, label);

  const bgRaw = raw.bg == null ? {} : obj(raw.bg, BG_KEYS, `${label}.bg`);
  const ltRaw = raw.lottie == null ? {} : obj(raw.lottie, LOTTIE_KEYS, `${label}.lottie`);
  const ovRaw = raw.overlay == null ? {} : obj(raw.overlay, OV_KEYS, `${label}.overlay`);
  const boxRaw = raw.lottieBox == null ? {} : obj(raw.lottieBox, BOX_KEYS, `${label}.lottieBox`);
  const plRaw = raw.placement == null ? {} : obj(raw.placement, PLACE_KEYS, `${label}.placement`);
  const srcRaw = raw.source == null ? {} : obj(raw.source, SRC_KEYS, `${label}.source`);

  const asset = one(raw.asset, ['lottie', 'video'], `${label}.asset`, 'lottie');
  const isVideo = asset === 'video';
  const vRaw = raw.video == null ? null : raw.video;
  if (isVideo && !vRaw) fail(`${label}.video: مطلوب للأنمي من نوع فيديو`);

  // الأنمي ممكن يكون أكتر من ملف ورا بعض (sequence): الأساسي في lottie والباقي في sequence
  const seqRaw = isVideo ? [] : (raw.sequence == null ? [] : raw.sequence);
  if (!Array.isArray(seqRaw)) fail(`${label}.sequence: لازم قايمة`);
  if (seqRaw.length > MAX_CLIPS - 1) fail(`${label}.sequence: أقصى ${MAX_CLIPS - 1} مشهد إضافي`);
  const first = isVideo ? null : clipIn(ltRaw, `${label}.lottie`, ['loop', 'speed', 'transparent', 'assetsEmbedded']);
  const rest = seqRaw.map((c, i) => clipIn(c, `${label}.sequence[${i}]`));
  const clips = isVideo ? [] : [first, ...rest];
  const bytes = clips.reduce((n, c) => n + c.bytes, 0);
  if (bytes > MAX_BYTES) fail(`${label}.lottie.bytes: مجموع الملفات ${bytes} أكبر من ${MAX_BYTES}`);
  const durationMs = clips.reduce((n, c) => n + c.durationMs, 0);
  if (durationMs > MAX_DURATION) fail(`${label}.lottie.durationMs: مجموع المدة ${durationMs} أكبر من ${MAX_DURATION}`);
  const video = isVideo ? videoIn(vRaw, `${label}.video`) : { src: '', playSrc: '', poster: '', fallbackSrc: '', publicId: '', fallbackPublicId: '', bytes: 0, w: 0, h: 0, durationMs: 0, loop: true, muted: true, transparent: false };

  const out = {
    name: str(raw.name, 60, `${label}.name`, 'أنمي'),
    role: one(raw.role, ROLES, `${label}.role`, 'idle'),
    asset,
    timeSlot: timeSlotId(raw.timeSlot, `${label}.timeSlot`),
    fromHour: num(raw.fromHour, 0, 23, `${label}.fromHour`, 5),
    toHour: num(raw.toHour, 0, 23, `${label}.toHour`, 11),
    status: one(raw.status, STATUS, `${label}.status`, 'draft'),
    aspect: one(raw.aspect, ASPECTS, `${label}.aspect`, '3:2'),
    fit: one(raw.fit, FITS, `${label}.fit`, 'contain'),
    bannerH: num(raw.bannerH, 120, 420, `${label}.bannerH`, 240),
    bg: {
      type: one(bgRaw.type, BGS, `${label}.bg.type`, 'solid'),
      color: hex(bgRaw.color, `${label}.bg.color`, '#0B0F14'),
      from: hex(bgRaw.from, `${label}.bg.from`, '#241A12'),
      to: hex(bgRaw.to, `${label}.bg.to`, '#0F1419'),
      angle: num(bgRaw.angle, 0, 360, `${label}.bg.angle`, 160),
    },
    lottie: isVideo ? { src: '', bytes: 0, w: 0, h: 0, fps: 30, durationMs: 0, loop: true, speed: 1, transparent: true, assetsEmbedded: true, data: null } : {
      ...first,
      bytes,
      durationMs,
      loop: bool(ltRaw.loop, `${label}.lottie.loop`, true),
      speed: num(ltRaw.speed, 0.25, 2, `${label}.lottie.speed`, 1),
      transparent: bool(ltRaw.transparent, `${label}.lottie.transparent`, true),
      assetsEmbedded: bool(ltRaw.assetsEmbedded, `${label}.lottie.assetsEmbedded`, true),
    },
    sequence: rest,
    video,
    lottieBox: {
      x: num(boxRaw.x, 0, 100, `${label}.lottieBox.x`, 4),
      y: num(boxRaw.y, 0, 100, `${label}.lottieBox.y`, 10),
      w: num(boxRaw.w, 5, 100, `${label}.lottieBox.w`, 46),
      h: num(boxRaw.h, 5, 100, `${label}.lottieBox.h`, 82),
      anchor: one(boxRaw.anchor, ANCHORS, `${label}.lottieBox.anchor`, 'bottom-left'),
    },
    overlay: {
      enabled: bool(ovRaw.enabled, `${label}.overlay.enabled`, true),
      title: str(ovRaw.title, 24, `${label}.overlay.title`, ''),
      subtitle: str(ovRaw.subtitle, 40, `${label}.overlay.subtitle`, ''),
      badge: str(ovRaw.badge, 16, `${label}.overlay.badge`, ''),
      bubble: str(ovRaw.bubble, 40, `${label}.overlay.bubble`, ''),
      color: hex(ovRaw.color, `${label}.overlay.color`, '#FFFFFF'),
      align: one(ovRaw.align, ALIGN, `${label}.overlay.align`, 'right'),
      x: num(ovRaw.x, 0, 100, `${label}.overlay.x`, 96),
      y: num(ovRaw.y, 0, 100, `${label}.overlay.y`, 38),
    },
    placement: {
      surface: one(plRaw.surface, SURFACES, `${label}.placement.surface`, 'home-hero'),
      order: num(plRaw.order, 1, 20, `${label}.placement.order`, 1),
    },
    source: {
      author: str(srcRaw.author, 80, `${label}.source.author`, ''),
      license: str(srcRaw.license, 80, `${label}.source.license`, ''),
      url: httpsUrl(srcRaw.url, `${label}.source.url`),
    },
  };

  const id = raw.id == null ? '' : String(raw.id);
  if (id && !ID_RE.test(id)) fail(`${label}.id: حروف إنجليزي وأرقام وشرطة، 1–40`);
  return { id, value: out };
}

// الملف كله: kind + schemaVersion + animations. أي خطأ = رفض الملف كله.
export function animeFileIn(text) {
  let raw = null;
  try { raw = JSON.parse(String(text || '')); } catch (e) { return { ok: false, error: 'الملف مش JSON صالح' }; }
  try {
    obj(raw, ['kind', 'schemaVersion', 'importMode', 'exportedAt', 'animations', 'slots', '_readme', 'app', 'spec'], 'الملف');
    const slotCheck = normalizeSlots(raw.slots);
    if (slotCheck.error) fail(`slots: ${slotCheck.error}`);
    if (raw.kind !== ANIME_KIND) fail(`kind: لازم يكون ${ANIME_KIND}`);
    if (Number(raw.schemaVersion) !== ANIME_SCHEMA) fail(`schemaVersion: لازم ${ANIME_SCHEMA}`);
    const mode = one(raw.importMode, ['merge', 'replace'], 'importMode', 'merge');
    if (!Array.isArray(raw.animations)) fail('animations: لازم قايمة');
    if (!raw.animations.length) fail('animations: الملف مفيهوش أنمي');
    if (raw.animations.length > MAX_ANIMATIONS) fail(`animations: أكتر من ${MAX_ANIMATIONS}`);
    let total = 0;
    const animations = raw.animations.map((a, i) => {
      const r = animeIn(a, i);
      total += r.value.lottie.bytes;
      return r;
    });
    if (total > MAX_TOTAL_BYTES) fail(`animations: حجم الأنمي كله أكبر من ${Math.round(MAX_TOTAL_BYTES / 1048576)} ميجا`);
    return { ok: true, value: { importMode: mode, animations, slots: slotCheck.slots } };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message };
    return { ok: false, error: `الملف مرفوض: ${String((e && e.message) || e)}` };
  }
}

// التصدير: نفس الشكل بالظبط — المواصفات + كل الأنمي بملفاتها مدمجة، يتقرا لوحده بره اللوحة
export function animeFileOut(anims, opts = {}) {
  const list = (anims || [])
    .filter((a) => a && (a.asset === 'video' ? !!(a.video && a.video.src) : !!(a.lottie && (a.lottie.data || a.lottie.src))))
    .map((a) => {
      const { createdAt, updatedAt, ...rest } = a;
      const lt = { ...(rest.lottie || {}) };
      if (rest.asset !== 'video' && !lt.data && !lt.src) return null;
      return { id: a.id, ...rest, lottie: lt };
    })
    .filter(Boolean);
  return {
    kind: ANIME_KIND,
    schemaVersion: ANIME_SCHEMA,
    exportedAt: new Date().toISOString(),
    importMode: opts.importMode === 'replace' ? 'replace' : 'merge',
    _readme: ANIME_README,
    app: ANIME_APP,
    spec: ANIME_SPEC,
    animations: list,
    slots: normalizeSlots(opts.slots).slots,
  };
}

// نص الملف النهائي: الهيكل والمواصفات مقروءة بسطر ورا سطر، وملفات Lottie نفسها مضغوطة في سطر واحد
// (لو سيبناها متزوقة، ملف 800 كيلوبايت بيتحول لـ3 ميجا نص)
export function animeFileText(file) {
  const blobs = [];
  const json = JSON.stringify(file, (k, v) => {
    if (k === 'data' && v && typeof v === 'object') {
      blobs.push(JSON.stringify(v));
      return `@@LOTTIE${blobs.length - 1}@@`;
    }
    return v;
  }, 2);
  return json.replace(/"@@LOTTIE(\d+)@@"/g, (m, i) => blobs[Number(i)] || 'null');
}

export function downloadText(name, text) {
  try {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1200);
    return true;
  } catch (e) { return false; }
}

export { byteLen };
export const safeFileName = (s) => String(s || 'anime').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'anime';
export const KB = (n) => Math.max(1, Math.round((Number(n) || 0) / 1024));
