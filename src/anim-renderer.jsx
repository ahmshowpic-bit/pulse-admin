/* anim-renderer.jsx — محرّك الحركات
   نفس الملف بالحرف في التطبيق (01-app/src) واللوحة (02-panel/src). مفيش نسختين.
   كل الحركات بـ transform / opacity / clip-path بس: مفيش فيديو، مفيش GIF، ومفيش حاجة بتغيّر الـ layout.
   المقاسات نسبية من أصغر بُعد للمسرح، والمسرح نفسه بيتحط جوه الكارت بـcontain (النسبة محفوظة،
   والخلفية بتكمّل باقي الكارت) عشان نفس الحركة تطلع زي بعضها على أي مقاس وأي نسبة. */
import React, { useEffect, useRef, useState } from 'react';
import './anim-renderer.css';
import { DEFAULT_SLOTS, normalizeSlots, slotById, slotByIdOrLegacy, legacySlotId, slotOfHour as slotAtHour, slotLabel as slotLabelOf, slotRange, inRange, slotCenter, slotOptions as slotOptionsOf, SLOT_ID_RE, LEGACY_SLOT_HOUR } from './anim-slots';

export const ANIM_TYPES = [
  ['none', 'بدون'],
  ['fadeIn', 'تلاشي'],
  ['slideUp', 'من تحت'],
  ['slideDown', 'من فوق'],
  ['slideRight', 'من اليمين'],
  ['slideLeft', 'من الشمال'],
  ['scaleIn', 'تكبير'],
  ['write', 'يكتب حرف'],
  ['pulse', 'نبضة'],
  ['float', 'عوم'],
  ['glowShift', 'توهج متحرك'],
];

export const EASINGS = [
  ['cubic-bezier(.2,.8,.2,1)', 'ناعم'],
  ['linear', 'ثابت'],
  ['ease-out', 'يبدأ سريع'],
  ['ease-in', 'يبدأ بطيء'],
  ['cubic-bezier(.35,0,.25,1)', 'قلم'],
];

export const ASPECTS = ['1:1', '4:5', '9:16', '3:2', '16:9'];
// إزاي الحركة تتظبط جوه كارت التطبيق: contain = تبان كاملة وباقي الكارت خلفية، cover = تملأ الكارت وتقص الجناب
export const FITS = [['contain', 'داخل الكارت'], ['cover', 'يملأ ويقص']];
// أوقات اليوم: الجدول بيتعدل من اللوحة (settings/animeSlots)؛ الافتراضي مدمج في anim-slots.js
export { DEFAULT_SLOTS, normalizeSlots, slotRange, SLOT_ID_RE, LEGACY_SLOT_HOUR };
export const slotOptions = (slots) => slotOptionsOf(slots);
export const slotLabel = (slots, id) => slotLabelOf(slots, id);
export const slotOfHour = (h, slots) => slotAtHour(slots, h);
export const slotWindow = (slots, id) => slotByIdOrLegacy(Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS, id);
export { slotCenter };

// هل الأنمي ده بيتعرض في الساعة دي؟
export function inSlot(a, h, slots) {
  const slot = (a && a.timeSlot) || 'any';
  if (slot === 'any') return true;
  if (slot === 'custom') {
    const from = Math.min(23, Math.max(0, Math.floor(Number(a.fromHour) || 0)));
    const to = Math.min(23, Math.max(0, Math.floor(Number(a.toHour) || 0)));
    return inRange(from, to, h);
  }
  const s = slotWindow(slots, slot);
  if (!s) return true; // وقت مش في الجدول: نسيب الأنمي يظهر بدل ما يختفي
  return inRange(s.from, s.to, h);
}

const circleDist = (a, b) => { const d = Math.abs(a - b) % 24; return d > 12 ? 24 - d : d; };

// اختيار الأنمي: وقت الجهاز الحالي → أي وقت → أقرب وقت للساعة الحالية
export function pickForHour(list, role, hour, slots) {
  const tbl = Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS;
  const same = (list || []).filter((a) => ((a && a.role) || 'idle') === role);
  if (!same.length) return null;
  const curId = slotAtHour(tbl, hour);
  const exact = same.filter((a) => {
    const s = (a.timeSlot || 'any');
    if (s === 'any' || s === 'custom') return false;
    return s === curId || legacySlotId(tbl, s) === curId;
  });
  if (exact.length) return exact[0];
  const anySlot = same.find((a) => !a.timeSlot || a.timeSlot === 'any');
  if (anySlot) return anySlot;
  const cur = slotCenter(slotById(tbl, curId) || tbl[0]);
  let best = null;
  let bd = 99;
  same.forEach((a) => {
    const s = slotById(tbl, a.timeSlot) || slotById(tbl, legacySlotId(tbl, a.timeSlot));
    const d = s ? circleDist(slotCenter(s), cur) : 13;
    if (d < bd) { bd = d; best = a; }
  });
  return best || same[0];
}

export const SHAPES = [['rect', 'مستطيل'], ['circle', 'دايرة'], ['line', 'خط']];
export const FONTS = [['IBM Plex Sans Arabic', 'IBM Plex Sans Arabic'], ['Noto Sans Arabic', 'Noto Sans Arabic'], ['system-ui', 'خط النظام']];

export const DEFAULT_BG = { type: 'gradient', color: '#0F1419', from: '#241a12', to: '#0F1419', angle: 160 };

let seq = 0;
export function newLayerId() {
  seq += 1;
  return `l${Date.now().toString(36)}${seq}`;
}

export function newLayer(type = 'text') {
  const base = {
    id: newLayerId(),
    type,
    x: 8, y: 12, w: 84, h: 12, rotate: 0, opacity: 1,
    anim: { type: 'fadeIn', delayMs: 0, durationMs: 800, easing: 'cubic-bezier(.2,.8,.2,1)', loop: false },
  };
  if (type === 'text') {
    return { ...base, text: 'نص جديد', fontFamily: 'IBM Plex Sans Arabic', fontSize: 7, fontWeight: 700, color: '#ffffff', align: 'right', lineHeight: 1.4 };
  }
  if (type === 'image') {
    return { ...base, url: '', radius: 16, objectFit: 'cover', y: 18, h: 44 };
  }
  return { ...base, shape: 'rect', fill: '#FF7A28', radius: 14, h: 6 };
}

export function defaultAnim(name) {
  return {
    name: name || 'حركة جديدة',
    aspect: '4:5',
    durationMs: 4000,
    loop: true,
    status: 'draft',
    fit: 'contain',
    // الحركة دايمًا كارت في مكانه في أول الرئيسية. خلفية الشاشة كلها بقت شغل العروض (صورة عرض).
    bannerH: 220,
    bg: { ...DEFAULT_BG },
    layers: [],
  };
}


/* تطبيع النص قبل الرسم: أشكال العرض العربية (presentation forms) بتيجي من نسخ/لصق من PDF أو واتساب
   وبتترسم حروف مفصولة ومقلوبة. NFKC بيرجّعها حروف عادية، وبيحوّل المسافة الجامدة (NBSP) لمسافة عادية
   عشان النص يلف جوه إطاره بدل ما يطلع بره الشاشة. */
export function normText(t) {
  const s = String(t == null ? '' : t);
  try { return s.normalize('NFKC'); } catch (e) { return s; }
}

function pct(v, fallback) {
  const n = Number(v);
  return `${Number.isFinite(n) ? n : fallback}%`;
}

// المقاس بنسبة من أصغر بُعد للمسرح (العرض أو الارتفاع) — مش من العرض بس،
// عشان الشريحة الطويلة (9:16) جوه كارت عريض ما تتضخّمش.
function sizePx(v, unit) {
  if (!unit) return undefined;
  return `${(Number(v) || 0) / 100 * unit}px`;
}

function AnimLayer({ layer, unit, atMs = null }) {
  const a = layer.anim || {};
  const known = ANIM_TYPES.some((t) => t[0] === a.type);
  const type = known ? a.type : 'none';
  const dur = Math.max(80, Number(a.durationMs) || 800);
  const delay = Math.max(0, Number(a.delayMs) || 0);
  const easing = a.easing || 'cubic-bezier(.2,.8,.2,1)';
  const iter = a.loop ? 'infinite' : '1';
  const isText = layer.type === 'text';

  // الطبقة ما تخرجش عن إطار الشاشة: العرض محدود بالمساحة الفاضلة، والبداية محصورة 0-100
  const lx = Math.min(100, Math.max(0, Number(layer.x) || 0));
  const lw = Math.min(100 - lx, Math.max(1, Number.isFinite(Number(layer.w)) ? Number(layer.w) : 100));
  const box = {
    left: pct(lx, 0),
    top: pct(layer.y, 0),
    width: pct(lw, 100),
    transform: `rotate(${Number(layer.rotate) || 0}deg)`,
    opacity: Number.isFinite(Number(layer.opacity)) ? Number(layer.opacity) : 1,
    ...(isText ? {} : { height: pct(layer.h, 20) }),
  };

  const scrub = atMs != null;
  const animStyle = type === 'none' ? undefined : {
    animationName: `ar-${type}`,
    animationDuration: `${dur}ms`,
    animationDelay: `${scrub ? delay - Number(atMs) : delay}ms`,
    animationTimingFunction: easing,
    animationIterationCount: scrub ? '1' : iter,
    animationFillMode: 'both',
    ...(scrub ? { animationPlayState: 'paused' } : {}),
  };

  let content = null;
  if (isText) {
    content = (
      <div
        className="ar-text"
        style={{
          fontFamily: layer.fontFamily || 'IBM Plex Sans Arabic',
          fontSize: sizePx(layer.fontSize || 7, unit),
          fontWeight: Number(layer.fontWeight) || 700,
          color: layer.color || '#fff',
          textAlign: layer.align || 'right',
          lineHeight: Number(layer.lineHeight) || 1.4,
        }}
      >
        {normText(layer.text)}
      </div>
    );
  } else if (layer.type === 'image') {
    content = layer.url ? (
      <img
        className="ar-img"
        src={layer.url}
        alt=""
        draggable={false}
        style={{ borderRadius: sizePx(layer.radius || 0, unit), objectFit: layer.objectFit || 'cover' }}
      />
    ) : <div className="ar-img ar-img-empty" style={{ borderRadius: sizePx(layer.radius || 0, unit) }} />;
  } else {
    const shape = layer.shape || 'rect';
    content = (
      <div
        className={`ar-shape ar-shape-${shape}`}
        style={{
          background: layer.fill || '#FF7A28',
          borderRadius: shape === 'circle' ? '50%' : shape === 'line' ? '99px' : sizePx(layer.radius || 0, unit),
        }}
      />
    );
  }

  return (
    <div className="ar-layer" style={box}>
      <div className={`ar-anim ar-anim-${type}`} style={animStyle}>{content}</div>
    </div>
  );
}

export function AnimScene({ anim, playing = true, className = '', fill = false, onCycle = null, settled = false, atMs = null, heightPx = null }) {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const [inView, setInView] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [cycle, setCycle] = useState(0);

  const total = Math.max(600, Number(anim && anim.durationMs) || 4000);
  const loop = !anim || anim.loop !== false;
  const aspect = anim && ASPECTS.includes(anim.aspect) ? anim.aspect : '4:5';

  // المسرح بيتحط جوه الكارت بـcontain: النسبة الأصلية محفوظة، متمركز، والخلفية بتكمّل باقي الكارت.
  const AR = { '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '3:2': 3 / 2, '16:9': 16 / 9 };
  const ar = AR[aspect] || 4 / 5;
  const cover = anim && anim.fit === 'cover';
  let frameW = 0;
  let frameH = 0;
  if (w > 0 && h > 0) {
    const wider = w / h > ar;
    if (cover) {
      // cover: المسرح أكبر من الكارت في البُعد اللي مش مطابق، والكارت بيقص الزيادة
      if (wider) { frameW = w; frameH = w / ar; } else { frameH = h; frameW = h * ar; }
    } else if (wider) { frameH = h; frameW = h * ar; } else { frameW = w; frameH = w / ar; }
  }
  // أصغر بُعد في المسرح: كل المقاسات النسبية (خط، استدارة) بتتقاس بيه
  const unit = Math.min(frameW, frameH) || w || 0;
  const frameStyle = frameW > 0 && frameH > 0
    ? { width: `${Math.round(frameW * 100) / 100}px`, height: `${Math.round(frameH * 100) / 100}px` }
    : { width: '100%', height: '100%' };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => { setW(el.clientWidth); setH(el.clientHeight); };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // وقفة لما الحركة تخرج من الشاشة أو التطبيق يروح الخلفية
  useEffect(() => {
    const el = ref.current;
    let io = null;
    if (el && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((entries) => setInView(!!(entries[0] && entries[0].isIntersecting)), { threshold: 0.05 });
      io.observe(el);
    }
    const onVis = () => setHidden(!!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    onVis();
    return () => {
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const active = playing && inView && !hidden && !reduced;

  useEffect(() => {
    if (!active || !loop) return undefined;
    const t = setTimeout(() => {
      setCycle((c) => c + 1);
      if (onCycle) onCycle(); // آخر لفة: دي اللحظة اللي التطبيق بيبدّل فيها لحركة جديدة
    }, total);
    return () => clearTimeout(t);
  }, [active, loop, total, cycle]);

  const layers = anim && Array.isArray(anim.layers) ? anim.layers : [];
  const bg = (anim && anim.bg) || DEFAULT_BG;
  const bgStyle = bg.type === 'gradient'
    ? { backgroundImage: `linear-gradient(${Number(bg.angle) || 160}deg, ${bg.from || '#241a12'}, ${bg.to || '#0F1419'})` }
    : { backgroundColor: bg.color || '#0F1419' };

  return (
    <div
      ref={ref}
      dir="rtl"
      className={`ar-stage ${fill ? 'ar-fill' : heightPx ? 'ar-hfix' : `ar-${aspect.replace(':', 'x')}`} ${active ? '' : 'ar-paused'}${settled ? ' ar-settled' : ''}${atMs != null ? ' ar-scrub' : ''} ${className}`.trim()}
      style={heightPx ? { ...bgStyle, height: `${Math.round(heightPx)}px` } : bgStyle}
    >
      <div className="ar-frame" style={frameStyle}>
        <div className="ar-scene" key={cycle}>
          {layers.map((l) => <AnimLayer key={l.id || `${l.type}-${l.y}-${l.x}`} layer={l} unit={unit} atMs={atMs} />)}
        </div>
      </div>
    </div>
  );
}

/* ═══ الأنمي (فيديو) ═══
   قسم «الإعلان» فيديو بس: كل إعلان = ملف فيديو (mp4 / webm) + بيانات العرض.
   نفس الملف ده بالحرف في اللوحة والتطبيق. */

export function defaultAnime(name) {
  return {
    name: name || 'إعلان جديد',
    role: 'idle',
    asset: 'video',
    timeSlot: 'any',
    fromHour: 5,
    toHour: 11,
    status: 'draft',
    aspect: '16:9',
    fit: 'cover',
    bannerH: 240,
    // قص حر جوه الكارت: 0.5 = المنتصف، والتكبير من 1 ل3
    cropX: 0.5,
    cropY: 0.5,
    cropScale: 1,
    cropRotate: 0,
    bg: { type: 'solid', color: '#0B0F14', from: '#241A12', to: '#0F1419', angle: 160 },
    video: { src: '', fallbackSrc: '', bytes: 0, w: 0, h: 0, durationMs: 0, loop: true, muted: true, transparent: false },
    overlay: { enabled: false, title: '', subtitle: '', badge: '', bubble: '', color: '#FFFFFF', align: 'right', x: 94, y: 26, font: 'plex', size: 7, bg: '', shadow: true },
    placement: { surface: 'home-hero', order: 1 },
    source: { author: '', license: '', url: '' },
  };
}

// مدة الإعلان: من ملف الفيديو نفسه
export const animeTotalMs = (a) => Number(a && a.video && a.video.durationMs) || 0;
// الإعلان جاهز لما يكون فيه ملف فيديو
export const animeReady = (a) => !!(a && a.video && a.video.src);

// التطبيق بيسجّل هنا دالة تجيب الفيديو من الكاش المحلي؛ اللوحة بتسيبها زي ما هي
let videoResolver = (src) => Promise.resolve(src);
export function setVideoResolver(fn) { if (typeof fn === 'function') videoResolver = fn; }
// بوستر محلي (أول فريم متحفظ على الجهاز): بيتعرض فورًا مكان الكارت الأسود
let posterResolver = () => Promise.resolve('');
export function setPosterResolver(fn) { if (typeof fn === 'function') posterResolver = fn; }
const BRAND = '#D64F0A';

const webmAlphaOk = () => {
  try {
    const v = document.createElement('video');
    return !!(v.canPlayType && v.canPlayType('video/webm; codecs="vp9"') !== '' && v.canPlayType('video/webm; codecs="vp09.00.10.08"') !== '');
  } catch (e) { return false; }
};

const clamp01 = (n) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0.5));
// الدوران بأربع درجات بس: أقرب مضاعف لـ90
const normRotate = (n) => {
  const r = Number(n) || 0;
  return ((Math.round(r / 90) * 90) % 360 + 360) % 360;
};

// قص حر: الفيديو بيملأ الكارت (cover) وبنسحب الجزء الظاهر منه.
// cropX/cropY من 0 ل1 (نسبة موضع الفيديو) و cropScale من 1 ل3 (تكبير جوه الكارت).
function VideoStage({ video, playing, box, controls = false, onState = null, crop = null, onCrop = null }) {
  const ref = useRef(null);
  const wrapRef = useRef(null);
  const dragRef = useRef(null);
  const [dim, setDim] = useState({ w: 0, h: 0 });
  const [url, setUrl] = useState('');
  const [poster, setPoster] = useState('');
  // البوستر بيفضل فوق الفيديو لحد ما الفيديو يعدّي أول جزء من الثانية:
  // بعض الإعلانات أول فريم فيها أسود (فيد يبدأ من الأسود) فالبوستر بيغطي اللحظة دي.
  const [posterUp, setPosterUp] = useState(true);
  const [failed, setFailed] = useState(0); // كود خطأ الوسائط: الملف مش بيتحمّل من الرابط
  const v = video || {};
  const px = clamp01(Number(crop && crop.x));
  const py = clamp01(Number(crop && crop.y));
  const pz = Math.max(1, Math.min(3, Number(crop && crop.scale) || 1));
  const rot = normRotate(crop && crop.rotate);
  const swapped = rot === 90 || rot === 270;
  const transparent = !!v.transparent && !!v.fallbackSrc;
  const pick = transparent && !webmAlphaOk() ? v.fallbackSrc : (v.playSrc || v.src);

  // مقاس الكارت: الفريم بيدور حوالين مركزه فمحتاجين نعرف العرض والارتفاع بالبكسل
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const read = () => setDim({ w: el.clientWidth || 0, h: el.clientHeight || 0 });
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // الفيديو بينزل في الخلفية بعد ما الكارت يترسم: أول ما يخلص لازم نجرّب الرابط المحلي تاني
  // من غير ما نستنى إعادة تشغيل التطبيق.
  const [rev, setRev] = useState(0);
  useEffect(() => {
    const onReady = (e) => {
      const src = e && e.detail && e.detail.src;
      if (!src || src === pick) setRev((r) => r + 1);
    };
    window.addEventListener('advideo-ready', onReady);
    return () => window.removeEventListener('advideo-ready', onReady);
  }, [pick]);

  // بوستر المستند من السيرفر (video.poster) بيظهر فورًا على أي جهاز جديد؛
  // والبוסטר المحلي (أول فريم من الملف المحفوظ) بيحل محله لما يكون موجود لأنه أدق.
  const remotePoster = (v && typeof v.poster === 'string' && /^https?:/i.test(v.poster)) ? v.poster : '';
  useEffect(() => {
    let alive = true;
    setPoster(remotePoster);
    setPosterUp(true);
    if (!pick) return () => { alive = false; };
    Promise.resolve(posterResolver(pick)).then((p) => { if (alive && p) setPoster(p); }).catch(() => {});
    return () => { alive = false; };
  }, [pick, rev, remotePoster]);

  useEffect(() => {
    let alive = true;
    if (!pick) { setUrl(''); return undefined; }
    // مفيش تشغيل من السيرفر: لو الملف مش متحفظ على الجهاز، مفيش رابط (البانر بيختفي بدل ما ينزّل من النت)
    Promise.resolve(videoResolver(pick)).then((u) => { if (alive) setUrl(u || ''); }).catch(() => { if (alive) setUrl(''); });
    return () => { alive = false; };
  }, [pick, rev]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !url) return; // لسه مفيش رابط: مفيش محاولة تشغيل، ومفيش «المتصفح رفض» كاذبة
    try {
      if (playing) {
        const p = el.play();
        if (p && p.catch) p.catch(() => { if (onState) onState({ blocked: true, playing: false }); });
      } else el.pause();
    } catch (e) { if (onState) onState({ blocked: true, playing: false }); }
  }, [playing, url]);

  // الأبعاد والمدة بتتقرا من عنصر الفيديو نفسه (مش من رد السيرفر)
  const report = () => {
    const el = ref.current;
    if (!el || !onState) return;
    onState({ w: el.videoWidth || 0, h: el.videoHeight || 0, durationMs: Math.round((Number(el.duration) || 0) * 1000), playing: !el.paused });
  };

  return (
    // الفيديو بيملأ الكارت كله — بلوك lottieBox بتاع الحركات مش بيخصه
    <div
      ref={wrapRef}
      className="ar-lottie"
      style={{ inset: 0, width: '100%', height: '100%', overflow: 'hidden', touchAction: onCrop ? 'none' : undefined, cursor: onCrop ? 'grab' : undefined }}
      onPointerDown={onCrop ? (e) => {
        dragRef.current = { sx: e.clientX, sy: e.clientY, cx: px, cy: py };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (er) { /* مش مدعوم */ }
      } : undefined}
      onPointerMove={onCrop ? (e) => {
        const d = dragRef.current;
        const el = ref.current;
        if (!d || !el || !dim.w || !dim.h) return;
        const vw = el.videoWidth || 0;
        const vh = el.videoHeight || 0;
        if (!vw || !vh) return;
        // الفريم بيتدور حوالين مركزه، فمساحة السحب بتتحسب على مقاسه قبل الدوران
        const ew = swapped ? dim.h : dim.w;
        const eh = swapped ? dim.w : dim.h;
        const fit = Math.max(ew / vw, eh / vh) * pz;
        const overX = Math.max(0, vw * fit - ew);
        const overY = Math.max(0, vh * fit - eh);
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        // حركة الماوس على الشاشة بتتحول لمحاور الفيديو بعد الدوران
        let lx = dx, ly = dy;
        if (rot === 90) { lx = dy; ly = -dx; } else if (rot === 180) { lx = -dx; ly = -dy; } else if (rot === 270) { lx = -dy; ly = dx; }
        const nx = overX > 0.5 ? clamp01(d.cx - lx / overX) : px;
        const ny = overY > 0.5 ? clamp01(d.cy - ly / overY) : py;
        if (nx !== px || ny !== py) onCrop({ x: nx, y: ny });
      } : undefined}
      onPointerUp={onCrop ? (e) => { dragRef.current = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (er) { /* خلاص */ } } : undefined}
      onPointerCancel={onCrop ? () => { dragRef.current = null; } : undefined}
    >
      <div
        className="ar-vframe"
        style={{
          position: 'absolute',
          // الفريم بيدور حوالين مركزه، فبيتوسّط الكارت قبل الدوران (الأبعاد متبدّلة عند 90/270)
          left: (dim.w - (swapped ? dim.h : dim.w)) / 2,
          top: (dim.h - (swapped ? dim.w : dim.h)) / 2,
          width: swapped ? (dim.h || '100%') : '100%',
          height: swapped ? (dim.w || '100%') : '100%',
          transform: rot ? `rotate(${rot}deg)` : undefined,
          transformOrigin: '50% 50%',
          overflow: 'hidden',
          // مفيش بوستر لسه: لون الهوية بدل الأسود
          backgroundColor: BRAND,
          backgroundImage: poster ? `url(${poster})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      >
        {url ? (
        <video
          ref={ref}
          className="ar-video"
          style={{
            position: 'relative',
            zIndex: 1,
            objectFit: 'cover',
            objectPosition: `${px * 100}% ${py * 100}%`,
            transform: pz > 1 ? `scale(${pz})` : undefined,
            transformOrigin: `${px * 100}% ${py * 100}%`,
            pointerEvents: 'none',
          }}
          src={url || undefined}
          controls={controls && !onCrop}
          onLoadedMetadata={report}
          onLoadedData={() => { setFailed(0); report(); }}
          onError={() => {
            const el = ref.current;
            const code = (el && el.error && el.error.code) || -1;
            setFailed(code);
            if (onState) onState({ error: code, blocked: false, playing: false });
          }}
          onPlaying={() => onState && onState({ playing: true, blocked: false })}
          onTimeUpdate={(e) => { if (posterUp && e.currentTarget.currentTime >= 0.3) setPosterUp(false); }}
          onPause={() => onState && onState({ playing: false })}
          muted={v.muted !== false}
          loop={v.loop !== false}
          playsInline
          autoPlay={playing}
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
        />
        ) : null}
        {poster ? (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 2,
              backgroundImage: `url(${poster})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
              opacity: posterUp ? 1 : 0,
              transition: 'opacity 220ms linear',
              pointerEvents: 'none',
            }}
          />
        ) : null}
      </div>
      {failed ? <div className="ar-vfail">الفيديو مش بيتحمّل (كود {failed})</div> : null}
    </div>
  );
}

// احترام إعداد الجهاز: لو المستخدم طالب حركة أقل، بنعرض أول إطار ساكن بدل ما نلعب الأنمي
function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(!!mq.matches);
    on();
    if (mq.addEventListener) mq.addEventListener('change', on);
    else if (mq.addListener) mq.addListener(on);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', on);
      else if (mq.removeListener) mq.removeListener(on);
    };
  }, []);
  return reduced;
}

export default function AnimeCard({ anim, playing = true, className = '', heightPx = null, onCycle = null, videoControls = false, onVideoState = null, onCropChange = null, keepVisible = false }) {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const [inView, setInView] = useState(true);
  const [hidden, setHidden] = useState(false);
  const reduced = useReducedMotion();

  // إعلان الفيديو بيمشي بنسبة 16:9 بعرض الكارت (مش بارتفاع ثابت) والفريم كله بيبان
  const isVideoAd = !!(anim && anim.video && anim.video.src);
  // نسبة الكارت: لازم تكون واحدة من النسب المعروفة، وإلا 16:9 (نسبة الإعلان في التطبيق)
  const aspect = anim && ASPECTS.includes(anim.aspect) ? anim.aspect : '16:9';
  const AR = { '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '3:2': 3 / 2, '16:9': 16 / 9 };
  const ar = AR[aspect] || 16 / 9;
  // الإطار بيملأ الكارت كله، والفيديو بيتعرض كامل جواه (contain) من غير أي قص أو زوم —
  // المساحة الزيادة بتفضل بلون خلفية الإعلان
  const frameStyle = { width: '100%', height: '100%' };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => { setW(el.clientWidth); setH(el.clientHeight); };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    let io = null;
    if (el && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((entries) => setInView(!!(entries[0] && entries[0].isIntersecting)), { threshold: 0.05 });
      io.observe(el);
    }
    const onVis = () => setHidden(!!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    onVis();
    return () => {
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // keepVisible: الهوم مخفي بـCSS (مش unmount) — بنكمل تشغيل الفيديو زي ما المستخدم طلب.
  // «hidden» (التطبيق راح للخلفية) بيفضل بيوقف كل حاجة زي ما أندرويد بيطلب.
  const active = playing && (keepVisible || inView) && !hidden && !reduced;

  const bg = (anim && anim.bg) || defaultAnime().bg;
  const bgStyle = bg.type === 'gradient'
    ? { backgroundImage: `linear-gradient(${Number(bg.angle) || 160}deg, ${bg.from || '#241A12'}, ${bg.to || '#0F1419'})` }
    : { backgroundColor: bg.color || '#0B0F14' };
  const box = { x: 0, y: 0, w: 100, h: 100, anchor: 'center' };

  // النص فوق الإعلان: بيترسم بس لو مفعّل وفيه نص فعلاً — غير كده مفيش أي عنصر
  const ov = (anim && anim.overlay) || {};
  const ovT = String(ov.title || '').trim();
  const ovS = String(ov.subtitle || '').trim();
  const ovOn = !!ov.enabled && !!(ovT || ovS);
  // حجم الخط مربوط بعرض الكارت (مش بارتفاعه) عشان يفضل زي ما هو على أي ارتفاع
  const ovBase = w || 360;
  const ovSizePct = Math.max(3, Math.min(14, Number(ov.size) || 7));
  const ovPx = Math.max(8, Math.round((ovBase * ovSizePct) / 100));
  const ovAlign = ov.align === 'left' ? 'left' : ov.align === 'center' ? 'center' : 'right';
  const ovX = Math.max(0, Math.min(100, ov.x == null ? 94 : Number(ov.x)));
  const ovY = Math.max(0, Math.min(100, ov.y == null ? 26 : Number(ov.y)));
  const OV_FONTS = {
    plex: "'IBM Plex Sans Arabic', system-ui, sans-serif",
    cairo: "'Cairo', 'IBM Plex Sans Arabic', system-ui, sans-serif",
    tajawal: "'Tajawal', 'IBM Plex Sans Arabic', system-ui, sans-serif",
  };
  const ovStyle = {
    left: `${ovX}%`,
    top: `${ovY}%`,
    // y = مركز البلوك رأسياً، عشان النص يفضل جوّه الكارت على أي ارتفاع
    transform: `translate(${ovAlign === 'right' ? '-100%' : ovAlign === 'center' ? '-50%' : '0'}, -50%)`,
    textAlign: ovAlign,
    // عرض بحسب المحتوى: العنصر المطلق بيتحسب على المساحة الفاضية جنبه فبيكسر السطر بدري
    width: 'max-content',
    alignItems: ovAlign === 'right' ? 'flex-end' : ovAlign === 'center' ? 'center' : 'flex-start',
    fontFamily: OV_FONTS[ov.font] || OV_FONTS.plex,
    fontSize: `${ovPx}px`,
    color: ov.color || '#FFFFFF',
    background: /^#[0-9a-fA-F]{6}$/.test(String(ov.bg || '')) ? `${ov.bg}D9` : 'transparent',
    padding: /^#[0-9a-fA-F]{6}$/.test(String(ov.bg || '')) ? `${Math.round(ovPx * 0.28)}px ${Math.round(ovPx * 0.5)}px` : 0,
    borderRadius: Math.round(ovPx * 0.28),
    textShadow: ov.shadow === false ? 'none' : '0 2px 12px rgba(0,0,0,.62)',
  };

  return (
    <div
      ref={ref}
      dir="rtl"
      className={`ar-stage ${heightPx ? 'ar-hfix' : `ar-${aspect.replace(':', 'x')}`} ${active ? '' : 'ar-paused'} ${className}`.trim()}
      style={heightPx ? { ...bgStyle, height: `${Math.round(heightPx)}px` } : bgStyle}
    >
      <div className="ar-frame" style={frameStyle}>
        <VideoStage
          video={anim && anim.video}
          playing={active}
          box={box}
          controls={videoControls}
          crop={{ x: anim && anim.cropX, y: anim && anim.cropY, scale: anim && anim.cropScale, rotate: anim && anim.cropRotate }}
          onCrop={onCropChange}
          onState={(st) => { if (onVideoState) onVideoState(st || {}); }}
        />
      </div>
      {ovOn ? (
        <div className="ar-ov" style={ovStyle}>
          {ovT ? <b>{ovT}</b> : null}
          {ovS ? <span>{ovS}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
