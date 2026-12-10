// استيراد/تصدير قسم «الأنمي» كملف واحد (JSON أو TXT) فيه كل الأنمي + المواصفات الكاملة.
// أي إيجنت خارجي يقدر يقرا الملف لوحده، يعدّل، ويرجّعه بالاستيراد من غير شرح إضافي.
// التحقق صارم: أي مفتاح مش في المواصفات أو قيمة بره الحدود = رفض الملف كله برسالة فيها مسار الحقل.
import { ASPECTS } from '../anim-renderer';
import { SLOT_ID_RE, normalizeSlots, LEGACY_SLOT_HOUR } from '../anim-slots';
import { ANIME_KIND, ANIME_SCHEMA, ANIME_APP, ANIME_SPEC, ANIME_README } from './anim-spec';

const byteLen = (o) => {
  const t = typeof o === 'string' ? o : JSON.stringify(o);
  try { return new TextEncoder().encode(t).length; } catch (e) { return t.length; }
};

const MAX_TOTAL_BYTES = 52428800; // 50MB لكل الأنمي في الملف
const MAX_ANIMATIONS = 60;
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

const VIDEO_KEYS = ['src', 'playSrc', 'poster', 'fallbackSrc', 'publicId', 'fallbackPublicId', 'bytes', 'w', 'h', 'durationMs', 'loop', 'muted', 'transparent'];
const MAX_VIDEO_BYTES = 52428800; // 50MB
const MAX_VIDEO_MS = 120000; // 120 ثانية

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
const BG_KEYS = ['type', 'color', 'from', 'to', 'angle'];
const OV_KEYS = ['enabled', 'title', 'subtitle', 'badge', 'bubble', 'color', 'align', 'x', 'y', 'font', 'size', 'bg', 'shadow'];
const OV_FONTS = ['plex', 'cairo', 'tajawal'];
const ROLES = ['greeting', 'idle'];
const PLACE_KEYS = ['surface', 'order'];
const SRC_KEYS = ['author', 'license', 'url'];
const ANIME_KEYS = ['id', 'name', 'role', 'asset', 'timeSlot', 'fromHour', 'toHour', 'status', 'aspect', 'fit', 'bannerH', 'cropX', 'cropY', 'cropScale', 'cropRotate', 'bg', 'video', 'overlay', 'placement', 'source', 'createdAt', 'updatedAt', 'logic'];

// التدوير المسموح: 0 / 90 / 180 / 270 — أي رقم تاني بيتقرّب لأقرب واحدة
function rot90(v, label) {
  if (v == null || v === '') return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n % 90 !== 0) fail(`${label}: لازم 0 أو 90 أو 180 أو 270`);
  return ((n % 360) + 360) % 360;
}

export function animeIn(raw, at) {
  const label = at == null ? 'الأنمي' : `animations[${at}]`;
  if (raw && (raw.lottie != null || raw.sequence != null || raw.lottieBox != null)) {
    fail(`${label}: الإعلان ده Lottie — القسم بقى فيديو وصور بس. حوّل الملف لفيديو (mp4/webm) الأول`);
  }
  obj(raw, ANIME_KEYS, label);

  const bgRaw = raw.bg == null ? {} : obj(raw.bg, BG_KEYS, `${label}.bg`);
  const ovRaw = raw.overlay == null ? {} : obj(raw.overlay, OV_KEYS, `${label}.overlay`);
  const plRaw = raw.placement == null ? {} : obj(raw.placement, PLACE_KEYS, `${label}.placement`);
  const srcRaw = raw.source == null ? {} : obj(raw.source, SRC_KEYS, `${label}.source`);

  // الإعلان فيديو بس: Lottie اتشال خلاص
  if (raw.lottie != null || raw.sequence != null || raw.lottieBox != null) fail(`${label}: Lottie مش مدعوم — الإعلان لازم يكون فيديو (video.src)`);
  const asset = one(raw.asset, ['video'], `${label}.asset`, 'video');
  if (raw.video == null) fail(`${label}.video: مطلوب — video.src مطلوب`);
  const video = videoIn(raw.video, `${label}.video`);

  const out = {
    name: str(raw.name, 60, `${label}.name`, 'إعلان'),
    role: one(raw.role, ROLES, `${label}.role`, 'idle'),
    asset,
    timeSlot: timeSlotId(raw.timeSlot, `${label}.timeSlot`),
    fromHour: num(raw.fromHour, 0, 23, `${label}.fromHour`, 5),
    toHour: num(raw.toHour, 0, 23, `${label}.toHour`, 11),
    status: one(raw.status, STATUS, `${label}.status`, 'draft'),
    aspect: one(raw.aspect, ASPECTS, `${label}.aspect`, '16:9'),
    fit: one(raw.fit, FITS, `${label}.fit`, 'cover'),
    bannerH: num(raw.bannerH, 120, 420, `${label}.bannerH`, 240),
    // قص حر جوه كارت البانر: الموضع 0..1 والتكبير 1..3
    cropX: num(raw.cropX, 0, 1, `${label}.cropX`, 0.5),
    cropY: num(raw.cropY, 0, 1, `${label}.cropY`, 0.5),
    cropScale: num(raw.cropScale, 1, 3, `${label}.cropScale`, 1),
    // التدوير: أربع درجات بس (0/90/180/270)
    cropRotate: rot90(raw.cropRotate, `${label}.cropRotate`),
    bg: {
      type: one(bgRaw.type, BGS, `${label}.bg.type`, 'solid'),
      color: hex(bgRaw.color, `${label}.bg.color`, '#0B0F14'),
      from: hex(bgRaw.from, `${label}.bg.from`, '#241A12'),
      to: hex(bgRaw.to, `${label}.bg.to`, '#0F1419'),
      angle: num(bgRaw.angle, 0, 360, `${label}.bg.angle`, 160),
    },
    video,
    overlay: {
      enabled: bool(ovRaw.enabled, `${label}.overlay.enabled`, false),
      title: str(ovRaw.title, 24, `${label}.overlay.title`, ''),
      subtitle: str(ovRaw.subtitle, 40, `${label}.overlay.subtitle`, ''),
      badge: str(ovRaw.badge, 16, `${label}.overlay.badge`, ''),
      bubble: str(ovRaw.bubble, 40, `${label}.overlay.bubble`, ''),
      color: hex(ovRaw.color, `${label}.overlay.color`, '#FFFFFF'),
      align: one(ovRaw.align, ALIGN, `${label}.overlay.align`, 'right'),
      x: num(ovRaw.x, 0, 100, `${label}.overlay.x`, 96),
      y: num(ovRaw.y, 0, 100, `${label}.overlay.y`, 38),
      // شكل النص: الخط والحجم والخلفية والظل — كانت بتتشال عند الحفظ فترجع للافتراضي
      font: one(ovRaw.font, OV_FONTS, `${label}.overlay.font`, 'plex'),
      size: num(ovRaw.size, 3, 14, `${label}.overlay.size`, 7),
      bg: hex(ovRaw.bg, `${label}.overlay.bg`, ''),
      shadow: bool(ovRaw.shadow, `${label}.overlay.shadow`, true),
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


// ── logic: وصف الإعلان بلغة تفهمها أي أداة خارجية (Muse / أي AI) وتعرف تعمل منه فيديو أو إعلان جديد
const AR_NAME = { greeting: 'ترحيب', idle: 'وقت الخمول' };
const SLOT_AR = { any: 'أي وقت', custom: 'وقت مخصص' };

// ── مقاسات الفيديو اللي التطبيق بيطلبها + الهامش الآمن محسوب من مقاس البانر الحقيقي
const APP_BANNER = { screenW: 412, bannerW: 372, bannerH: 209 };
const VIDEO_SPEC = { w: 1920, h: 1080, minW: 1280, minH: 720, fps: 30, maxDurationMs: 120000, maxBytes: 52428800, format: 'mp4', codec: 'H.264', audio: false };
const PALETTE = { primary: '#FF7A28' };

export function animLogic(a, opts = {}) {
  const vd = (a && a.video) || {};
  const ov = (a && a.overlay) || {};
  const bg = (a && a.bg) || {};
  const hasVideo = !!vd.src;
  const durMs = Number(vd.durationMs) || 0;
  const bgColor = bg.type === 'gradient' ? `${bg.from || '#241A12'} → ${bg.to || '#0F1419'}` : (bg.color || '#0B0F14');
  const textColor = ov.color || '#FFFFFF';
  const texts = [ov.title, ov.subtitle, ov.badge].filter(Boolean);
  const scenes = hasVideo ? [{
    index: 1,
    fromMs: 0,
    toMs: durMs,
    durationMs: durMs,
    asset: 'video',
    size: { w: Number(vd.w) || 0, h: Number(vd.h) || 0 },
    fps: VIDEO_SPEC.fps,
    text: { title: ov.title || '', subtitle: ov.subtitle || '', badge: ov.badge || '' },
    colors: { background: bg.type === 'gradient' ? [bg.from, bg.to] : [bg.color], text: textColor },
  }] : [];
  const totalMs = durMs;
  const nameAr = String((a && a.name) || 'إعلان');
  const roleAr = AR_NAME[(a && a.role) || 'idle'] || 'إعلان';
  const slotAr = SLOT_AR[(a && a.timeSlot) || 'any'] || `وقت ${(a && a.timeSlot) || ''}`;
  const win = `${Number(a && a.fromHour) || 0}:00–${Number(a && a.toHour) || 0}:00`;
  const briefAr = [
    `إعلان «${nameAr}» — ${hasVideo ? 'فيديو' : 'صورة/خلفية'} بيظهر في بانر الرئيسية.`,
    `دوره ${roleAr}، ووقت ظهوره ${slotAr} (${win}).`,
    `النسبة ${(a && a.aspect) || '16:9'}، الفيديو بيملأ الكارت بالكامل (قص حر) وارتفاع الكارت ${Number(a && a.bannerH) || 240} بكسل، والجزء الظاهر من الفيديو عند ${Math.round((Number(a && a.cropX) || 0.5) * 100)}٪ أفقياً و${Math.round((Number(a && a.cropY) || 0.5) * 100)}٪ رأسياً بتكبير ${Number(a && a.cropScale) || 1}${Number(a && a.cropRotate) ? `، والفيديو متدوّر ${Number(a.cropRotate)} درجة` : ''}.`,
    hasVideo ? `مدته ${Math.round(totalMs / 100) / 10} ثانية بمقاس ${Number(vd.w) || 0}×${Number(vd.h) || 0}.` : 'مفيش فيديو — صورة وخلفية بس.',
    texts.length ? `النصوص اللي المفروض تبقى جوه الفيديو: ${texts.join(' · ')}.` : 'من غير نص على الكادر.',
    `الألوان: خلفية ${bgColor}، ونص ${textColor}.`,
  ].join(' ');
  const briefEn = [
    `Ad "${nameAr}" — ${hasVideo ? 'video' : 'image/background'} shown as the home banner slide.`,
    `Role: ${(a && a.role) || 'idle'}; schedule: ${(a && a.timeSlot) || 'any'} (${win}).`,
    `Aspect ${(a && a.aspect) || '16:9'}, video fills the card (free crop), card height ${Number(a && a.bannerH) || 240}px, visible crop at ${Math.round((Number(a && a.cropX) || 0.5) * 100)}% x / ${Math.round((Number(a && a.cropY) || 0.5) * 100)}% y, zoom ${Number(a && a.cropScale) || 1}${Number(a && a.cropRotate) ? `, rotated ${Number(a.cropRotate)}deg` : ''}.`,
    hasVideo ? `${Math.round(totalMs / 100) / 10}s long at ${Number(vd.w) || 0}x${Number(vd.h) || 0}.` : 'No video; image and background only.',
    texts.length ? `Text that must sit inside the video: ${texts.join(' | ')}.` : 'No text on the frame.',
    `Colors: background ${bgColor}, text ${textColor}.`,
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
  const textLineAr = texts.length ? `النصوص جوه الكادر: «${texts.join('» · «')}».` : 'من غير أي نص على الكادر.';
  const textLineEn = texts.length ? `Text inside the frame: "${texts.join('" | "')}".` : 'No text on the frame.';
  const sceneAr = hasVideo
    ? `المشهد 1 (0–${Math.round(totalMs / 100) / 10} ثانية): فيديو جاهز ${Number(vd.w) || 0}×${Number(vd.h) || 0} — يتعمل منه نسخة 1920×1080 بنفس الترتيب والمدة والنص.`
    : 'مفيش مشاهد متحركة — صورة وخلفية ونص بس، والفيديو المطلوب حركة بسيطة على الصورة أو ثابت.';
  const sceneEn = hasVideo
    ? `Scene 1 (0-${Math.round(totalMs / 100) / 10}s): existing video ${Number(vd.w) || 0}x${Number(vd.h) || 0}; recreate it at 1920x1080 with the same order, timing and text.`
    : 'No moving scenes; image, background and text only. The video can be a slow move on the image or a static frame.';
  const promptAr = [
    `اعمل فيديو إعلاني لـ«${nameAr}» بيتعرض في بانر التطبيق.`,
    `المقاس 1920×1080 بنسبة 16:9، ${VIDEO_SPEC.fps} إطار في الثانية، بدون صوت، المدة ${durSec} ثانية، ملف ${VIDEO_SPEC.format} بكوديك ${VIDEO_SPEC.codec} وأقل من ${Math.round(VIDEO_SPEC.maxBytes / 1048576)} ميجا.`,
    `الخلفية ${bgColor}، اللون الأساسي ${PALETTE.primary}، ولون النص ${textColor}.`,
    `${textLineAr} مفيش نص بيتحط فوق الفيديو في التطبيق، فكل حاجة مهمة لازم تبقى جوه الفيديو نفسه.`,
    `سيب هامش آمن ${marginX} بكسل يمين وشمال و${marginY} بكسل فوق وتحت (على مقاس 1920×1080) — البانر في التطبيق ${APP_BANNER.bannerW}×${APP_BANNER.bannerH} على شاشة ${APP_BANNER.screenW} بكسل وبيملأ الكادر، فأي حاجة بره الهامش ممكن تتقطع.`,
    sceneAr,
  ].join(' ');
  const promptEn = [
    `Create a banner video ad for "${nameAr}" shown in the app home banner.`,
    `1920x1080 at 16:9, ${VIDEO_SPEC.fps} fps, no audio, ${durSec}s long, ${VIDEO_SPEC.format} with ${VIDEO_SPEC.codec}, under ${Math.round(VIDEO_SPEC.maxBytes / 1048576)} MB.`,
    `Background ${bgColor}, primary ${PALETTE.primary}, text color ${textColor}.`,
    `${textLineEn} The app adds no overlay text, so everything important must be inside the video itself.`,
    `Keep a safe margin of ${marginX}px left/right and ${marginY}px top/bottom at 1920x1080 — the in-app banner is ${APP_BANNER.bannerW}x${APP_BANNER.bannerH} on a ${APP_BANNER.screenW}px screen and fills the frame, so anything outside the margin may be cropped.`,
    sceneEn,
  ].join(' ');

  return {
    brief: { ar: briefAr, en: briefEn },
    scenes,
    assets: {
      video: hasVideo
        ? { src: vd.src, poster: vd.poster || '', w: Number(vd.w) || 0, h: Number(vd.h) || 0, durationMs: durMs, muted: vd.muted !== false, transparent: !!vd.transparent }
        : null,
      image: hasVideo ? null : { note: 'الإعلان من غير فيديو — خلفية ونص بس', background: bgColor },
    },
    playback: {
      loop: vd.loop !== false,
      speed: 1,
      aspect: (a && a.aspect) || '16:9',
      fit: 'cover',
      cardHeightPx: Number(a && a.bannerH) || 240,
      // القص الحر: 0.5 = المنتصف، والتكبير من 1 ل3
      crop: { x: Number(a && a.cropX) || 0.5, y: Number(a && a.cropY) || 0.5, scale: Number(a && a.cropScale) || 1, rotate: Number(a && a.cropRotate) || 0 },
      overlay: {
        enabled: !!(a && a.overlay && a.overlay.enabled) && !!((a.overlay.title || '').trim() || (a.overlay.subtitle || '').trim()),
        text: [((a && a.overlay && a.overlay.title) || '').trim(), ((a && a.overlay && a.overlay.subtitle) || '').trim()].filter(Boolean),
        align: (a && a.overlay && a.overlay.align) || 'right',
        anchor: { x: Number(a && a.overlay && a.overlay.x) || 94, y: Number(a && a.overlay && a.overlay.y) || 8 },
        font: (a && a.overlay && a.overlay.font) || 'plex',
        sizePct: Number(a && a.overlay && a.overlay.size) || 7,
        color: (a && a.overlay && a.overlay.color) || '#FFFFFF',
        background: (a && a.overlay && a.overlay.bg) || '',
        shadow: !(a && a.overlay && a.overlay.shadow === false),
      },
      placement: { surface: (a && a.placement && a.placement.surface) || 'home-hero', order: Number(a && a.placement && a.placement.order) || 1 },
    },
    specs: {
      canvas: { w: Number(vd.w) || VIDEO_SPEC.w, h: Number(vd.h) || VIDEO_SPEC.h },
      aspect: (a && a.aspect) || '16:9',
      font: 'IBM Plex Sans Arabic',
      palette: { primary: PALETTE.primary, background: bg.type === 'gradient' ? bg.from || '#241A12' : (bg.color || '#0B0F14'), text: textColor },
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
        texts,
      },
    },
    briefVideo: {
      ar: sceneAr,
      en: sceneEn,
      scenes: scenes.map((sc) => ({ index: sc.index, fromMs: sc.fromMs, toMs: sc.toMs, durationMs: sc.durationMs, asset: sc.asset, ar: sceneAr, en: sceneEn })),
    },
    generator: { app: ANIME_APP, schemaVersion: ANIME_SCHEMA, exportedAt: opts.exportedAt || new Date().toISOString() },
  };
}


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
      total += Number((r.value.video && r.value.video.bytes) || 0);
      return r;
    });
    if (total > MAX_TOTAL_BYTES) fail(`animations: حجم الأنمي كله أكبر من ${Math.round(MAX_TOTAL_BYTES / 1048576)} ميجا`);
    return { ok: true, value: { importMode: mode, animations, slots: slotCheck.slots } };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message };
    return { ok: false, error: `الملف مرفوض: ${String((e && e.message) || e)}` };
  }
}

// التصدير: نفس الشكل بالظبط — المواصفات + كل الإعلانات بملفاتها، يتقرا لوحده بره اللوحة
export function animeFileOut(anims, opts = {}) {
  const list = (anims || [])
    .filter((a) => a && !!(a.video && a.video.src))
    .map((a) => {
      const { createdAt, updatedAt, ...rest } = a;
      return { id: a.id, ...rest, logic: animLogic(a) };
    });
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
      video: firstL && firstL.assets.video
        ? { count: allLogic.filter((l) => l.assets.video).length, sample: firstL.assets.video.src, w: firstL.assets.video.w, h: firstL.assets.video.h, durationMs: firstL.assets.video.durationMs }
        : null,
      image: firstL ? firstL.assets.image : null,
    },
    playback: {
      defaultAspect: (firstL && firstL.playback.aspect) || '16:9',
      surface: 'home-hero',
      loop: firstL ? firstL.playback.loop : true,
      speed: 1,
      fit: firstL ? firstL.playback.fit : 'cover',
    },
    specs: {
      canvas: (firstL && firstL.specs.canvas) || { w: VIDEO_SPEC.w, h: VIDEO_SPEC.h },
      aspect: (firstL && firstL.specs.aspect) || '16:9',
      font: 'IBM Plex Sans Arabic',
      palette: (firstL && firstL.specs.palette) || { primary: PALETTE.primary, background: '#0B0F14', text: '#FFFFFF' },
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
