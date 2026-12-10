/* anim-renderer.jsx — محرّك الحركات
   نفس الملف بالحرف في التطبيق (01-app/src) واللوحة (02-panel/src). مفيش نسختين.
   كل الحركات بـ transform / opacity / clip-path بس: مفيش فيديو، مفيش GIF، ومفيش حاجة بتغيّر الـ layout.
   المقاسات نسبية من أصغر بُعد للمسرح، والمسرح نفسه بيتحط جوه الكارت بـcontain (النسبة محفوظة،
   والخلفية بتكمّل باقي الكارت) عشان نفس الحركة تطلع زي بعضها على أي مقاس وأي نسبة. */
import React, { useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web/build/player/lottie.min.js';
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

/* ═══ v44 — الأنمي (Lottie) ═══
   قسم «الأنمي» بيحل محل «الحركات»: الحركة بقت ملف Lottie (.json) جاهز بيتحط فوق خلفية الكارت.
   نفس الملف ده بالحرف في اللوحة والتطبيق، ونفس ملف الـLottie بيرسم زي بعضه في الاتنين.
   sequence: لو الأنمي متقسّم مشاهد، ملف Lottie الأساسي + ملفات sequence بيتعرضوا ورا بعض في نفس الكارت. */

// قراءة بيانات ملف Lottie: المقاس والسرعة والمدة بتتاخد من الملف نفسه مش من إدخال المستخدم
export function lottieMeta(json) {
  const j = json || {};
  const w = Math.max(0, Math.round(Number(j.w) || 0));
  const h = Math.max(0, Math.round(Number(j.h) || 0));
  const fr = Math.max(1, Math.round(Number(j.fr) || 30));
  const ip = Number.isFinite(Number(j.ip)) ? Number(j.ip) : 0;
  const op = Number.isFinite(Number(j.op)) ? Number(j.op) : 0;
  const frames = op > ip ? op - ip : 0;
  return { w, h, fps: fr, durationMs: Math.round((frames / fr) * 1000) };
}

export function defaultAnime(name) {
  return {
    name: name || 'أنمي جديد',
    role: 'idle',
    asset: 'lottie',
    timeSlot: 'any',
    fromHour: 5,
    toHour: 11,
    status: 'draft',
    aspect: '3:2',
    fit: 'contain',
    bannerH: 240,
    bg: { type: 'solid', color: '#0B0F14', from: '#241A12', to: '#0F1419', angle: 160 },
    lottie: { src: '', bytes: 0, w: 0, h: 0, fps: 30, durationMs: 0, loop: true, speed: 1, transparent: true, assetsEmbedded: true, data: null },
    video: { src: '', fallbackSrc: '', bytes: 0, w: 0, h: 0, durationMs: 0, loop: true, muted: true, transparent: false },
    sequence: [],
    lottieBox: { x: 4, y: 10, w: 46, h: 82, anchor: 'bottom-left' },
    overlay: { enabled: true, title: 'المتخصص', subtitle: 'كل جديد في مكان واحد', badge: '', bubble: '', color: '#FFFFFF', align: 'right', x: 96, y: 38 },
    placement: { surface: 'home-hero', order: 1 },
    source: { author: '', license: '', url: '' },
  };
}

// كل ملفات الأنمي بالترتيب: الأساسي الأول وبعده الـsequence
export const animeClips = (a) => {
  if (!a || !a.lottie) return [];
  return [a.lottie, ...(Array.isArray(a.sequence) ? a.sequence : [])].filter((c) => c && (c.data || c.src));
};
// الطول الكلي للمشهد (مجموع المشاهد) — الفيديو مدته من ملفه
export const animeTotalMs = (a) => (a && a.asset === 'video'
  ? (Number(a.video && a.video.durationMs) || 0)
  : animeClips(a).reduce((n, c) => n + (Number(c.durationMs) || 0), 0));
// نوع الأصل: Lottie أو فيديو (mp4/webm)
export const animeAsset = (a) => (a && a.asset === 'video' ? 'video' : 'lottie');
// أي أنمي لسه مفيهوش ملف = مش جاهز، مش بيتعرض ومش بيتصدّر
export const animeReady = (a) => (animeAsset(a) === 'video'
  ? !!(a.video && a.video.src)
  : animeClips(a).length > 0);

// التطبيق بيسجّل هنا دالة تجيب الفيديو من الكاش المحلي؛ اللوحة بتسيبها زي ما هي
let videoResolver = (src) => Promise.resolve(src);
export function setVideoResolver(fn) { if (typeof fn === 'function') videoResolver = fn; }

const webmAlphaOk = () => {
  try {
    const v = document.createElement('video');
    return !!(v.canPlayType && v.canPlayType('video/webm; codecs="vp9"') !== '' && v.canPlayType('video/webm; codecs="vp09.00.10.08"') !== '');
  } catch (e) { return false; }
};

function VideoStage({ video, playing, box, controls = false, onState = null, objectFit = 'contain' }) {
  const ref = useRef(null);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(0); // كود خطأ الوسائط: الملف مش بيتحمّل من الرابط
  const v = video || {};
  const transparent = !!v.transparent && !!v.fallbackSrc;
  const pick = transparent && !webmAlphaOk() ? v.fallbackSrc : (v.playSrc || v.src);

  useEffect(() => {
    let alive = true;
    if (!pick) { setUrl(''); return undefined; }
    // مفيش تشغيل من السيرفر: لو الملف مش متحفظ على الجهاز، مفيش رابط (البانر بيختفي بدل ما ينزّل من النت)
    Promise.resolve(videoResolver(pick)).then((u) => { if (alive) setUrl(u || ''); }).catch(() => { if (alive) setUrl(''); });
    return () => { alive = false; };
  }, [pick]);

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
    <div className="ar-lottie" style={{ inset: 0, width: '100%', height: '100%' }}>
      <video
        ref={ref}
        className="ar-video"
        style={{ objectFit: objectFit || (controls ? 'contain' : 'cover') }}
        src={url || undefined}
        poster={v.poster || undefined}
        controls={controls}
        onLoadedMetadata={report}
        onLoadedData={() => { setFailed(0); report(); }}
        onError={() => {
          const el = ref.current;
          const code = (el && el.error && el.error.code) || -1;
          setFailed(code);
          if (onState) onState({ error: code, blocked: false, playing: false });
        }}
        onPlaying={() => onState && onState({ playing: true, blocked: false })}
        onPause={() => onState && onState({ playing: false })}
        muted={v.muted !== false}
        loop={v.loop !== false}
        playsInline
        autoPlay={playing}
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
      />
      {failed ? <div className="ar-vfail">الفيديو مش بيتحمّل (كود {failed})</div> : null}
    </div>
  );
}

// ملفات Lottie الجاهزة (خصوصاً المولّدة آلياً) بتحتاج تطبيع بسيط قبل الرندر:
// - تحويل المجموعة لازم يكون عنصر ty:"tr" جوه it (مش مفتاح tr على المجموعة)
// - الحدود (st) لازم يكون فيها o (شفافية) و ml، وأي NaN في طبقة بيمنع رسم الطبقة كلها
// - الطبقة لازم يكون فيها st/ind/ao/bm/sr
const normLottieData = (input) => {
  let data = input;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return null; } }
  if (!data || typeof data !== 'object') return null;
  const fixItems = (items) => {
    for (const it of items || []) {
      if (!it || typeof it !== 'object') continue;
      if (it.ty === 'st') {
        if (!it.o) it.o = { a: 0, k: 100 };
        if (it.ml == null) it.ml = 4;
        if (it.bm == null) it.bm = 0;
      }
      if (it.ty === 'fl') {
        if (!it.o) it.o = { a: 0, k: 100 };
        if (it.r == null) it.r = 1;
      }
      if (it.ty === 'gr') {
        if (!(it.it || []).some((x) => x && x.ty === 'tr') && it.tr && typeof it.tr === 'object') {
          it.it = [...(it.it || []), { ...it.tr, ty: 'tr' }];
        }
        fixItems(it.it);
      }
    }
  };
  // خلفية سادة على أول طبقة: في Lottie الطبقة الأولى بترسم فوق الكل، فبتغطي الأنيميشن كله.
  // لو أول طبقة مستطيل بحجم الكانفس بالظبط وبلون سادة، بننزّلها لآخر الطبقات (تحت كل حاجة).
  const isBgLayer = (l) => {
    try {
      const groups = (l && l.shapes) || [];
      if (groups.length !== 1) return false;
      const items = groups[0].it || [];
      const rc = items.find((x) => x && x.ty === 'rc');
      const fl = items.find((x) => x && x.ty === 'fl');
      if (!rc || !fl) return false;
      const sz = (rc.s && rc.s.k) || [];
      const W = Number(data.w) || 0;
      const H = Number(data.h) || 0;
      if (!W || !H) return false;
      return Math.abs(Number(sz[0]) - W) <= 2 && Math.abs(Number(sz[1]) - H) <= 2;
    } catch (e) { return false; }
  };
  if (Array.isArray(data.layers) && data.layers.length > 1 && isBgLayer(data.layers[0])) {
    data.layers = [...data.layers.slice(1), data.layers[0]];
  }
  (data.layers || []).forEach((l, i) => {
    if (!l || typeof l !== 'object') return;
    if (l.st == null) l.st = 0;
    if (l.ind == null) l.ind = i + 1;
    if (l.ao == null) l.ao = 0;
    if (l.bm == null) l.bm = 0;
    if (l.sr == null) l.sr = 1;
    fixItems(l.shapes);
  });
  return data;
};

function LottieView({ clip, playing, speed, loop, box, onEnd }) {
  const hostRef = useRef(null);
  const instRef = useRef(null);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !clip) return undefined;
    let an = null;
    const opts = {
      container: el,
      renderer: 'svg',
      loop: !!loop,
      autoplay: false,
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: false },
    };
    // البيانات ممكن توصل كائن أو نص JSON، وبتتطبع قبل الرندر (تحويلات المجموعات وحدود ناقصة)
    const data = normLottieData(clip.data);
    if (data) opts.animationData = data;
    else if (clip.src) opts.path = clip.src;
    else { setFailed(true); return undefined; }
    try {
      an = lottie.loadAnimation(opts);
    } catch (e) {
      setFailed(true);
      return undefined;
    }
    instRef.current = an;
    const fire = () => { if (endRef.current) endRef.current(); };
    const bad = () => setFailed(true);
    an.addEventListener('loopComplete', fire);
    an.addEventListener('complete', fire);
    an.addEventListener('data_failed', bad);
    try { an.setSpeed(Number(speed) || 1); } catch (e) { /* سرعة غير مسموحة */ }
    return () => {
      try { an.removeEventListener('loopComplete', fire); an.removeEventListener('complete', fire); } catch (e) { /* تجاهل */ }
      try { an.destroy(); } catch (e) { /* تجاهل */ }
      instRef.current = null;
    };
  }, [clip, loop]);

  // مراقبة: لو مكتبة الأنيميشن محمّلة البيانات بس مطلعتش أي SVG، نعتبره فشل ظاهر بدل مستطيل فاضي
  useEffect(() => {
    if (!clip) return undefined;
    const t = setTimeout(() => {
      const el = hostRef.current;
      if (!el) return;
      const svg = el.querySelector('svg');
      if (!svg) setFailed(true);
    }, 2500);
    return () => clearTimeout(t);
  }, [clip]);

  useEffect(() => {
    const an = instRef.current;
    if (!an) return;
    try {
      if (playing) an.play();
      else an.pause();
    } catch (e) { /* تجاهل */ }
  }, [playing, clip]);

  useEffect(() => {
    const an = instRef.current;
    if (!an) return;
    try { an.setSpeed(Number(speed) || 1); } catch (e) { /* تجاهل */ }
  }, [speed]);

  return (
    <>
    {failed ? <div className="ar-lotmsg">الملف مش بيترندر</div> : null}
    <div
      className={`ar-lottie${failed ? ' ar-lottie-fail' : ''}`}
      ref={hostRef}
      style={{ left: `${Number(box && box.x) || 0}%`, top: `${Number(box && box.y) || 0}%`, width: `${Number(box && box.w) || 40}%`, height: `${Number(box && box.h) || 70}%` }}
    />
    </>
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

export default function AnimeCard({ anim, playing = true, className = '', heightPx = null, onCycle = null, videoControls = false, onVideoState = null }) {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const [inView, setInView] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [ci, setCi] = useState(0);
  const [vidAR, setVidAR] = useState(0); // نسبة الفيديو الحقيقية من العنصر نفسه
  const reduced = useReducedMotion();

  const clips = animeClips(anim);
  const single = clips.length <= 1;
  const loop = !!(anim && anim.lottie && anim.lottie.loop !== false);
  const clip = clips[Math.min(ci, Math.max(0, clips.length - 1))] || null;

  useEffect(() => {
    setCi(0);
  }, [anim && anim.id, clips.length]);

  // إعلان الفيديو بيمشي بنسبة 16:9 بعرض الكارت (مش بارتفاع ثابت) والفريم كله بيبان
  const isVideoAd = animeAsset(anim) === 'video';
  const aspect = isVideoAd ? '16:9' : (anim && (anim.aspect === 'auto' || ASPECTS.includes(anim.aspect)) ? anim.aspect : '3:2');
  const AR = { '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '3:2': 3 / 2, '16:9': 16 / 9 };
  // auto = نسبة الفيديو نفسه (أفقي ولا رأسي) بدل نسبة ثابتة للبوكس
  const ar = (aspect === 'auto' && vidAR > 0) ? vidAR : (AR[aspect] || 3 / 2);
  const cover = !!(anim && anim.fit === 'cover');
  let frameW = 0;
  let frameH = 0;
  if (w > 0 && h > 0) {
    const wider = w / h > ar;
    if (cover) {
      if (wider) { frameW = w; frameH = w / ar; } else { frameH = h; frameW = h * ar; }
    } else if (wider) { frameH = h; frameW = h * ar; } else { frameW = w; frameH = w / ar; }
  }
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

  // مشهد ورا مشهد: آخر ملف بيقفل وبعده يبدأ اللي بعده، وآخر مشهد يرجّع للأول لو الأنمي متكرر
  const onEnd = () => {
    if (single) {
      if (onCycle) onCycle();
      return;
    }
    if (ci + 1 < clips.length) setCi(ci + 1);
    else if (loop) { setCi(0); if (onCycle) onCycle(); }
  };

  const bg = (anim && anim.bg) || defaultAnime().bg;
  const bgStyle = bg.type === 'gradient'
    ? { backgroundImage: `linear-gradient(${Number(bg.angle) || 160}deg, ${bg.from || '#241A12'}, ${bg.to || '#0F1419'})` }
    : { backgroundColor: bg.color || '#0B0F14' };
  const lt = (anim && anim.lottie) || {};
  const ov = (anim && anim.overlay) || {};
  const box = (anim && anim.lottieBox) || {};

  // النص فوق الأنمي: المقاسات نسبة من أصغر بُعد للمسرح، عشان تفضل زي بعضها على أي شاشة
  const ovShift = ov.align === 'center' ? '-50%' : ov.align === 'left' ? '0' : '-100%';

  return (
    <div
      ref={ref}
      dir="rtl"
      className={`ar-stage ${heightPx && !isVideoAd ? 'ar-hfix' : `ar-${aspect.replace(':', 'x')}`} ${active ? '' : 'ar-paused'} ${className}`.trim()}
      style={heightPx && !isVideoAd ? { ...bgStyle, height: `${Math.round(heightPx)}px` } : bgStyle}
    >
      <div className="ar-frame" style={frameStyle}>
        {animeAsset(anim) === 'video' ? (
          <VideoStage
            video={anim && anim.video}
            playing={active}
            box={box}
            controls={videoControls}
            objectFit={cover ? 'cover' : 'contain'}
            onState={(st) => {
              if (st && st.w && st.h) setVidAR(st.w / st.h);
              if (onVideoState) onVideoState(st || {});
            }}
          />
        ) : (
        <LottieView
          key={`${anim && anim.id}-${ci}`}
          clip={clip}
          playing={active}
          speed={lt.speed}
          loop={single && loop}
          box={box}
          onEnd={onEnd}
        />
        )}
        {animeAsset(anim) !== 'video' && ov.enabled !== false && (ov.title || ov.subtitle || ov.badge) ? (
          <div
            className="ar-ov"
            style={{ left: `${Number(ov.x) || 96}%`, top: `${Number(ov.y) || 38}%`, transform: `translate(${ovShift}, -50%)`, textAlign: ov.align || 'right', color: ov.color || '#FFFFFF', alignItems: ov.align === 'center' ? 'center' : ov.align === 'left' ? 'flex-start' : 'flex-end' }}
          >
            {ov.badge ? <i style={{ fontSize: `${unit * 0.032}px` }}>{normText(ov.badge)}</i> : null}
            {ov.title ? <b style={{ fontSize: `${unit * 0.095}px` }}>{normText(ov.title)}</b> : null}
            {ov.subtitle ? <span style={{ fontSize: `${unit * 0.042}px` }}>{normText(ov.subtitle)}</span> : null}
          </div>
        ) : null}
        {anim && anim.role === 'greeting' && animeAsset(anim) !== 'video' && ov.enabled !== false && ov.bubble ? (
          <div
            className="ar-bubble"
            style={{
              left: `${Math.min(58, (Number(box.x) || 0) + (Number(box.w) || 40) * 0.85)}%`,
              top: `${Math.min(72, (Number(box.y) || 0) + (Number(box.h) || 70) * 0.06)}%`,
              fontSize: `${unit * 0.045}px`,
            }}
          >
            {normText(ov.bubble)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
