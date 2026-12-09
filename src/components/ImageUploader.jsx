import React, { useCallback, useEffect, useRef, useState } from 'react';
import { uploadWithProgress, MAX_BYTES } from '../lib/upload';

/* اختيار صورة ← قص بمقاس ثابت (من غير تمطيط) ← ضغط ← رفع بشريط نسبة.
   outW/outH = المقاس النهائي بالبكسل. onUploaded({url, publicId}).
   onPreview(url) = صورة القص الجاهزة قبل الرفع (عشان تبان في معاينة العرض فورًا)، و('') لما تتلغي. */
const mb = (n) => (n / 1048576).toFixed(1);
const kb = (n) => Math.max(1, Math.round(n / 1024));

// الصيغ اللي بنقبلها. المتصفح بيقرا أغلبها لوحده، والباقي بنقول للعميل يحوّله.
const EXT_OK = ['jpg', 'jpeg', 'jpe', 'png', 'webp', 'avif', 'gif', 'bmp', 'svg', 'heic', 'heif'];
const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,image/svg+xml,image/heic,image/heif,.jpg,.jpeg,.jpe,.png,.webp,.avif,.gif,.bmp,.svg,.heic,.heif';
const HEIC_RE = /(heic|heif)/i;

const FORMATS = [
  { id: 'image/jpeg', label: 'JPG', ext: 'jpg', lossy: true, hint: 'الأخف والأوسع توافقًا' },
  { id: 'image/webp', label: 'WebP', ext: 'webp', lossy: true, hint: 'أصغر حجم بنفس الجودة' },
  { id: 'image/png', label: 'PNG', ext: 'png', lossy: false, hint: 'بدون فقدان جودة' },
];

const extOf = (name) => String(name || '').split('.').pop().toLowerCase();

/* فك ترميز الصورة. createImageBitmap بيحترم اتجاه EXIF بتاع صور الموبايل،
   فالصورة ما تطلعش مقلوبة زي ما كان بيحصل مع <img> لوحده. */
async function decodeImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { src: bmp, w: bmp.width, h: bmp.height, url };
  } catch (e) { /* نجرّب <img> */ }
  const img = await new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('decode'));
    im.src = url;
  }).catch((err) => { URL.revokeObjectURL(url); throw err; });
  return { src: img, w: img.naturalWidth || 0, h: img.naturalHeight || 0, url };
}

const toBlob = (cv, type, q) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('crop'))), type, q));

export default function ImageUploader({ cloudName, uploadPreset, outW, outH, label = 'رفع صورة', onUploaded, onMessage, onPreview }) {
  const [stage, setStage] = useState('idle'); // idle | crop | upload | done
  const [srcUrl, setSrcUrl] = useState('');
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [frameW, setFrameW] = useState(320);
  const [format, setFormat] = useState('image/jpeg');
  const [quality, setQuality] = useState(0.88);
  const [est, setEst] = useState(null); // { bytes }
  const [orig, setOrig] = useState(0); // حجم الملف الأصلي
  const [prog, setProg] = useState({ pct: 0, loaded: 0, total: 0 });
  const [err, setErr] = useState('');
  const frameRef = useRef(null);
  const imgRef = useRef(null);      // العنصر المعروض في إطار القص
  const srcRef = useRef(null);      // الصورة المفكوكة اللي بنرسم منها
  const srcUrlRef = useRef('');     // objectURL بتاعها (لو استخدمناها)
  const previewRef = useRef('');    // آخر objectURL بعتناه للمعاينة
  const cbRef = useRef({ onPreview });
  const busyRef = useRef(false);    // حارس: رفع واحد بس في نفس الوقت
  const lastRef = useRef({ key: '', t: 0 });
  const handleRef = useRef({});
  const ptrs = useRef(new Map());
  const pinch = useRef(0);
  const centerRef = useRef(false);
  const frameH = Math.round((frameW * outH) / outW);

  useEffect(() => { cbRef.current.onPreview = onPreview; }, [onPreview]);

  const base = nat.w ? Math.max(frameW / nat.w, frameH / nat.h) : 1;
  const scale = base * zoom;
  const clamp = (o, sc) => {
    const dw = nat.w * sc, dh = nat.h * sc;
    return { x: Math.min(0, Math.max(frameW - dw, o.x)), y: Math.min(0, Math.max(frameH - dh, o.y)) };
  };

  useEffect(() => { if (stage === 'crop' && frameRef.current) setFrameW(Math.min(420, frameRef.current.parentElement.clientWidth - 2)); }, [stage]);

  // أول ما الصورة تتحمّل (أو عرض الإطار يتغيّر) بنوسّطها في إطار القص
  useEffect(() => {
    if (stage !== 'crop' || !nat.w) return;
    const b = Math.max(frameW / nat.w, frameH / nat.h);
    if (centerRef.current) {
      centerRef.current = false;
      setOff({ x: (frameW - nat.w * b) / 2, y: (frameH - nat.h * b) / 2 });
    } else {
      setOff((o) => clamp(o, b * zoom));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameW, frameH, nat.w, nat.h, stage]);

  const clearPreview = useCallback(() => {
    if (previewRef.current) { URL.revokeObjectURL(previewRef.current); previewRef.current = ''; }
    if (cbRef.current.onPreview) cbRef.current.onPreview('');
  }, []);

  const reset = () => {
    if (srcUrlRef.current) { URL.revokeObjectURL(srcUrlRef.current); srcUrlRef.current = ''; }
    setStage('idle'); setSrcUrl(''); setErr(''); setEst(null); setOrig(0);
    busyRef.current = false;
    clearPreview();
  };

  useEffect(() => () => {
    if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
    if (previewRef.current) { URL.revokeObjectURL(previewRef.current); previewRef.current = ''; }
    // لو المكوّن اتشال والصورة لسه ما اترفعتش، بنرجّع المعاينة لصورة العرض المحفوظة
    if (cbRef.current.onPreview) cbRef.current.onPreview('');
  }, []);

  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!cloudName || !uploadPreset) { onMessage && onMessage('لازم تحط Cloud Name و Upload Preset في الإعدادات الأول.'); return; }
    if (busyRef.current) { onMessage && onMessage('استنى الرفع الحالي يخلص الأول.'); return; }
    const ext = extOf(file.name);
    const isImg = /^image\//.test(file.type) || EXT_OK.includes(ext);
    if (!isImg) { onMessage && onMessage(`الصيغة «${ext || file.type || '؟'}» مش صورة مدعومة. المدعوم: JPG، PNG، WebP، AVIF، GIF، BMP، SVG، HEIC.`); return; }
    if (file.size > MAX_BYTES) { onMessage && onMessage(`الصورة ${mb(file.size)} ميجا، والحد الأقصى ١٠ ميجا.`); return; }
    const key = `${file.name}|${file.size}|${file.lastModified}`;
    if (lastRef.current.key === key && Date.now() - lastRef.current.t < 15000) { onMessage && onMessage('الصورة دي اترفعت دلوقتي.'); return; }

    let dec;
    try {
      dec = await decodeImage(file);
    } catch (ex) {
      onMessage && onMessage(HEIC_RE.test(file.type) || HEIC_RE.test(ext)
        ? 'صيغة HEIC/HEIF مش مقروءة في المتصفح ده. حوّلها لـ JPG (آيفون: الإعدادات › الكاميرا › التنسيقات › الأكثر توافقًا) وارفعها تاني.'
        : 'مش قادر أقرا الصورة دي. جرّب تحوّلها لـ JPG وارفعها تاني.');
      return;
    }
    // SVG من غير مقاس ثابت: بنعتبره بمقاس البانر وبيرسم كامل بدون قص
    const w = dec.w || outW;
    const h = dec.h || outH;
    if (!dec.w || !dec.h) onMessage && onMessage('الصورة SVG من غير مقاس — هنرسمها بمقاس البانر كامل.');

    if (dec.url) srcUrlRef.current = dec.url;
    srcRef.current = dec.src;
    setNat({ w, h });
    setSrcUrl(dec.url || '');
    setOrig(file.size);
    setZoom(1); setErr(''); setEst(null);
    centerRef.current = true;
    setOff({ x: 0, y: 0 });
    lastRef.current = { key, t: 0 };
    setStage('crop');
    if (w < outW || h < outH) onMessage && onMessage(`الصورة ${w}×${h} أصغر من ${outW}×${outH}، هتبان أقل جودة.`);
  };

  const applyZoom = (z) => {
    const nz = Math.min(4, Math.max(1, z));
    const ns = base * nz;
    const cx = (frameW / 2 - off.x) / scale, cy = (frameH / 2 - off.y) / scale;
    setZoom(nz);
    setOff(clamp({ x: frameW / 2 - cx * ns, y: frameH / 2 - cy * ns }, ns));
  };

  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = 0; };
  const move = (e) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const prev = { ...p };
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current) applyZoom(zoom * (d / pinch.current));
      pinch.current = d;
    } else {
      setOff((o) => clamp({ x: o.x + (e.clientX - prev.x), y: o.y + (e.clientY - prev.y) }, scale));
    }
  };
  const up = (e) => { ptrs.current.delete(e.pointerId); pinch.current = 0; };

  const drawCanvas = () => {
    const cv = document.createElement('canvas');
    cv.width = outW; cv.height = outH;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, outW, outH); // البانر بيتعرض فوق خلفية فاتحة، فبنثبّت الأبيض
    ctx.imageSmoothingQuality = 'high';
    if (srcRef.current) {
      ctx.drawImage(srcRef.current, -off.x / scale, -off.y / scale, frameW / scale, frameH / scale, 0, 0, outW, outH);
    }
    return cv;
  };

  // الحجم المتوقع + صورة المعاينة: بيتحسبوا بعد ما القص أو الجودة يتغيّروا (بـ debounce)
  useEffect(() => {
    if (stage !== 'crop' || !nat.w) return undefined;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const blob = await toBlob(drawCanvas(), format, quality);
        if (!alive) return;
        setEst({ bytes: blob.size });
        if (cbRef.current.onPreview) {
          if (previewRef.current) URL.revokeObjectURL(previewRef.current);
          previewRef.current = URL.createObjectURL(blob);
          cbRef.current.onPreview(previewRef.current);
        }
      } catch (e) { if (alive) setEst(null); }
    }, 200);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, zoom, off.x, off.y, quality, format, nat.w, nat.h]);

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
      setErr(/network|timeout/.test(m) ? 'النت قطع أو بطيء. جرّب تاني.' : /preset|unsigned|Upload preset/i.test(m || '') ? 'الـ Preset غلط أو مش Unsigned.' : `الرفع فشل: ${String(m).slice(0, 80)}`);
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
      <div className="cropframe" ref={frameRef} style={{ width: frameW, height: frameH }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => applyZoom(zoom * (e.deltaY < 0 ? 1.08 : 0.93))}>
        {srcUrl && <img ref={imgRef} src={srcUrl} alt="" draggable={false} style={{ width: nat.w * scale, height: nat.h * scale, left: off.x, top: off.y }} />}
        <div className="cropgrid" />
        <span className="croplbl" dir="ltr">{outW} × {outH}</span>
      </div>
      {stage === 'crop' && (
        <>
          <div className="cropctl"><span>تصغير</span><input type="range" min="1" max="4" step="0.02" value={zoom} onChange={(e) => applyZoom(Number(e.target.value))} /><span>تكبير</span></div>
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
            اسحب الصورة لتحريكها • الصورة بتتقص بس، مش بتتمطّ.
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
