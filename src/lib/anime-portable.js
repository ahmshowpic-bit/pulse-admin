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
const ANIME_KEYS = ['id', 'name', 'role', 'asset', 'timeSlot', 'fromHour', 'toHour', 'status', 'aspect', 'fit', 'bannerH', 'bg', 'lottie', 'sequence', 'video', 'overlay', 'lottieBox', 'placement', 'source', 'createdAt', 'updatedAt', 'logic'];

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



// ── الفيديو اللي التطبيق بيطلبه: مقاس ثابت، وهامش آمن محسوب من مقاس البانر الحقيقي
const APP_BANNER = { screenW: 412, bannerW: 372, bannerH: 209 };
const VIDEO_SPEC = { w: 1920, h: 1080, minW: 1280, minH: 720, fps: 30, maxDurationMs: 120000, maxBytes: 52428800, format: 'mp4', codec: 'H.264', audio: false };
const PALETTE = { primary: '#FF7A28' };

const layerNames = (data, max = 8) => {
  const ls = data && Array.isArray(data.layers) ? data.layers : [];
  return ls.map((l) => (l && typeof l.nm === 'string' ? l.nm.trim() : '')).filter(Boolean).slice(0, max);
};

// ── logic: وصف الإعلان بلغة تفهمها أي أداة خارجية (Muse / أي AI) وتعرف تعمل منه فيديو أو إعلان جديد
const AR_NAME = { greeting: 'ترحيب', idle: 'وقت الخمول' };
const SLOT_AR = { any: 'أي وقت', custom: 'وقت مخصص' };

export function animLogic(a, opts = {}) {
  const lt = (a && a.lottie) || {};
  const vd = (a && a.video) || {};
  const ov = (a && a.overlay) || {};
  const bg = (a && a.bg) || {};
  const isVideo = a && a.asset === 'video';
  const clips = [];
  if (!isVideo && lt && (lt.data || lt.src)) clips.push(lt);
  ((a && a.sequence) || []).forEach((c) => { if (c && (c.data || c.src)) clips.push(c); });
  let at = 0;
  const scenes = clips.map((c, i) => {
    const dur = Number(c.durationMs) || 0;
    const sc = {
      index: i + 1,
      fromMs: at,
      toMs: at + dur,
      durationMs: dur,
      asset: 'lottie',
      size: { w: Number(c.w) || 0, h: Number(c.h) || 0 },
      fps: Number(c.fps) || 30,
      text: { title: ov.title || '', subtitle: ov.subtitle || '', badge: ov.badge || '' },
      colors: { background: bg.type === 'gradient' ? [bg.from, bg.to] : [bg.color], text: ov.color || '#FFFFFF' },
    };
    at += dur;
    return sc;
  });
  if (isVideo && vd.src) {
    scenes.push({
      index: scenes.length + 1,
      fromMs: 0,
      toMs: Number(vd.durationMs) || 0,
      durationMs: Number(vd.durationMs) || 0,
      asset: 'video',
      size: { w: Number(vd.w) || 0, h: Number(vd.h) || 0 },
      text: { title: '', subtitle: '', badge: '' },
      colors: { background: bg.type === 'gradient' ? [bg.from, bg.to] : [bg.color], text: ov.color || '#FFFFFF' },
    });
  }
  const totalMs = scenes.reduce((n, s) => n + (Number(s.durationMs) || 0), 0);
  const nameAr = String((a && a.name) || 'إعلان');
  const kindAr = isVideo ? 'فيديو' : (clips.length ? 'Lottie' : 'نص وخلفية');
  const roleAr = AR_NAME[(a && a.role) || 'idle'] || 'إعلان';
  const slotAr = SLOT_AR[(a && a.timeSlot) || 'any'] || `وقت ${(a && a.timeSlot) || ''}`;
  const win = `${Number(a && a.fromHour) || 0}:00–${Number(a && a.toHour) || 0}:00`;
  const textsAr = [ov.title, ov.subtitle, ov.badge].filter(Boolean);
  const briefAr = [
    `إعلان «${nameAr}» — ${kindAr} بيظهر في ${(a && a.placement && a.placement.surface) === 'home-hero' ? 'بانر الرئيسية' : 'الرئيسية'}.`,
    `دوره ${roleAr}، ووقت ظهوره ${slotAr} (${win}).`,
    `النسبة ${(a && a.aspect) || '16:9'} والملء ${(a && a.fit) === 'cover' ? 'يغطي الكادر' : 'يدخل بالكامل'}، وارتفاع الكارت ${Number(a && a.bannerH) || 240} بكسل.`,
    scenes.length ? `فيه ${scenes.length} مشهد بمدة إجمالية ${Math.round(totalMs / 100) / 10} ثانية.` : 'مفيش أصل متحرك — نص وخلفية بس.',
    textsAr.length ? `النصوص: ${textsAr.join(' · ')}.` : 'من غير نص فوق الإعلان.',
    `الألوان: خلفية ${bg.type === 'gradient' ? `${bg.from} إلى ${bg.to}` : (bg.color || '#0B0F14')}، ونص ${ov.color || '#FFFFFF'}.`,
  ].join(' ');
  const briefEn = [
    `Ad "${nameAr}" — ${isVideo ? 'video' : (clips.length ? 'Lottie animation' : 'text/background only')} shown as the home banner slide.`,
    `Role: ${(a && a.role) || 'idle'}; schedule: ${(a && a.timeSlot) || 'any'} (${win}).`,
    `Aspect ${(a && a.aspect) || '16:9'}, fit ${(a && a.fit) || 'cover'}, card height ${Number(a && a.bannerH) || 240}px.`,
    scenes.length ? `${scenes.length} scene(s), total ${Math.round(totalMs / 100) / 10}s.` : 'No animated asset; text and background only.',
    textsAr.length ? `Text: ${textsAr.join(' | ')}.` : 'No overlay text.',
    `Colors: background ${bg.type === 'gradient' ? `${bg.from} → ${bg.to}` : (bg.color || '#0B0F14')}, text ${ov.color || '#FFFFFF'}.`,
  ].join(' ');
  // مدة الفيديو المطلوب: مدة الإعلان نفسه، بين 3 و120 ثانية
  const durSec = Math.max(3, Math.min(120, Math.round(totalMs / 1000) || 10));
  // الهامش الآمن: نسبة القطع الحقيقية (fit=cover) + 5% هامش أساسي
  const contAspect = APP_BANNER.bannerW / APP_BANNER.bannerH;
  const vidAspect = VIDEO_SPEC.w / VIDEO_SPEC.h;
  const cropX = Math.max(0, 1 - vidAspect / contAspect);
  const cropY = Math.max(0, 1 - contAspect / vidAspect);
  const padX = 0.05 + cropX / 2;
  const padY = 0.05 + cropY / 2;
  const marginX = Math.round(VIDEO_SPEC.w * padX);
  const marginY = Math.round(VIDEO_SPEC.h * padY);
  const bgColor = bg.type === 'gradient' ? `${bg.from || '#241A12'} → ${bg.to || '#0F1419'}` : (bg.color || '#0B0F14');
  const textColor = ov.color || '#FFFFFF';
  const textsAr2 = [ov.title, ov.subtitle, ov.badge].filter(Boolean);
  const scenesAr = scenes.map((sc) => {
    const clip = clips[sc.index - 1] || {};
    const names = layerNames(clip.data);
    const fromS = Math.round(sc.fromMs / 100) / 10;
    const toS = Math.round(sc.toMs / 100) / 10;
    if (sc.asset === 'video') return `المشهد ${sc.index} (${fromS}–${toS} ثانية): فيديو جاهز ${sc.size.w}×${sc.size.h}.`;
    const move = names.length
      ? `حركة Lottie مقاسها ${sc.size.w}×${sc.size.h} وفيها ${names.length} طبقات (${names.join(' / ')})`
      : `حركة Lottie مقاسها ${sc.size.w}×${sc.size.h}`;
    return `المشهد ${sc.index} (${fromS}–${toS} ثانية): ${move} — المفروض تتحول فيديو بنفس الترتيب والتوقيت.`;
  });
  const scenesEn = scenes.map((sc) => {
    const clip = clips[sc.index - 1] || {};
    const names = layerNames(clip.data);
    const fromS = Math.round(sc.fromMs / 100) / 10;
    const toS = Math.round(sc.toMs / 100) / 10;
    if (sc.asset === 'video') return `Scene ${sc.index} (${fromS}-${toS}s): existing video ${sc.size.w}x${sc.size.h}.`;
    const move = names.length ? `${sc.size.w}x${sc.size.h} with ${names.length} layers (${names.join(' / ')})` : `${sc.size.w}x${sc.size.h}`;
    return `Scene ${sc.index} (${fromS}-${toS}s): animation ${move}; convert to video with the same order and timing.`;
  });
  const textLineAr = textsAr2.length ? `النصوص جوه الكادر: «${textsAr2.join('» · «')}».` : 'من غير أي نص على الكادر.';
  const textLineEn = textsAr2.length ? `Text inside the frame: "${textsAr2.join('" | "')}".` : 'No text on the frame.';
  const promptAr = [
    `اعمل فيديو إعلاني لـ«${nameAr}» بيتعرض في بانر التطبيق.`,
    `المقاس 1920×1080 بنسبة 16:9، ${VIDEO_SPEC.fps} إطار في الثانية، بدون صوت، المدة ${durSec} ثانية، ملف ${VIDEO_SPEC.format} بكوديك ${VIDEO_SPEC.codec} وأقل من ${Math.round(VIDEO_SPEC.maxBytes / 1048576)} ميجا.`,
    `الخلفية ${bgColor}، اللون الأساسي ${PALETTE.primary}، ولون النص ${textColor}.`,
    `${textLineAr} مفيش نص بيتحط فوق الفيديو في التطبيق، فكل حاجة مهمة لازم تبقى جوه الفيديو نفسه.`,
    `سيب هامش آمن ${marginX} بكسل يمين وشمال و${marginY} بكسل فوق وتحت (على مقاس 1920×1080) — البانر في التطبيق ${APP_BANNER.bannerW}×${APP_BANNER.bannerH} على شاشة ${APP_BANNER.screenW} بكسل وبيملأ الكادر، فأي حاجة بره الهامش ممكن تتقطع.`,
    scenesAr.length ? `المشاهد: ${scenesAr.join(' ')}` : 'مفيش مشاهد متحركة — خلفية ونص بس.',
  ].join(' ');
  const promptEn = [
    `Create a banner video ad for "${nameAr}" shown in the app home banner.`,
    `1920x1080 at 16:9, ${VIDEO_SPEC.fps} fps, no audio, ${durSec}s long, ${VIDEO_SPEC.format} with ${VIDEO_SPEC.codec}, under ${Math.round(VIDEO_SPEC.maxBytes / 1048576)} MB.`,
    `Background ${bgColor}, primary ${PALETTE.primary}, text color ${textColor}.`,
    `${textLineEn} The app adds no overlay text, so everything important must be inside the video itself.`,
    `Keep a safe margin of ${marginX}px left/right and ${marginY}px top/bottom at 1920x1080 — the in-app banner is ${APP_BANNER.bannerW}x${APP_BANNER.bannerH} on a ${APP_BANNER.screenW}px screen and fills the frame, so anything outside the margin may be cropped.`,
    scenesEn.length ? `Scenes: ${scenesEn.join(' ')}` : 'No animated scenes; background and text only.',
  ].join(' ');
  return {
    brief: { ar: briefAr, en: briefEn },
    scenes,
    assets: {
      lottie: clips.length
        ? { data: clips[0].data || null, src: clips[0].src || '', w: Number(clips[0].w) || 0, h: Number(clips[0].h) || 0, fps: Number(clips[0].fps) || 30, durationMs: Number(clips[0].durationMs) || 0, loop: clips[0].loop !== false, speed: Number(clips[0].speed) || 1, extraClips: clips.length - 1 }
        : null,
      video: isVideo && vd.src
        ? { src: vd.src, poster: vd.poster || '', w: Number(vd.w) || 0, h: Number(vd.h) || 0, durationMs: Number(vd.durationMs) || 0, muted: vd.muted !== false, transparent: !!vd.transparent }
        : null,
    },
    playback: {
      loop: (lt && lt.loop !== false) || (vd && vd.loop !== false),
      speed: Number(lt && lt.speed) || 1,
      aspect: (a && a.aspect) || '16:9',
      fit: (a && a.fit) || 'cover',
      placement: { surface: (a && a.placement && a.placement.surface) || 'home-hero', order: Number(a && a.placement && a.placement.order) || 1 },
    },
    specs: {
      canvas: { w: Number(lt && lt.w) || Number(vd && vd.w) || 0, h: Number(lt && lt.h) || Number(vd && vd.h) || 0 },
      aspect: (a && a.aspect) || '16:9',
      font: 'IBM Plex Sans Arabic',
      palette: {
        primary: PALETTE.primary,
        background: bg.type === 'gradient' ? bg.from || '#241A12' : (bg.color || '#0B0F14'),
        text: ov.color || '#FFFFFF',
      },
      video: {
        aspectRatio: '16/9',
        size: { w: VIDEO_SPEC.w, h: VIDEO_SPEC.h },
        minSize: { w: VIDEO_SPEC.minW, h: VIDEO_SPEC.minH },
        maxDurationMs: VIDEO_SPEC.maxDurationMs,
        maxBytes: VIDEO_SPEC.maxBytes,
        fps: VIDEO_SPEC.fps,
        format: VIDEO_SPEC.format,
        codec: VIDEO_SPEC.codec,
        audio: VIDEO_SPEC.audio,
      },
    },
    safeArea: {
      container: { screenW: APP_BANNER.screenW, w: APP_BANNER.bannerW, h: APP_BANNER.bannerH, aspect: '16:9' },
      video: { w: VIDEO_SPEC.w, h: VIDEO_SPEC.h },
      crop: { xPct: Math.round(cropX * 10000) / 100, yPct: Math.round(cropY * 10000) / 100 },
      margin: { x: marginX, y: marginY, xPct: Math.round(padX * 1000) / 10, yPct: Math.round(padY * 1000) / 10 },
      safeBox: { x: marginX, y: marginY, w: VIDEO_SPEC.w - marginX * 2, h: VIDEO_SPEC.h - marginY * 2 },
      rule: {
        ar: `أي نص أو عنصر مهم يبقى جوه الفيديو نفسه (مفيش نص فوقه في التطبيق) وجوه الصندوق الآمن ${VIDEO_SPEC.w - marginX * 2}×${VIDEO_SPEC.h - marginY * 2} بعد هامش ${marginX} بكسل من كل جنب و${marginY} من فوق وتحت.`,
        en: `All text and key elements go inside the video (the app overlays nothing) and inside the safe box ${VIDEO_SPEC.w - marginX * 2}x${VIDEO_SPEC.h - marginY * 2}, after a ${marginX}px side margin and ${marginY}px top/bottom margin.`,
      },
    },
    videoPrompt: {
      ar: promptAr,
      en: promptEn,
      params: {
        aspectRatio: '16/9', width: VIDEO_SPEC.w, height: VIDEO_SPEC.h, fps: VIDEO_SPEC.fps, durationSec: durSec,
        audio: false, format: VIDEO_SPEC.format, codec: VIDEO_SPEC.codec, maxBytes: VIDEO_SPEC.maxBytes,
        background: bg.type === 'gradient' ? { from: bg.from || '#241A12', to: bg.to || '#0F1419' } : bg.color || '#0B0F14',
        palette: { primary: PALETTE.primary, text: textColor },
        texts: textsAr2,
      },
    },
    briefVideo: {
      ar: scenesAr.length ? scenesAr.join(' ') : 'مفيش مشاهد متحركة — خلفية ونص بس، والفيديو المطلوب ثابت أو حركة بسيطة على الخلفية.',
      en: scenesEn.length ? scenesEn.join(' ') : 'No animated scenes; background and text only. The video can be static or a light background move.',
      scenes: scenes.map((sc, i) => ({ index: sc.index, fromMs: sc.fromMs, toMs: sc.toMs, durationMs: sc.durationMs, asset: sc.asset, ar: scenesAr[i], en: scenesEn[i] })),
    },
    generator: { app: ANIME_APP, schemaVersion: ANIME_SCHEMA, exportedAt: opts.exportedAt || new Date().toISOString() },
  };
}

// الملف كله: kind + schemaVersion + animations. أي خطأ = رفض الملف كله.
export function animeFileIn(text) {
  let raw = null;
  try { raw = JSON.parse(String(text || '')); } catch (e) { return { ok: false, error: 'الملف مش JSON صالح' }; }
  try {
    obj(raw, ['kind', 'schemaVersion', 'importMode', 'exportedAt', 'animations', 'slots', '_readme', 'app', 'spec', 'logic'], 'الملف');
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
      return { id: a.id, ...rest, lottie: lt, logic: animLogic({ ...a, lottie: lt }) };
    })
    .filter(Boolean);
  const exportedAt = new Date().toISOString();
  const allLogic = list.map((a) => animLogic(a, { exportedAt }));
  const firstL = allLogic[0] || null;
  const totalMs = allLogic.reduce((n, l) => n + l.scenes.reduce((m, s2) => m + (Number(s2.durationMs) || 0), 0), 0);
  const fileLogic = {
    brief: {
      ar: list.length === 1
        ? firstL.brief.ar
        : `الملف فيه ${list.length} إعلان للبانر، كل واحد في عنصر animations وله logic خاص بيه.`,
      en: list.length === 1
        ? firstL.brief.en
        : `This file contains ${list.length} banner ads; each entry under animations has its own logic block.`,
    },
    scenes: allLogic.reduce((n, l) => n + l.scenes.length, 0),
    totalDurationMs: totalMs,
    animations: list.map((a, i) => ({
      id: a.id,
      name: a.name,
      asset: a.asset,
      status: a.status,
      order: Number(a.placement && a.placement.order) || 1,
      aspect: allLogic[i].playback.aspect,
      durationMs: allLogic[i].scenes.reduce((m, s2) => m + (Number(s2.durationMs) || 0), 0),
      scenes: allLogic[i].scenes.length,
    })),
    assets: {
      lottie: firstL && firstL.assets.lottie
        ? {
          count: allLogic.filter((l) => l.assets.lottie).length,
          canvas: firstL.specs.canvas,
          fps: firstL.assets.lottie.fps,
          loop: firstL.assets.lottie.loop,
          speed: firstL.assets.lottie.speed,
          note: 'كل ملف Lottie كامل جوه animations[].lottie.data وبرضه في animations[].logic.assets.lottie.data',
        }
        : null,
      video: firstL && firstL.assets.video
        ? { count: allLogic.filter((l) => l.assets.video).length, sample: firstL.assets.video.src, w: firstL.assets.video.w, h: firstL.assets.video.h, durationMs: firstL.assets.video.durationMs }
        : null,
    },
    playback: {
      defaultAspect: (firstL && firstL.playback.aspect) || '16:9',
      surface: 'home-hero',
      loop: firstL ? firstL.playback.loop : true,
      speed: firstL ? firstL.playback.speed : 1,
      fit: firstL ? firstL.playback.fit : 'cover',
    },
    specs: {
      canvas: (firstL && firstL.specs.canvas) || { w: 0, h: 0 },
      aspect: (firstL && firstL.specs.aspect) || '16:9',
      font: 'IBM Plex Sans Arabic',
      palette: (firstL && firstL.specs.palette) || { primary: '#FF7A28', background: '#0B0F14', text: '#FFFFFF' },
      video: (firstL && firstL.specs.video) || {
        aspectRatio: '16/9', size: { w: VIDEO_SPEC.w, h: VIDEO_SPEC.h }, minSize: { w: VIDEO_SPEC.minW, h: VIDEO_SPEC.minH },
        maxDurationMs: VIDEO_SPEC.maxDurationMs, maxBytes: VIDEO_SPEC.maxBytes, fps: VIDEO_SPEC.fps,
        format: VIDEO_SPEC.format, codec: VIDEO_SPEC.codec, audio: VIDEO_SPEC.audio,
      },
    },
    safeArea: firstL ? firstL.safeArea : null,
    videoPrompt: firstL
      ? { note: 'برومبت أول إعلان في الملف؛ كل إعلان له videoPrompt خاص بيه جوه animations[].logic', ar: firstL.videoPrompt.ar, en: firstL.videoPrompt.en, params: firstL.videoPrompt.params }
      : null,
    briefVideo: firstL
      ? { note: 'وصف مشاهد أول إعلان؛ الباقي جوه animations[].logic.briefVideo', ar: firstL.briefVideo.ar, en: firstL.briefVideo.en }
      : null,
    generator: { app: ANIME_APP, schemaVersion: ANIME_SCHEMA, exportedAt },
  };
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
    logic: fileLogic,
  };
}

// نص الملف النهائي: الهيكل والمواصفات مقروءة بسطر ورا سطر، وملفات Lottie نفسها مضغوطة في سطر واحد
// (لو سيبناها متزوقة، ملف 800 كيلوبايت بيتحول لـ3 ميجا نص)
export function animeFileText(file) {
  const blobs = [];
  const seen = new WeakMap();
  const json = JSON.stringify(file, (k, v) => {
    if (k === 'data' && v && typeof v === 'object') {
      if (seen.has(v)) return `@@LOTTIE${seen.get(v)}@@`;
      blobs.push(JSON.stringify(v));
      seen.set(v, blobs.length - 1);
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
