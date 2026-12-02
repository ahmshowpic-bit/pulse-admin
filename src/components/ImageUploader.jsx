import React, { useEffect, useMemo, useRef, useState } from 'react';
import { uploadWithProgress, MAX_BYTES } from '../lib/upload';

// اختيار صورة ← قص بمقاس ثابت (من غير تمطيط) ← رفع بشريط نسبة.
// outW/outH = المقاس النهائي بالبكسل. onUploaded({url, publicId}).
const mb = (n) => (n / 1048576).toFixed(1);

export default function ImageUploader({ cloudName, uploadPreset, outW, outH, label = 'رفع صورة', onUploaded, onMessage }) {
  const [stage, setStage] = useState('idle'); // idle | crop | upload | done
  const [src, setSrc] = useState('');
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [frameW, setFrameW] = useState(320);
  const [prog, setProg] = useState({ pct: 0, loaded: 0, total: 0 });
  const [err, setErr] = useState('');
  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const busyRef = useRef(false);          // حارس: رفع واحد بس في نفس الوقت
  const lastRef = useRef({ key: '', t: 0 });
  const handleRef = useRef({});
  const ptrs = useRef(new Map());
  const pinch = useRef(0);
  const frameH = Math.round((frameW * outH) / outW);

  const base = nat.w ? Math.max(frameW / nat.w, frameH / nat.h) : 1;
  const scale = base * zoom;
  const clamp = (o, sc) => {
    const dw = nat.w * sc, dh = nat.h * sc;
    return { x: Math.min(0, Math.max(frameW - dw, o.x)), y: Math.min(0, Math.max(frameH - dh, o.y)) };
  };

  useEffect(() => { if (stage === 'crop' && frameRef.current) setFrameW(Math.min(420, frameRef.current.parentElement.clientWidth - 2)); }, [stage]);

  const reset = () => { setStage('idle'); setSrc(''); setErr(''); busyRef.current = false; };

  const pick = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!cloudName || !uploadPreset) { onMessage && onMessage('لازم تحط Cloud Name و Upload Preset في الإعدادات الأول.'); return; }
    if (busyRef.current) { onMessage && onMessage('استنى الرفع الحالي يخلص الأول.'); return; }
    if (!/^image\//.test(file.type)) { onMessage && onMessage('الملف لازم يكون صورة.'); return; }
    if (file.size > MAX_BYTES) { onMessage && onMessage(`الصورة ${mb(file.size)} ميجا، والحد الأقصى ١٠ ميجا.`); return; }
    const key = `${file.name}|${file.size}|${file.lastModified}`;
    if (lastRef.current.key === key && Date.now() - lastRef.current.t < 15000) { onMessage && onMessage('الصورة دي اترفعت دلوقتي.'); return; }
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        setNat({ w: im.naturalWidth, h: im.naturalHeight });
        setSrc(String(fr.result)); setZoom(1); setErr('');
        const b = Math.max(frameW / im.naturalWidth, frameH / im.naturalHeight);
        setOff({ x: (frameW - im.naturalWidth * b) / 2, y: (frameH - im.naturalHeight * b) / 2 });
        lastRef.current = { key, t: 0 };
        setStage('crop');
        if (im.naturalWidth < outW || im.naturalHeight < outH) onMessage && onMessage(`الصورة ${im.naturalWidth}×${im.naturalHeight} أصغر من ${outW}×${outH}، هتبان أقل جودة.`);
      };
      im.onerror = () => onMessage && onMessage('مش قادر أقرا الصورة دي.');
      im.src = String(fr.result);
    };
    fr.readAsDataURL(file);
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

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setErr(''); setProg({ pct: 0, loaded: 0, total: 0 }); setStage('upload');
    try {
      const cv = document.createElement('canvas');
      cv.width = outW; cv.height = outH;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgRef.current, -off.x / scale, -off.y / scale, frameW / scale, frameH / scale, 0, 0, outW, outH);
      const blob = await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('crop'))), 'image/jpeg', 0.88));
      const up2 = await uploadWithProgress(blob, cloudName, uploadPreset, (pct, loaded, total) => setProg({ pct, loaded, total }), handleRef.current);
      lastRef.current.t = Date.now();
      setStage('done'); setSrc('');
      busyRef.current = false;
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
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={pick} />
        </label>
        {stage === 'done' && <span className="uok">اترفعت ✓</span>}
        <span className="fhint" dir="auto">المقاس النهائي {outW}×{outH} • حد أقصى ١٠ ميجا</span>
      </div>
    );
  }

  return (
    <div className="cropbox">
      <div className="cropframe" ref={frameRef} style={{ width: frameW, height: frameH }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => applyZoom(zoom * (e.deltaY < 0 ? 1.08 : 0.93))}>
        {src && <img ref={imgRef} src={src} alt="" draggable={false} style={{ width: nat.w * scale, height: nat.h * scale, left: off.x, top: off.y }} />}
        <div className="cropgrid" />
        <span className="croplbl" dir="ltr">{outW} × {outH}</span>
      </div>
      {stage === 'crop' && (
        <>
          <div className="cropctl"><span>تصغير</span><input type="range" min="1" max="4" step="0.02" value={zoom} onChange={(e) => applyZoom(Number(e.target.value))} /><span>تكبير</span></div>
          <div className="fhint">اسحب الصورة لتحريكها. الصورة بتتقص بس، مش بتتمطّ.</div>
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
