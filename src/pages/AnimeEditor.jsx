import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db, ref, set } from '../firebase';
import { useNodeState } from '../hooks';
import AnimeCard, { defaultAnime, lottieMeta, animeClips, animeTotalMs, animeAsset, inSlot, slotOptions, slotLabel, slotWindow, slotCenter, normalizeSlots, ASPECTS, FITS } from '../anim-renderer';
import { animeIn, lottieDataIn, byteLen, KB } from '../lib/anime-portable';
import { useCloudinary } from '../lib/cloudinary';
import { uploadVideoWithProgress } from '../lib/upload';
import { deleteAssets, markPending, clearPending, usedIn } from '../lib/assets';
import '../anim-editor.css';

const MAX_BYTES = 819200;
const MAX_VID_BYTES = 8 * 1024 * 1024; // 8 ميجا
const MAX_VID_MS = 40000; // 40 ثانية

// قراءة مدة/أبعاد الفيديو من الملف نفسه: مجرد معلومة إضافية، مش شرط للرفع.
// على الموبايل الـ<video> بيرجع أخطاء كتير وهو سليم (الميتاداتا لسه متحملتش، codec string مختلف)،
// فالتحقق الحقيقي بعد الرفع من رد Cloudinary نفسه.
const probeVideo = (file) => new Promise((resolve) => {
  let url = '';
  let v = null;
  let done = false;
  const fin = (o) => {
    if (done) return;
    done = true;
    try { if (url) URL.revokeObjectURL(url); } catch (e) { /* تجاهل */ }
    resolve(o || {});
  };
  try {
    url = URL.createObjectURL(file);
    v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.onloadedmetadata = () => fin({ durationMs: Math.round((Number(v.duration) || 0) * 1000), w: v.videoWidth || 0, h: v.videoHeight || 0 });
    v.onerror = () => fin({});
    v.src = url;
  } catch (e) { fin({}); }
  setTimeout(() => fin({}), 4000);
});
const ALIGN = [['right', 'يمين'], ['center', 'وسط'], ['left', 'شمال']];
const ROLES = [['greeting', 'ترحيب (مرة واحدة)'], ['idle', 'لفة مستمرة']];

function fill(raw) {
  const d = defaultAnime();
  const r = raw || {};
  return {
    ...d,
    ...r,
    bg: { ...d.bg, ...(r.bg || {}) },
    lottie: { ...d.lottie, ...(r.lottie || {}) },
    sequence: Array.isArray(r.sequence) ? r.sequence : [],
    lottieBox: { ...d.lottieBox, ...(r.lottieBox || {}) },
    overlay: { ...d.overlay, ...(r.overlay || {}) },
    placement: { ...d.placement, ...(r.placement || {}) },
    source: { ...d.source, ...(r.source || {}) },
  };
}

export default function AnimeEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const { value: rec, loading, error, reload } = useNodeState(`animations/${id}`, null);
  const [a, setA] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [playing, setPlaying] = useState(true);
  const [nonce, setNonce] = useState(0);
  const fileRef = useRef(null);
  const seqRef = useRef(null);
  const vidRef = useRef(null);
  const fbRef = useRef(null);
  const pendRef = useRef({ main: '', fb: '' });
  const [vidUp, setVidUp] = useState(-1); // -1 = مفيش رفع شغال، 0..100 نسبة الرفع
  const [vidWho, setVidWho] = useState('');
  const { cloudName, uploadPreset } = useCloudinary();
  // كل الأنمي: بنستخدمه عشان ما نمسحش أصل مستخدم في سجل تاني
  const { value: allAnims } = useNodeState('animations', null);
  const othersNode = useMemo(() => {
    const o = { ...(allAnims || {}) };
    if (id) delete o[id];
    return o;
  }, [allAnims, id]);
  const dropAsset = async (publicId, type) => {
    if (!publicId) return;
    if (usedIn(othersNode, publicId)) return; // لسه مستخدم في سجل تاني — ما نمسحهوش
    await deleteAssets([{ publicId, type }]);
  };
  // جدول أوقات اليوم: نفس اللي التطبيق بيقراه من settings/animeSlots
  const { value: slotsRaw } = useNodeState('settings/animeSlots', null);
  const slots = useMemo(() => normalizeSlots(slotsRaw).slots, [slotsRaw]);

  useEffect(() => { if (rec) { setA(fill(rec)); setDirty(false); } }, [rec]);

  const up = (patch) => { setA((cur) => ({ ...cur, ...patch })); setDirty(true); setMsg(''); };
  const upIn = (key, patch) => { setA((cur) => ({ ...cur, [key]: { ...(cur[key] || {}), ...patch } })); setDirty(true); setMsg(''); };

  const touch = () => set(ref(db, 'settings/versions/animations'), Date.now()).catch(() => {});
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 3000); };

  // رفع الفيديو: نفس أسلوب ملف Lottie — مفيش لصق روابط للمستخدم، بيختار ملف من جهازه
  const onVideoFile = async (e, which) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr(''); setMsg('');
    const nm = String(f.name || '').toLowerCase();
    const mime = String(f.type || '').toLowerCase();
    // القبول بالامتداد أو بنوع الملف — مش بنعتمد على قدرة المتصفح على تشغيل الملف
    const okExt = /\.(mp4|webm)$/.test(nm) || mime === 'video/mp4' || mime === 'video/webm';
    if (!okExt) { setErr(`نوع الملف مش مدعوم (${mime || nm || 'غير معروف'}) — لازم mp4 أو webm.`); return; }
    if (which === 'fb' && !(/\.mp4$/.test(nm) || mime === 'video/mp4')) { setErr('نسخة البديل لازم تكون mp4.'); return; }
    if (f.size > MAX_VID_BYTES) { setErr(`حجم الفيديو ${Math.round((f.size / 1048576) * 10) / 10} ميجا — الحد 8 ميجا.`); return; }
    if (!cloudName || !uploadPreset) { setErr('إعدادات Cloudinary مش متظبطة (adminConfig/cloudinary أو settings).'); return; }
    const meta = await probeVideo(f); // معلومة مساعدة بس — لو فشلت بنكمل عادي
    setVidUp(0); setVidWho(which);
    let r = null;
    try {
      r = await uploadVideoWithProgress(f, cloudName, uploadPreset, (p) => setVidUp(p));
    } catch (er) {
      setErr(`الرفع ما تمش: ${(er && er.message) || 'خطأ'}${mime ? ` (نوع الملف: ${mime})` : ''}`);
      setVidUp(-1); setVidWho('');
      return;
    }
    const durMs = Number(r.durationMs) || Number(meta.durationMs) || 0;
    const bytes = Number(r.bytes) || f.size;
    // التحقق الحقيقي بعد الرفع: Cloudinary بيرجّع المدة والأبعاد لأي فيديو صالح
    if (!r.width || !r.height) {
      await deleteAssets([{ publicId: r.publicId, type: 'video' }]);
      setErr(`Cloudinary مش قادر يقرا الفيديو ده كفيديو (${mime || nm}) — اترفع واتمسح. جرّب mp4 H.264.`);
      setVidUp(-1); setVidWho('');
      return;
    }
    if (durMs > MAX_VID_MS) {
      await deleteAssets([{ publicId: r.publicId, type: 'video' }]);
      setErr(`مدة الفيديو ${Math.round(durMs / 100) / 10} ثانية — الحد 40 ثانية. الملف اترفع واتمسح.`);
      setVidUp(-1); setVidWho('');
      return;
    }
    const pendKey = await markPending({ publicId: r.publicId, type: 'video', where: `anime:${id}` });
    if (which === 'fb') {
      const oldFb = a && a.video ? a.video.fallbackPublicId : '';
      pendRef.current.fb = pendKey;
      upIn('video', { fallbackSrc: r.url, fallbackPublicId: r.publicId });
      if (oldFb && oldFb !== r.publicId) dropAsset(oldFb, 'video');
      setMsg(`نسخة mp4 اترفعت ✓ ${Math.round(bytes / 1024)} كيلوبايت`);
    } else {
      const oldMain = a && a.video ? a.video.publicId : '';
      pendRef.current.main = pendKey;
      upIn('video', {
        src: r.url,
        publicId: r.publicId,
        bytes,
        w: r.width,
        h: r.height,
        durationMs: durMs,
        transparent: r.format === 'webm',
      });
      if (oldMain && oldMain !== r.publicId) dropAsset(oldMain, 'video');
      setMsg(`الفيديو اترفع ✓ ${Math.round(bytes / 1024)} كيلوبايت · ${Math.round(durMs / 100) / 10}ث · ${r.width}×${r.height}`);
    }
    setVidUp(-1); setVidWho('');
  };

  const save = async () => {
    setErr(''); setBusy('save');
    try {
      const { id: drop, ...value } = animeIn({ ...a, id: 'x' }).value;
      await set(ref(db, `animations/${id}`), { ...value, createdAt: (rec && rec.createdAt) || Date.now(), updatedAt: Date.now() });
      await touch();
      setDirty(false);
      // الأصل بقى جزء من السجل — نشيل السجل المؤقت
      clearPending(pendRef.current.main); clearPending(pendRef.current.fb);
      pendRef.current = { main: '', fb: '' };
      const savedVid = (rec && rec.video) || {};
      if (savedVid.publicId && savedVid.publicId !== value.video.publicId) dropAsset(savedVid.publicId, 'video');
      if (savedVid.fallbackPublicId && savedVid.fallbackPublicId !== value.video.fallbackPublicId) dropAsset(savedVid.fallbackPublicId, 'video');
      flash('اتحفظ ✓ التطبيق هياخد التحديث');
    } catch (e) { setErr(`ما اتحفظش: ${(e && e.message) || 'خطأ'}`); }
    setBusy('');
  };

  // رفع ملف Lottie: بنتأكد من الملف نفسه (JSON سليم، مفيهوش expressions، مش أكبر من 800KB)
  const readClip = async (f) => {
    if (!f) return { error: '' };
    if (f.size > MAX_BYTES) return { error: `الملف ${KB(f.size)} كيلوبايت، والحد ${KB(MAX_BYTES)}.` };
    let text = '';
    try { text = await f.text(); } catch (er) { return { error: 'ما قدرناش نقرا الملف.' }; }
    let json = null;
    try { json = JSON.parse(text); } catch (er) { return { error: 'الملف مش JSON صالح.' }; }
    let data = null;
    try { data = lottieDataIn(json, 'الملف'); } catch (er) { return { error: er.message }; }
    const meta = lottieMeta(data);
    if (!meta.w || !meta.h) return { error: 'الملف مفيهوش مقاس (w/h).' };
    if (meta.durationMs < 800 || meta.durationMs > 40000) {
      return { error: `مدة الملف ${Math.round(meta.durationMs / 100) / 10} ثانية. المسموح من 0.8 لـ40 ثانية.` };
    }
    const bytes = byteLen(data);
    if (bytes > MAX_BYTES) return { error: `حجم الملف ${KB(bytes)} كيلوبايت، والحد ${KB(MAX_BYTES)}.` };
    return { clip: { src: '', bytes, w: meta.w, h: meta.h, fps: meta.fps, durationMs: meta.durationMs, data } };
  };

  const onFile = async (e, mode = 'main') => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    const r = await readClip(f);
    if (r.error) { setErr(r.error); return; }
    const c = r.clip;
    if (mode === 'add') {
      setA((cur) => {
        if ((cur.sequence || []).length >= 7) return cur;
        return { ...cur, sequence: [...(cur.sequence || []), c] };
      });
      setDirty(true); setMsg('');
      flash(`اتضاف مشهد: ${c.w}×${c.h} · ${Math.round(c.durationMs / 100) / 10} ثانية`);
      return;
    }
    upIn('lottie', { ...c, loop: a.lottie.loop !== false, speed: a.lottie.speed || 1, transparent: true, assetsEmbedded: true });
    flash(`اتقرا الملف: ${c.w}×${c.h} · ${c.fps} إطار/ث · ${Math.round(c.durationMs / 100) / 10} ثانية`);
  };

  const removeClip = (i) => {
    setA((cur) => ({ ...cur, sequence: (cur.sequence || []).filter((_, k) => k !== i) }));
    setDirty(true);
  };
  const moveClip = (i, dir) => {
    setA((cur) => {
      const list = [...(cur.sequence || [])];
      const j = i + dir;
      if (j < 0 || j >= list.length) return cur;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...cur, sequence: list };
    });
    setDirty(true);
  };

  const clearFile = () => { setA((cur) => ({ ...cur, lottie: { ...defaultAnime().lottie, loop: cur.lottie.loop, speed: cur.lottie.speed }, sequence: [] })); setDirty(true); setNonce((n) => n + 1); };

  const preview = useMemo(() => (a ? { ...a } : null), [a, nonce]);
  const lt = (a && a.lottie) || {};
  const clips = animeClips(a);
  const totalMs = animeTotalMs(a);
  const totalBytes = clips.reduce((n, c) => n + (Number(c.bytes) || 0), 0);
  const isVideo = animeAsset(a) === 'video';
  const hasFile = isVideo ? !!(a.video && a.video.src) : clips.length > 0;

  if (loading && !a) return <div className="loading">جاري التحميل…</div>;
  if (error && !a) {
    return (
      <div className="errmsg" style={{ margin: '0 10px 8px' }}>
        <span className="grow">{error}</span>
        <button type="button" className="btn small ghost" onClick={reload}>حاول تاني</button>
      </div>
    );
  }
  if (!a) return <div className="card an-empty">الأنمي ده مش موجود.</div>;

  return (
    <div className="an-edit">
      <div className="an-top">
        <button className="btn small ghost" onClick={() => nav('/anime')}>رجوع</button>
        <input className="finput an-name" value={a.name || ''} maxLength={60} onChange={(e) => up({ name: e.target.value })} placeholder="اسم الأنمي" />
        <span className={`an-badge ${a.status === 'live' ? 'live' : a.status === 'paused' ? 'paused' : 'draft'}`}>
          {a.status === 'live' ? 'ظاهر في التطبيق' : a.status === 'paused' ? 'متوقف' : 'مسودة'}
        </span>
        {dirty && <span className="ved-dirty">مش محفوظ</span>}
        <span className="grow" />
        {a.status !== 'live' && hasFile
          ? <button className="btn small ghost" onClick={() => up({ status: 'live' })}>تحديد كظاهر</button>
          : null}
        {a.status === 'live' ? <button className="btn small ghost" onClick={() => up({ status: 'paused' })}>إيقاف</button> : null}
        <button className="btn small acc" onClick={save} disabled={busy === 'save'}>حفظ</button>
      </div>

      {msg && <div className="an-note ok">{msg}</div>}
      {err && <div className="an-note bad">{err}</div>}

      <div className="an-cols">
        <div className="an-col">
          <div className="an-coltitle">المعاينة — زي ما بتظهر في التطبيق</div>
          <div className="an-stagebox">
            <AnimeCard key={`${a.aspect}-${a.fit}-${nonce}`} anim={preview} playing={playing && hasFile} heightPx={Number(a.bannerH) || 240} />
          </div>
          <div className="ved-playbar">
            <button className="ved-play" onClick={() => setPlaying((p) => !p)} disabled={!hasFile}>{playing ? '❚❚' : '▶'}</button>
            <button className="btn small ghost" onClick={() => setNonce((n) => n + 1)} disabled={!hasFile}>من الأول</button>
            <span className="grow" />
            <span className="ved-time">{hasFile ? (isVideo ? `${Math.round((Number(a.video.durationMs) || 0) / 100) / 10}s · فيديو` : `${Math.round(totalMs / 100) / 10}s · ${clips.length} مشهد`) : 'مفيش ملف'}</span>
          </div>
          <div className="an-stagefoot">
            {isVideo ? (
              <div className="an-props">
                <div className="an-upbox">
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button className="btn ghost" onClick={() => vidRef.current && vidRef.current.click()} disabled={vidUp >= 0}>
                      {a.video.src ? 'استبدل الفيديو' : 'ارفع الفيديو'}
                    </button>
                    {a.video.src ? <button className="btn small danger" onClick={() => { const pid = a.video.publicId; upIn('video', { src: '', publicId: '', bytes: 0, w: 0, h: 0, durationMs: 0, transparent: false }); clearPending(pendRef.current.main); pendRef.current.main = ''; dropAsset(pid, 'video'); }}>شيل الفيديو</button> : null}
                    <span className="muted">
                      {a.video.src
                        ? `${KB(a.video.bytes)} كيلوبايت · ${Math.round((Number(a.video.durationMs) || 0) / 100) / 10}ث · ${a.video.w || '?'}×${a.video.h || '?'}${a.video.transparent ? ' · شفاف' : ''}`
                        : 'mp4 أو webm — حد 8 ميجا و40 ثانية'}
                    </span>
                  </div>
                  <input ref={vidRef} type="file" accept="video/mp4,video/webm,.mp4,.webm" style={{ display: 'none' }} onChange={(e) => onVideoFile(e, 'main')} />
                  {vidUp >= 0 && vidWho === 'main' ? (
                    <div className="an-upbar"><div className="an-upfill" style={{ width: `${vidUp}%` }} /><span>{vidUp}%</span></div>
                  ) : null}
                </div>

                <div className="an-upbox">
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button className="btn small ghost" onClick={() => fbRef.current && fbRef.current.click()} disabled={vidUp >= 0}>
                      {a.video.fallbackSrc ? 'استبدل نسخة mp4' : 'ارفع نسخة mp4 بديلة (اختياري)'}
                    </button>
                    {a.video.fallbackSrc ? <button className="btn small danger" onClick={() => { const pid = a.video.fallbackPublicId; upIn('video', { fallbackSrc: '', fallbackPublicId: '' }); clearPending(pendRef.current.fb); pendRef.current.fb = ''; dropAsset(pid, 'video'); }}>شيلها</button> : null}
                    <span className="muted">{a.video.fallbackSrc ? 'جاهزة ✓' : 'بتشتغل لو الجهاز مش بيدعم شفافية webm'}</span>
                  </div>
                  <input ref={fbRef} type="file" accept="video/mp4,.mp4" style={{ display: 'none' }} onChange={(e) => onVideoFile(e, 'fb')} />
                  {vidUp >= 0 && vidWho === 'fb' ? (
                    <div className="an-upbar"><div className="an-upfill" style={{ width: `${vidUp}%` }} /><span>{vidUp}%</span></div>
                  ) : null}
                </div>

                <div className="an-check">
                  <input id="vtr" type="checkbox" checked={!!a.video.transparent} onChange={(e) => upIn('video', { transparent: e.target.checked })} />
                  <label htmlFor="vtr">الفيديو بخلفية شفافة (webm) — لو الجهاز مش داعمها بيشتغل نسخة mp4</label>
                </div>
                <div className="muted">الملف بيترفع على Cloudinary ويتحفظ على جهاز العميل أول تشغيل، فيشتغل من غير نت بعد كده. المدة والحجم والأبعاد بتتملى لوحدها من الملف.</div>

                <details className="an-adv">
                  <summary>خيار متقدم (لصق رابط جاهز)</summary>
                  <div className="an-props" style={{ marginTop: 8 }}>
                    <label className="ved-f">رابط الفيديو<input className="finput" dir="ltr" value={a.video.src || ''} onChange={(e) => upIn('video', { src: e.target.value.trim() })} placeholder="https://res.cloudinary.com/.../anime.mp4" /></label>
                    <label className="ved-f">رابط نسخة mp4 البديلة<input className="finput" dir="ltr" value={a.video.fallbackSrc || ''} onChange={(e) => upIn('video', { fallbackSrc: e.target.value.trim() })} placeholder="https://…/anime-fallback.mp4" /></label>
                    <div className="an-geo">
                      <label>المدة (ثانية)<input className="finput" type="number" min={0.8} max={40} step={0.1} value={Math.round((Number(a.video.durationMs) || 0) / 100) / 10} onChange={(e) => upIn('video', { durationMs: Math.round((Number(e.target.value) || 0) * 1000) })} /></label>
                      <label>الحجم (كيلوبايت)<input className="finput" type="number" min={1} value={KB(a.video.bytes)} onChange={(e) => upIn('video', { bytes: (Number(e.target.value) || 0) * 1024 })} /></label>
                      <label>العرض<input className="finput" type="number" min={1} max={1920} value={a.video.w} onChange={(e) => upIn('video', { w: Number(e.target.value) || 0 })} /></label>
                      <label>الارتفاع<input className="finput" type="number" min={1} max={1920} value={a.video.h} onChange={(e) => upIn('video', { h: Number(e.target.value) || 0 })} /></label>
                    </div>
                  </div>
                </details>
              </div>
            ) : (
            <>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()}>ارفع الملف الأساسي</button>
              <button className="btn ghost" disabled={!hasFile || clips.length >= 8} onClick={() => seqRef.current && seqRef.current.click()}>+ أضف مشهد</button>
              {hasFile ? <button className="btn small danger" onClick={clearFile}>شيل الملف</button> : null}
            </div>
            <input ref={fileRef} type="file" accept=".json,.txt,application/json" style={{ display: 'none' }} onChange={(e) => onFile(e, 'main')} />
            <input ref={seqRef} type="file" accept=".json,.txt,application/json" style={{ display: 'none' }} onChange={(e) => onFile(e, 'add')} />
            <div className="muted" style={{ marginTop: 8 }}>
              {hasFile
                ? `${clips.length} مشهد · ${Math.round(totalMs / 100) / 10} ثانية · ${KB(totalBytes)} كيلوبايت`
                : 'لازم ملف Lottie بحجم أقصى 800 كيلوبايت، من غير expressions ومن غير صور خارجية. المدة لحد 40 ثانية.'}
            </div>
            {clips.length > 1 ? (
              <div className="an-layerlist" style={{ marginTop: 8 }}>
                {clips.map((c, i) => (
                  <div className="an-layerrow" key={`${i}-${c.bytes}-${c.durationMs}`}>
                    <span className="an-ltype">{i + 1}</span>
                    <span className="an-lname">{i === 0 ? 'الأساسي' : `مشهد ${i + 1}`} · {c.w}×{c.h} · {Math.round((Number(c.durationMs) || 0) / 100) / 10}ث · {KB(c.bytes)}KB</span>
                    <div className="an-lbtns">
                      {i > 1 ? <button onClick={() => moveClip(i - 1, -1)} title="قدّم">▲</button> : null}
                      {i > 0 && i < clips.length - 1 ? <button onClick={() => moveClip(i - 1, 1)} title="أخّر">▼</button> : null}
                      {i > 0 ? <button className="del" onClick={() => removeClip(i - 1)} title="شيل">✕</button> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            </>
            )}
          </div>
        </div>

        <div className="an-col">
          <div className="an-coltitle">دور الأنمي في البانر</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {ROLES.map(([v, l]) => <button key={v} className={`chipbtn${(a.role || 'idle') === v ? ' on' : ''}`} onClick={() => up({ role: v })}>{l}</button>)}
          </div>
          <div className="muted" style={{ marginTop: 6 }}>الترحيب بيتشغّل مرة واحدة كل فتحة تطبيق (٢-٣ ثواني)، وبعده الشخصية تكمّل على اللفة المستمرة.</div>
          <div className="an-divider" />
          <div className="an-coltitle">نوع الأصل</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className={`chipbtn${!isVideo ? ' on' : ''}`} onClick={() => up({ asset: 'lottie' })}>أنمي Lottie</button>
            <button className={`chipbtn${isVideo ? ' on' : ''}`} onClick={() => up({ asset: 'video' })}>فيديو (mp4/webm)</button>
          </div>
          <div className="an-divider" />
          <div className="an-coltitle">وقت الظهور</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {slotOptions(slots).map(([v, l]) => <button key={v} className={`chipbtn${(a.timeSlot || 'any') === v ? ' on' : ''}`} onClick={() => up({ timeSlot: v })}>{l}</button>)}
          </div>
          {(a.timeSlot || 'any') === 'custom' ? (
            <div className="an-geo" style={{ marginTop: 6 }}>
              <label>من ساعة<input className="finput" type="number" min={0} max={23} value={a.fromHour} onChange={(e) => up({ fromHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)) })} /></label>
              <label>لـ ساعة<input className="finput" type="number" min={0} max={23} value={a.toHour} onChange={(e) => up({ toHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)) })} /></label>
            </div>
          ) : null}
          <div className="an-divider" />
          <div className="an-coltitle">المقاس والشكل</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {ASPECTS.map((v) => <button key={v} className={`chipbtn${a.aspect === v ? ' on' : ''}`} onClick={() => up({ aspect: v })}>{v}</button>)}
          </div>
          <div className="an-divider" />
          <div className="an-coltitle">داخل الكارت</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {FITS.map(([v, l]) => <button key={v} className={`chipbtn${a.fit === v ? ' on' : ''}`} onClick={() => up({ fit: v })}>{l}</button>)}
          </div>
          <div className="an-divider" />
          <div className="an-coltitle">ارتفاع الكارت في التطبيق: <b>{a.bannerH}px</b></div>
          <input className="an-range" type="range" min={120} max={420} step={4} value={Number(a.bannerH) || 240} onChange={(e) => up({ bannerH: Number(e.target.value) })} />
          <div className="an-divider" />
          <div className="an-coltitle">الترتيب لو فيه أكتر من أنمي ظاهر</div>
          <input className="finput an-num" type="number" min={1} max={20} value={Number(a.placement.order) || 1} onChange={(e) => upIn('placement', { order: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} />
          <div className="an-divider" />
          <div className="an-coltitle">لون الخلفية ورا الأنمي</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className={`chipbtn${a.bg.type === 'solid' ? ' on' : ''}`} onClick={() => upIn('bg', { type: 'solid' })}>لون واحد</button>
            <button className={`chipbtn${a.bg.type === 'gradient' ? ' on' : ''}`} onClick={() => upIn('bg', { type: 'gradient' })}>تدرّج</button>
            <input className="an-color" type="color" value={a.bg.color || '#0B0F14'} onChange={(e) => upIn('bg', { color: e.target.value.toUpperCase() })} />
          </div>
        </div>

        <div className="an-col">
          <div className="an-coltitle">مكان الأنمي جوه الكارت (٪)</div>
          <div className="an-geo">
            <label>يمين x<input className="finput" type="number" min={0} max={100} value={a.lottieBox.x} onChange={(e) => upIn('lottieBox', { x: Number(e.target.value) })} /></label>
            <label>تحت y<input className="finput" type="number" min={0} max={100} value={a.lottieBox.y} onChange={(e) => upIn('lottieBox', { y: Number(e.target.value) })} /></label>
            <label>عرض w<input className="finput" type="number" min={5} max={100} value={a.lottieBox.w} onChange={(e) => upIn('lottieBox', { w: Number(e.target.value) })} /></label>
            <label>ارتفاع h<input className="finput" type="number" min={5} max={100} value={a.lottieBox.h} onChange={(e) => upIn('lottieBox', { h: Number(e.target.value) })} /></label>
          </div>
          <div className="an-divider" />
          <div className="an-coltitle">السرعة</div>
          <input className="an-range" type="range" min={0.25} max={2} step={0.05} value={Number(a.lottie.speed) || 1} onChange={(e) => upIn('lottie', { speed: Number(e.target.value) })} />
          <div className="muted">×{Number(a.lottie.speed || 1).toFixed(2)}</div>
          <div className="an-check">
            <input id="loop" type="checkbox" checked={a.lottie.loop !== false} onChange={(e) => upIn('lottie', { loop: e.target.checked })} />
            <label htmlFor="loop">يتكرر</label>
          </div>
        </div>

        <div className="an-col">
          <div className="an-coltitle">النص فوق الأنمي</div>
          <div className="an-check" style={{ marginTop: 0 }}>
            <input id="oven" type="checkbox" checked={a.overlay.enabled !== false} onChange={(e) => upIn('overlay', { enabled: e.target.checked })} />
            <label htmlFor="oven">بيظهر</label>
          </div>
          <div className="an-props" style={{ marginTop: 8 }}>
            <label className="ved-f">العنوان<input className="finput" maxLength={24} value={a.overlay.title || ''} onChange={(e) => upIn('overlay', { title: e.target.value })} /></label>
            <label className="ved-f">سطر صغير<input className="finput" maxLength={40} value={a.overlay.subtitle || ''} onChange={(e) => upIn('overlay', { subtitle: e.target.value })} /></label>
            <label className="ved-f">شارة<input className="finput" maxLength={16} value={a.overlay.badge || ''} onChange={(e) => upIn('overlay', { badge: e.target.value })} placeholder="فاضية = مفيش شارة" /></label>
            <label className="ved-f">فقاعة الترحيب<input className="finput" maxLength={40} value={a.overlay.bubble || ''} onChange={(e) => upIn('overlay', { bubble: e.target.value })} placeholder="أهلًا بيك (فاضية = مفيش فقاعة)" /></label>
            <div className="muted">نص عادي بدون إيموجي — الإيموجي مش مضمون يظهر على كل الأجهزة.</div>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {ALIGN.map(([v, l]) => <button key={v} className={`chipbtn${a.overlay.align === v ? ' on' : ''}`} onClick={() => upIn('overlay', { align: v })}>{l}</button>)}
            <input className="an-color" type="color" value={a.overlay.color || '#FFFFFF'} onChange={(e) => upIn('overlay', { color: e.target.value.toUpperCase() })} />
          </div>
          <div className="an-geo" style={{ marginTop: 8 }}>
            <label>يمين x<input className="finput" type="number" min={0} max={100} value={a.overlay.x} onChange={(e) => upIn('overlay', { x: Number(e.target.value) })} /></label>
            <label>تحت y<input className="finput" type="number" min={0} max={100} value={a.overlay.y} onChange={(e) => upIn('overlay', { y: Number(e.target.value) })} /></label>
          </div>
          <div className="an-divider" />
          <div className="an-coltitle">مصدر الملف وترخيصه</div>
          <div className="an-props">
            <input className="finput" placeholder="المصمم / المصدر" maxLength={80} value={a.source.author || ''} onChange={(e) => upIn('source', { author: e.target.value })} />
            <input className="finput" placeholder="الترخيص (مثال: LottieFiles Free License)" maxLength={80} value={a.source.license || ''} onChange={(e) => upIn('source', { license: e.target.value })} />
            <input className="finput" placeholder="رابط المصدر https://" value={a.source.url || ''} onChange={(e) => upIn('source', { url: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="an-col" style={{ marginTop: 10 }}>
        <div className="an-coltitle">معاينة كل وقت — الشكل اللي هيظهر في التطبيق في كل فترة</div>
        <div className="an-times">
          {slots.map((sl) => {
            const h = slotCenter(sl);
            const on = inSlot(a, h, slots);
            return (
              <div className={`an-time${on ? ' on' : ''}`} key={sl.id}>
                <div className="an-timelbl">{slotLabel(slots, sl.id)} {on ? '✓ بيظهر' : '— مش بيظهر'}</div>
                <div style={{ borderRadius: 12, overflow: 'hidden', opacity: on ? 1 : 0.3 }}>
                  <AnimeCard anim={{ ...preview, timeSlot: 'any' }} playing={false} heightPx={120} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
