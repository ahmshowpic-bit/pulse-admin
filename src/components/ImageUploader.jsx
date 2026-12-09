import React, { useCallback, useEffect, useRef, useState } from 'react';
import { uploadWithProgress, MAX_BYTES } from '../lib/upload';

/* محرر صورة كامل: اختيار ← قص (تكبير/تصغير، سحب، تدوير ٩٠°) ← ضغط ← رفع بشريط نسبة.
   المقاس النهائي مقفول على outW×outH (نسبة المكان اللي الصورة هتظهر فيه).
   يشتغل باللمس (إصبع للسحب، إصبعين للتكبير) وبالماوس (سحب + عجلة + أزرار).
   onUploaded({url, publicId}) • onPreview(objectURL) • onMessage(text) */

const mb = (n) => (n / 1048576).toFixed(1);
const kb = (n) => Math.max(1, Math.round(n / 1024));

const EXT_OK = ['jpg', 'jpeg', 'jpe', 'png', 'webp', 'avif', 'gif', 'bmp', 'svg', 'heic', 'heif'];
const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,image/svg+xml,image/heic,image/heif,.jpg,.jpeg,.jpe,.png,.webp,.avif,.gif,.bmp,.svg,.heic,.heif';
const HEIC_RE = /(heic|heif)/i;

const FORMATS = [
  { id: 'image/jpeg', label: 'JPG', ext: 'jpg', lossy: true, hint: 'الأخف والأوسع توافقًا' },
  { id: 'image/webp', label: 'WebP', ext: 'webp', lossy: true, hint: 'أصغر حجم بنفس الجودة' },
  { id: 'image/png', label: 'PNG', ext: 'png', lossy: false, hint: 'بدون فقدان جودة' },
];

const extOf = (name) => String(name || '').split('.').pop().toLowerCase();
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toBlob = (cv, type, q) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('crop'))), type, q));

// فك ترميز الصورة: بنجرب createImageBitmap الأول (بيحترم اتجاه EXIF)،
// ولو فشل بنرجع لـ <img> + objectURL، ولو الاتنين فشلوا بنرجّع سبب مفصّل.
function loadImage(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = () => {
      const e = new Error('img-decode-failed');
      e.stage = 'img';
      rej(e);
    };
    im.src = url;
  });
}

async function decodeAny(file, url) {
  const notes = [];
  // 1) createImageBitmap
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (bmp && bmp.width && bmp.height) return { kind: 'bitmap', bmp, w: bmp.width, h: bmp.height, notes };
      notes.push('bitmap:empty');
    } catch (e) { notes.push('bitmap:' + ((e && e.name) || 'err')); }
  }
  // 2) <img>
  try {
    const im = await loadImage(url);
    if (im.naturalWidth && im.naturalHeight) return { kind: 'img', img: im, w: im.naturalWidth, h: im.naturalHeight, notes };
    notes.push('img:zero');
  } catch (e) { notes.push('img:' + ((e && e.message) || 'err')); }
  const err = new Error('decode-failed');
  err.notes = notes;
  throw err;
}

export default function ImageUploader({ cloudName, uploadPreset, outW, outH, label = 'رفع صورة', onUploaded, onMessage, onPreview }) {
  const [stage, setStage] = useState('idle'); // idle | crop | upload | done
  const [srcUrl, setSrcUrl] = useState('');
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [rot, setRot] = useState(0);      // 0 / 90 / 180 / 270
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [frameW, setFrameW] = useState(320);
  const [format, setFormat] = useState('image/jpeg');
  const [quality, setQuality] = useState(0.88);
  const [est, setEst] = useState(null);
  const [orig, setOrig] = useState(0);
  const [prog, setProg] = useState({ pct: 0, loaded: 0, total: 0 });
  const [err, setErr] = useState('');
  const [prevUrl, setPrevUrl] = useState(''); // معاينة حية جوه المحرر
  const [imgReady, setImgReady] = useState(0); // بيتزوّد لما صورة الإطار تحمّل

  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const srcRef = useRef(null);       // عنصر الصورة المحمّل (بيترسم منه على الكانفس)
  const srcUrlRef = useRef('');      // objectURL بتاعه
  const previewRef = useRef('');     // آخر objectURL اتبعت للصفحة الأم
  const fileRef = useRef(null);
  const retriedRef = useRef(false);      // الملف الأصلي (لعشان نعيد بناء الرابط لو الموبايل لغاه)
  const cbRef = useRef({ onPreview });
  const busyRef = useRef(false);
  const lastRef = useRef({ key: '', t: 0 });
  const handleRef = useRef({});
  const ptrs = useRef(new Map());
  const pinch = useRef(0);
  const centerRef = useRef(false);
  const stateRef = useRef({});
  stateRef.current = { nat, rot, zoom, off, frameW };

  useEffect(() => { cbRef.current.onPreview = onPreview; }, [onPreview]);

  const frameH = Math.round((frameW * outH) / outW);

  // أبعاد الصورة بعد التدوير (اللي بتحدد المساحة اللي بتغطي الإطار)
  const rotSwaps = rot % 180 !== 0;
  const effW = rotSwaps ? nat.h : nat.w;
  const effH = rotSwaps ? nat.w : nat.h;
  const base = effW && effH ? Math.max(frameW / effW, frameH / effH) : 1;
  const scale = base * zoom;

  const clampOff = (o, sc) => {
    const dw = effW * sc;
    const dh = effH * sc;
    return {
      x: dw <= frameW ? (frameW - dw) / 2 : clampN(o.x, frameW - dw, 0),
      y: dh <= frameH ? (frameH - dh) / 2 : clampN(o.y, frameH - dh, 0),
    };
  };

  const center = useCallback(() => {
    const s = stateRef.current;
    const rSwaps = s.rot % 180 !== 0;
    const w = rSwaps ? s.nat.h : s.nat.w;
    const h = rSwaps ? s.nat.w : s.nat.h;
    if (!w || !h) return;
    const fh = Math.round((s.frameW * outH) / outW);
    const b = Math.max(s.frameW / w, fh / h);
    setOff({ x: (s.frameW - w * b) / 2, y: (fh - h * b) / 2 });
  }, [outW, outH]);

  useEffect(() => {
    if (stage === 'crop' && frameRef.current && frameRef.current.parentElement) {
      const avail = frameRef.current.parentElement.clientWidth - 2;
      if (avail > 80) setFrameW(Math.min(420, avail));
    }
  }, [stage]);

  // توسيط عند أول تحميل أو تغيير التدوير/الإطار
  useEffect(() => {
    if (stage !== 'crop' || !nat.w) return;
    if (centerRef.current) { centerRef.current = false; center(); }
    else setOff((o) => clampOff(o, base * zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameW, frameH, nat.w, nat.h, rot, stage]);

  const clearPreview = useCallback(() => {
    if (previewRef.current) { URL.revokeObjectURL(previewRef.current); previewRef.current = ''; }
    setPrevUrl('');
    if (cbRef.current.onPreview) cbRef.current.onPreview('');
  }, []);

  const reset = () => {
    if (srcUrlRef.current) { URL.revokeObjectURL(srcUrlRef.current); srcUrlRef.current = ''; }
    setStage('idle'); setSrcUrl(''); setErr(''); setEst(null); setOrig(0);
    setRot(0); setZoom(1); setOff({ x: 0, y: 0 });
    busyRef.current = false;
    clearPreview();
  };

  useEffect(() => () => {
    if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
    if (previewRef.current) { URL.revokeObjectURL(previewRef.current); previewRef.current = ''; }
    if (cbRef.current.onPreview) cbRef.current.onPreview('');
  }, []);

  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!cloudName || !uploadPreset) { onMessage && onMessage('لازم تحط Cloud Name و Upload Preset في الإعدادات الأول.'); return; }
    if (busyRef.current) { onMessage && onMessage('استنى الرفع الحالي يخلص الأول.'); return; }
    const ext = extOf(file.name);
    // بنقبل أي حاجة المتصفح بيقول إنها صورة، أو امتدادها في القايمة.
    // الرفض الحقيقي (لو حصل) بيكون من فك الترميز نفسه، وبنقول السبب بالظبط.
    const isImg = /^image\//.test(file.type) || EXT_OK.includes(ext) || !file.type;
    if (!isImg) { onMessage && onMessage(`الصيغة «${ext || file.type || '؟'}» مش صورة مدعومة. المدعوم: JPG، PNG، WebP، AVIF، GIF، BMP، SVG، HEIC.`); return; }
    if (file.size > MAX_BYTES) { onMessage && onMessage(`الصورة ${mb(file.size)} ميجا، والحد الأقصى ١٠ ميجا.`); return; }
    const key = `${file.name}|${file.size}|${file.lastModified}`;
    if (lastRef.current.key === key && Date.now() - lastRef.current.t < 15000) { onMessage && onMessage('الصورة دي اترفعت دلوقتي.'); return; }

    // مش بنلغي الرابط القديم هنا: بعض المتصفحات على الموبايل بتلغي الصورة اللي بتترسم
    // لو الرابط اتلغى في نفس اللحظة. بنسيبه والجارد بيلمّه بعدين.
    const url = URL.createObjectURL(file);
    fileRef.current = file;
    retriedRef.current = false;
    let dec;
    try {
      dec = await decodeAny(file, url);
    } catch (ex) {
      URL.revokeObjectURL(url);
      const meta = `${file.type || 'بدون نوع'} · ${ext || 'بدون امتداد'} · ${mb(file.size)} ميجا`;
      // خطة بديلة: المتصفح مش قادر يفك الصورة (HEIC من آيفون، أو صيغة غريبة) — بنرفعها زي ما هي
      // على Cloudinary (بيقبل أغلب الصيغ ويحوّلها عند العرض)، فالمستخدم مش بيتوقف.
      try {
        onMessage && onMessage(`الصورة بصيغة مش مقروءة في المتصفح (${meta}) — بترفع زي ما هي بدون قص…`);
        const up3 = await uploadWithProgress(file, cloudName, uploadPreset, (pct, loaded, total) => setProg({ pct, loaded, total }), handleRef.current, `raw-${Date.now()}.${ext || 'img'}`);
        lastRef.current = { key, t: Date.now() };
        onUploaded && onUploaded(up3);
        onMessage && onMessage('اترفعت ✓ (بدون قص — الصيغة مش مدعومة في المتصفح)');
        return;
      } catch (e2) {
        onMessage && onMessage(`مش قادر أقرا ولا أرفع الصورة دي (${meta}). جرّب تصوّرها تاني من الكاميرا أو تحوّلها لـ JPG.`);
        return;
      }
    }
    const w = dec.w || outW;
    const h = dec.h || outH;
    if (!dec.w || !dec.h) onMessage && onMessage('الصورة من غير مقاس معروف — هنرسمها بمقاس البانر كامل.');
    // على الموبايل بعض المتصفحات بتلغي blob URL قبل ما الصورة ترسم، فبنستخدم dataURL
    // للملفات لحد ٦ ميجا (بتغطي صور الموبايل العادية) وبنسيب blob للأكبر منها.
    let showUrl = url;
    if (file.size <= 6 * 1024 * 1024) {
      try {
        const d = await new Promise((res) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result || ''));
          fr.onerror = () => res('');
          fr.readAsDataURL(file);
        });
        if (d) showUrl = d;
      } catch (e) { /* بنكمل بالـ blob */ }
    }
    srcUrlRef.current = showUrl;
    // بنرسم من عنصر <img> دايمًا: لو فك الترميز رجع bitmap بنحوّله لعنصر صورة بنفس الـ URL
    // بنرسم من نفس اللي بيترسم في الإطار: bitmap لو موجود، وإلا عنصر <img> من نفس
    // الرابط اللي بنعرضه (dataURL). قبل كده كنا بنحمّل من blob URL تاني وكان بيفشل على الموبايل.
    if (dec.kind === 'img' && dec.img) srcRef.current = dec.img;
    else if (dec.bmp) srcRef.current = dec.bmp;
    if (!srcRef.current) {
      try { srcRef.current = await loadImage(showUrl); } catch (e) { srcRef.current = null; }
    }
    setImgReady((n) => n + 1);
    setNat({ w, h });
    setSrcUrl(showUrl);
    setOrig(file.size);
    setRot(0); setZoom(1); setErr(''); setEst(null);
    centerRef.current = true;
    setOff({ x: 0, y: 0 });
    lastRef.current = { key, t: 0 };
    setStage('crop');
    if (w < outW || h < outH) onMessage && onMessage(`الصورة ${w}×${h} أصغر من ${outW}×${outH}، هتبان أقل جودة.`);
  };

  // تكبير حول نقطة معينة (نسبة من الإطار): النقطة اللي تحت الإصبع/الماوس تفضل مكانها
  const zoomAt = (nz, fx = 0.5, fy = 0.5) => {
    const z = clampN(nz, 1, 5);
    const s0 = base * zoom;
    const s1 = base * z;
    const px = (frameW * fx - off.x) / s0;   // نقطة في الصورة (بكسل مصدر بعد الدوران)
    const py = (frameH * fy - off.y) / s0;
    setZoom(z);
    setOff(clampOff({ x: frameW * fx - px * s1, y: frameH * fy - py * s1 }, s1));
  };

  const down = (e) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* تجاهل */ }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch.current = 0;
  };
  const move = (e) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const prev = { ...p };
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current) zoomAt(zoom * (d / pinch.current));
      pinch.current = d;
    } else {
      setOff((o) => clampOff({ x: o.x + (e.clientX - prev.x), y: o.y + (e.clientY - prev.y) }, scale));
    }
  };
  const up = (e) => { ptrs.current.delete(e.pointerId); pinch.current = 0; };

  const onWheel = (e) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    zoomAt(zoom * (e.deltaY < 0 ? 1.1 : 0.91), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };

  const rotate = () => {
    setRot((r) => (r + 90) % 360);
    setZoom(1);
    centerRef.current = true;
  };

  const resetView = () => {
    setRot(0); setZoom(1);
    centerRef.current = true;
    center();
  };

  const drawCanvas = () => {
    const cv = document.createElement('canvas');
    cv.width = outW; cv.height = outH;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // بنرسم من نفس الصورة اللي باينة في الإطار. لو المرجع مش متحدّث بناخد العنصر الظاهر نفسه.
    const okImg = (el) => el && ((el.naturalWidth || el.width || 0) > 0);
    const im = okImg(srcRef.current) ? srcRef.current : (okImg(imgRef.current) ? imgRef.current : null);
    // بنرفض التصدير بس لو فعلاً مفيش صورة مرسومة (بدل ما نرفع كانفس أبيض فاضي)
    if (!im) throw new Error('no-image');
    const k = outW / frameW; // معامل التحويل من بكسل الإطار لبكسل الناتج
    const cx = off.x + (effW * scale) / 2 - frameW / 2;
    const cy = off.y + (effH * scale) / 2 - frameH / 2;
    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.translate(cx * k, cy * k);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(scale * k, scale * k);
    ctx.drawImage(im, -nat.w / 2, -nat.h / 2, nat.w, nat.h);
    ctx.restore();
    return cv;
  };

  // الحجم المتوقع + المعاينة الحية (بعد أي تغيير في القص، بتأخير بسيط)
  useEffect(() => {
    if (stage !== 'crop' || !nat.w) return undefined;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const blob = await toBlob(drawCanvas(), format, quality);
        if (!alive) return;
        setEst({ bytes: blob.size });
        // dataURL مش objectURL: المتصفحات على الموبايل بتلغي الـ objectURL بعد الرسم
        // فالمعاينة كانت بتطلع أيقونة صورة مكسورة.
        const u = await new Promise((res) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result || ''));
          fr.onerror = () => res('');
          fr.readAsDataURL(blob);
        });
        if (!u) return;
        setPrevUrl(u);
        previewRef.current = '';
        if (cbRef.current.onPreview) cbRef.current.onPreview(u);
      } catch (e) { if (alive) setEst(null); }
    }, 180);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, zoom, rot, off.x, off.y, quality, format, nat.w, nat.h, frameW, imgReady]);

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setErr(''); setProg({ pct: 0, loaded: 0, total: 0 }); setStage('upload');
    const fmt = FORMATS.find((f) => f.id === format) || FORMATS[0];
    try {
      const blob = await toBlob(drawCanvas(), format, quality);
      const up2 = await uploadWithProgress(blob, cloudName, uploadPreset, (pct, loaded, total) => setProg({ pct, loaded, total }), handleRef.current, `offer-${Date.now()}.${fmt.ext}`);
      lastRef.current.t = Date.now();
      setStage('done'); setSrcUrl('');
      busyRef.current = false;
      clearPreview();
      onUploaded && onUploaded(up2);
      setTimeout(() => setStage('idle'), 2500);
    } catch (ex) {
      busyRef.current = false;
      if (ex && ex.aborted) { setStage('crop'); return; }
      const m = ex && ex.message;
      setErr(m === 'no-image' ? 'الصورة مش محمّلة جوه المحرر. ارفعها تاني أو استنى ثانية وجرّب.' : /network|timeout/.test(m) ? 'النت قطع أو بطيء. جرّب تاني.' : /preset|unsigned|Upload preset/i.test(m || '') ? 'الـ Preset غلط أو مش Unsigned.' : `الرفع فشل: ${String(m).slice(0, 80)}`);
      setStage('crop');
    }
  };

  const cancelUpload = () => { if (handleRef.current.abort) handleRef.current.abort(); };

  if (stage === 'idle' || stage === 'done') {
    return (
      <div className="uploader">
        <label className="btn small ghost" style={{ cursor: 'pointer' }}>
          {label}
          <input type="file" accept={ACCEPT} style={{ display: 'none' }} onChange={pick} />
        </label>
        {stage === 'done' && <span className="uok">اترفعت ✓</span>}
        <span className="fhint" dir="auto">المقاس النهائي {outW}×{outH} • حد أقصى ١٠ ميجا • JPG / PNG / WebP / AVIF / GIF / BMP / SVG / HEIC</span>
      </div>
    );
  }

  const fmt = FORMATS.find((f) => f.id === format) || FORMATS[0];

  return (
    <div className="cropbox">
      <div className="cropwrap">
        <div className="cropframe" ref={frameRef} style={{ width: frameW, height: frameH }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={onWheel}>
          {srcUrl && (
            <div style={{ position: 'absolute', left: off.x, top: off.y, width: effW * scale, height: effH * scale }}>
              <img ref={imgRef} src={srcUrl} alt="" draggable={false}
                onLoad={() => {
                  // الصورة اللي باينة في الإطار هي أضمن مصدر للرسم
                  if (!srcRef.current && imgRef.current) srcRef.current = imgRef.current;
                  setImgReady((n) => n + 1);
                }}
                onError={() => {
                  // لو المتصفح لغى الرابط، بنعيد بناءه من الملف الأصلي مرة واحدة
                  if (fileRef.current && !retriedRef.current) {
                    retriedRef.current = true;
                    try { const u2 = URL.createObjectURL(fileRef.current); srcUrlRef.current = u2; setSrcUrl(u2); } catch (e) {}
                  }
                }}
                style={{
                  position: 'absolute', left: (effW * scale - nat.w * scale) / 2, top: (effH * scale - nat.h * scale) / 2,
                  width: nat.w * scale, height: nat.h * scale, transform: `rotate(${rot}deg)`, transformOrigin: 'center center', maxWidth: 'none',
                }} />
            </div>
          )}
          <div className="cropgrid" />
          <span className="croplbl" dir="ltr">{outW} × {outH}</span>
        </div>
        <div className="cropprev">
          <span className="fhint">زي ما هتبان في التطبيق</span>
          <div className="cropprevbox" style={{ aspectRatio: `${outW} / ${outH}` }}>
            {prevUrl ? <img src={prevUrl} alt="" /> : <span className="fhint">…</span>}
          </div>
        </div>
      </div>

      {stage === 'crop' && (
        <>
          <div className="cropctl">
            <button type="button" className="cbtn" onClick={() => zoomAt(zoom / 1.15)} aria-label="تصغير">−</button>
            <input type="range" min="1" max="5" step="0.01" value={zoom} onChange={(e) => zoomAt(Number(e.target.value))} />
            <button type="button" className="cbtn" onClick={() => zoomAt(zoom * 1.15)} aria-label="تكبير">+</button>
          </div>
          <div className="cropctl" style={{ flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="btn small ghost" onClick={rotate}>تدوير ٩٠°</button>
            <button type="button" className="btn small ghost" onClick={resetView}>إعادة ضبط</button>
            <span className="fhint" style={{ marginInlineStart: 'auto' }}>اسحب بإصبع أو ماوس • إصبعين أو عجلة الماوس للتكبير</span>
          </div>
          <div className="cropctl" style={{ flexWrap: 'wrap', gap: 6 }}>
            <span>الصيغة</span>
            {FORMATS.map((f) => (
              <button key={f.id} type="button" className={`btn small ${format === f.id ? '' : 'ghost'}`} style={{ padding: '4px 12px' }} onClick={() => setFormat(f.id)}>{f.label}</button>
            ))}
            <span className="fhint" style={{ marginInlineStart: 'auto' }}>{fmt.hint}</span>
          </div>
          {fmt.lossy ? (
            <div className="cropctl">
              <span>الضغط</span>
              <input type="range" min="0.5" max="0.95" step="0.01" value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
              <span dir="ltr" style={{ minWidth: 42, textAlign: 'center' }}>{Math.round(quality * 100)}٪</span>
            </div>
          ) : null}
          <div className="fhint" dir="auto">
            الصورة بتتقص بس، مش بتتمطّ.
            {est ? ` • الحجم بعد الرفع ≈ ${kb(est.bytes)} ك.ب${orig ? ` (الأصلي ${mb(orig)} ميجا)` : ''}` : ''}
          </div>
          {err && <div className="errmsg">{err}</div>}
          <div className="row"><button type="button" className="btn small" onClick={confirm}>تأكيد ورفع</button><button type="button" className="btn small ghost" onClick={reset}>إلغاء</button></div>
        </>
      )}
      {stage === 'upload' && (
        <>
          <div className="progbar" role="progressbar" aria-valuenow={prog.pct} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${prog.pct}%` }} /></div>
          <div className="progtxt"><span>بيترفع… {prog.pct}٪</span><span>{prog.total ? `${mb(prog.loaded)} / ${mb(prog.total)} ميجا` : ''}</span></div>
          <div className="row"><button type="button" className="btn small ghost" onClick={cancelUpload}>إلغاء الرفع</button></div>
        </>
      )}
    </div>
  );
}
