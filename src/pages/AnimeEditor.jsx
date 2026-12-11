import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db, ref, set, get } from '../firebase';
import { useNodeState } from '../hooks';
import AnimeCard, { defaultAnime, inSlot, slotOptions, slotLabel, slotWindow, slotCenter, normalizeSlots, ASPECTS, FITS } from '../anim-renderer';
import { animeIn, KB } from '../lib/anime-portable';
import { useCloudinary } from '../lib/cloudinary';
import { uploadVideoWithProgress, playableUrl, posterUrlOf } from '../lib/upload';
import { deleteAssets, markPending, clearPending, usedIn } from '../lib/assets';
import '../anim-editor.css';
const MAX_VID_BYTES = 50 * 1024 * 1024;
const MAX_VID_MS = 120000;
const probeVideo = file => new Promise(resolve => {
  let url = '';
  let v = null;
  let done = false;
  const fin = o => {
    if (done) return;
    done = true;
    try {
      if (url) URL.revokeObjectURL(url);
    } catch (e) {}
    resolve(o || {});
  };
  try {
    url = URL.createObjectURL(file);
    v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.onloadedmetadata = () => fin({
      durationMs: Math.round((Number(v.duration) || 0) * 1000),
      w: v.videoWidth || 0,
      h: v.videoHeight || 0
    });
    v.onerror = () => fin({});
    v.src = url;
  } catch (e) {
    fin({});
  }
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
    bg: {
      ...d.bg,
      ...(r.bg || {})
    },
    video: {
      ...d.video,
      ...(r.video || {})
    },
    overlay: {
      ...d.overlay,
      ...(r.overlay || {})
    },
    placement: {
      ...d.placement,
      ...(r.placement || {})
    },
    source: {
      ...d.source,
      ...(r.source || {})
    }
  };
}
export default function AnimeEditor() {
  const {
    id
  } = useParams();
  const nav = useNavigate();
  const {
    value: rec,
    loading,
    error,
    reload
  } = useNodeState(`animations/${id}`, null);
  const [a, setA] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [playing, setPlaying] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [nonce, setNonce] = useState(0);
  const vidRef = useRef(null);
  const fbRef = useRef(null);
  const pendRef = useRef({
    main: '',
    fb: ''
  });
  const APP_CARD_W = 372;
  const stageRef = useRef(null);
  const [stageK, setStageK] = useState(1);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const read = () => setStageK(Math.min(1, Math.max(0.4, (el.clientWidth || APP_CARD_W) / APP_CARD_W)));
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [savedAt, setSavedAt] = useState(0);
  const [vidUp, setVidUp] = useState(-1);
  const [vidWho, setVidWho] = useState('');
  const {
    cloudName
  } = useCloudinary();
  const {
    value: allAnims
  } = useNodeState('animations', null);
  const othersNode = useMemo(() => {
    const o = {
      ...(allAnims || {})
    };
    if (id) delete o[id];
    return o;
  }, [allAnims, id]);
  const dropAsset = async (publicId, type) => {
    if (!publicId) return;
    if (usedIn(othersNode, publicId)) return;
    await deleteAssets([{
      publicId,
      type
    }]);
  };
  const {
    value: slotsRaw
  } = useNodeState('settings/animeSlots', null);
  const slots = useMemo(() => normalizeSlots(slotsRaw).slots, [slotsRaw]);
  useEffect(() => {
    if (rec) {
      setA(fill(rec));
      setDirty(false);
    }
  }, [rec]);
  const up = patch => {
    setA(cur => ({
      ...cur,
      ...patch
    }));
    setDirty(true);
    setMsg('');
  };
  const upIn = (key, patch) => {
    setA(cur => ({
      ...cur,
      [key]: {
        ...(cur[key] || {}),
        ...patch
      }
    }));
    setDirty(true);
    setMsg('');
  };
  const upQuiet = (key, patch) => setA(cur => ({
    ...cur,
    [key]: {
      ...(cur[key] || {}),
      ...patch
    }
  }));
  const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => {
    setTimeout(() => rej(new Error(msg)), ms);
  })]);
  const noteSave = (ok, extra) => set(ref(db, 'settings/_lastSave'), {
    ok,
    id: id || '',
    at: Date.now(),
    ...extra
  }).catch(() => {});
  const touch = () => set(ref(db, 'settings/versions/animations'), Date.now()).catch(() => {});
  const flash = t => {
    setMsg(t);
    setTimeout(() => setMsg(''), 3000);
  };
  const onVideoFile = async (e, which) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    setMsg('');
    const nm = String(f.name || '').toLowerCase();
    const mime = String(f.type || '').toLowerCase();
    const okExt = /\.(mp4|webm)$/.test(nm) || mime === 'video/mp4' || mime === 'video/webm';
    if (!okExt) {
      setErr(`نوع الملف مش مدعوم (${mime || nm || 'غير معروف'}) — لازم mp4 أو webm.`);
      return;
    }
    if (which === 'fb' && !(/\.mp4$/.test(nm) || mime === 'video/mp4')) {
      setErr('نسخة البديل لازم تكون mp4.');
      return;
    }
    if (f.size > MAX_VID_BYTES) {
      setErr(`حجم الفيديو ${Math.round(f.size / 1048576 * 10) / 10} ميجا — الحد 50 ميجا.`);
      return;
    }
    if (!cloudName) {
      setErr('إعدادات Cloudinary مش متظبطة (cloudName ناقص في الإعدادات).');
      return;
    }
    const meta = await probeVideo(f);
    setVidUp(0);
    setVidWho(which);
    let r = null;
    try {
      r = await uploadVideoWithProgress(f, p => setVidUp(p));
    } catch (er) {
      setErr(`الرفع ما تمش: ${er && er.message || 'خطأ'}${mime ? ` (نوع الملف: ${mime})` : ''}`);
      setVidUp(-1);
      setVidWho('');
      return;
    }
    const durMs = Number(r.durationMs) || Number(meta.durationMs) || 0;
    const bytes = Number(r.bytes) || f.size;
    if (!r.width || !r.height) {
      await deleteAssets([{
        publicId: r.publicId,
        type: 'video'
      }]);
      setErr(`Cloudinary مش قادر يقرا الفيديو ده كفيديو (${mime || nm}) — اترفع واتمسح. جرّب mp4 H.264.`);
      setVidUp(-1);
      setVidWho('');
      return;
    }
    if (durMs > MAX_VID_MS) {
      await deleteAssets([{
        publicId: r.publicId,
        type: 'video'
      }]);
      setErr(`مدة الفيديو ${Math.round(durMs / 100) / 10} ثانية — الحد 120 ثانية. الملف اترفع واتمسح.`);
      setVidUp(-1);
      setVidWho('');
      return;
    }
    const pendKey = await markPending({
      publicId: r.publicId,
      type: 'video',
      where: `anime:${id}`
    });
    if (which === 'fb') {
      const oldFb = a && a.video ? a.video.fallbackPublicId : '';
      pendRef.current.fb = pendKey;
      upIn('video', {
        fallbackSrc: r.url,
        fallbackPublicId: r.publicId
      });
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
        transparent: r.format === 'webm'
      });
      if (oldMain && oldMain !== r.publicId) dropAsset(oldMain, 'video');
      setMsg(`الفيديو اترفع ✓ ${Math.round(bytes / 1024)} كيلوبايت · ${Math.round(durMs / 100) / 10}ث · ${r.width}×${r.height}`);
    }
    setVidUp(-1);
    setVidWho('');
  };
  const save = async () => {
    setErr('');
    setBusy('save');
    try {
      if (!(a.video && a.video.src)) throw new Error('video.src مطلوب');
      const fixed = {
        ...a,
        asset: 'video',
        role: 'idle',
        timeSlot: 'any',
        aspect: '16:9',
        fit: 'cover'
      };
      const posterGuess = a.video && a.video.poster || posterUrlOf(a.video && a.video.src, a.video && a.video.publicId);
      fixed.video = {
        ...(a.video || {}),
        playSrc: playableUrl(a.video && a.video.src, a.video && a.video.w, a.video && a.video.h),
        poster: /\.(jpe?g|png|webp|avif|gif)(\?.*)?$/i.test(posterGuess || '') ? posterGuess : ''
      };
      const {
        id: drop,
        ...value
      } = animeIn({
        ...fixed,
        id: 'x'
      }).value;
      const t0 = Date.now();
      await withTimeout(set(ref(db, `animations/${id}`), {
        ...value,
        createdAt: rec && rec.createdAt || Date.now(),
        updatedAt: Date.now()
      }), 25000, 'الكتابة على السيرفر واخدة وقت أطول من ٢٥ ثانية — النت واقف؟ اتأكد من الاتصال وجرّب تاني');
      await touch();
      const snap = await withTimeout(get(ref(db, `animations/${id}`)), 25000, 'القراءة بعد الحفظ واخدة وقت — مش عارفين نتأكد إن القيم وصلت');
      const back = snap.exists() ? snap.val() : null;
      if (!back) throw new Error('المستند مش موجود على السيرفر بعد الحفظ');
      const same = (x, y) => String(x == null ? '' : x) === String(y == null ? '' : y);
      const diffs = [];
      if (!same(back.name, value.name)) diffs.push('الاسم');
      if (!same(back.status, value.status)) diffs.push('الحالة');
      if (!same(back.asset, value.asset)) diffs.push('النوع');
      if (!same(back.video && back.video.src, value.video && value.video.src)) diffs.push('رابط الفيديو');
      if (!same(back.video && back.video.playSrc, value.video && value.video.playSrc)) diffs.push('رابط التشغيل');
      if (!same(back.video && back.video.publicId, value.video && value.video.publicId)) diffs.push('ملف الفيديو');
      if (!same(back.bannerH, value.bannerH)) diffs.push('ارتفاع الكارت');
      if (!same(back.cropX, value.cropX) || !same(back.cropY, value.cropY)) diffs.push('القص');
      if (!same(back.cropScale, value.cropScale)) diffs.push('التكبير');
      if (!same(back.cropRotate, value.cropRotate)) diffs.push('التدوير');
      const bo = back.overlay || {};
      const vo = value.overlay || {};
      if (!same(bo.enabled, vo.enabled) || !same(bo.title, vo.title) || !same(bo.subtitle, vo.subtitle)) diffs.push('النص');
      if (!same(bo.font, vo.font)) diffs.push('خط النص');
      if (!same(bo.size, vo.size)) diffs.push('حجم النص');
      if (!same(bo.bg, vo.bg)) diffs.push('خلفية النص');
      if (!same(bo.shadow, vo.shadow)) diffs.push('ظل النص');
      if (!same(bo.align, vo.align) || !same(bo.x, vo.x) || !same(bo.y, vo.y)) diffs.push('مكان النص');
      if (diffs.length) throw new Error(`السيرفر رجّع قيم مختلفة في: ${diffs.join('، ')}`);
      reload();
      setDirty(false);
      clearPending(pendRef.current.main);
      clearPending(pendRef.current.fb);
      pendRef.current = {
        main: '',
        fb: ''
      };
      const savedVid = rec && rec.video || {};
      if (savedVid.publicId && savedVid.publicId !== value.video.publicId) dropAsset(savedVid.publicId, 'video');
      if (savedVid.fallbackPublicId && savedVid.fallbackPublicId !== value.video.fallbackPublicId) dropAsset(savedVid.fallbackPublicId, 'video');
      setSavedAt(Date.now());
      noteSave(true, {
        ms: Date.now() - t0,
        name: value.name
      });
      flash('اتحفظ ✓ التطبيق هياخد التحديث');
    } catch (e) {
      const m = e && e.message || 'خطأ';
      setErr(`ما اتحفظش: ${m}`);
      noteSave(false, {
        msg: m
      });
    }
    setBusy('');
  };
  const preview = useMemo(() => a ? {
    ...a,
    aspect: 'auto'
  } : null, [a, nonce]);
  const hasFile = !!(a && a.video && a.video.src);
  const onVidState = st => {
    if (!st) return;
    if (st.error) {
      setErr(`الفيديو مش بيتحمّل من الرابط المحفوظ (كود ${st.error}). الرابط اللي في الإعلان مش شغال — ارفع الفيديو تاني أو اتأكد من الـ public_id.`);
      setBlocked(false);
      setPlaying(false);
      return;
    }
    if (st.blocked) {
      setBlocked(true);
      setPlaying(false);
    }
    if (typeof st.playing === 'boolean' && !st.blocked) {
      setPlaying(st.playing);
      if (st.playing) setBlocked(false);
    }
    if (st.w && st.h && a && a.video && (a.video.w !== st.w || a.video.h !== st.h)) upQuiet('video', {
      w: st.w,
      h: st.h
    });
    if (st.durationMs && a && a.video && Math.abs((Number(a.video.durationMs) || 0) - st.durationMs) > 250) upQuiet('video', {
      durationMs: st.durationMs
    });
  };
  if (loading && !a) return <div className="loading">جاري التحميل…</div>;
  if (error && !a) {
    return <div className="errmsg" style={{
      margin: '0 10px 8px'
    }}>
        <span className="grow">{error}</span>
        <button type="button" className="btn small ghost" onClick={reload}>حاول تاني</button>
      </div>;
  }
  if (!a) return <div className="card an-empty">الإعلان ده مش موجود.</div>;
  return <div className="an-edit">
      <div className="an-top">
        <button className="btn small ghost" onClick={() => nav('/anime')}>رجوع</button>
        <input className="finput an-name" value={a.name || ''} maxLength={60} onChange={e => up({
        name: e.target.value
      })} placeholder="اسم الإعلان" />
        <span className={`an-badge ${a.status === 'live' ? 'live' : a.status === 'paused' ? 'paused' : 'draft'}`}>
          {a.status === 'live' ? 'ظاهر في التطبيق' : a.status === 'paused' ? 'متوقف' : 'مسودة'}
        </span>
        {dirty ? <span className="ved-dirty">مش محفوظ</span> : savedAt ? <span className="an-badge live">اتحفظ {new Date(savedAt).toLocaleTimeString('ar-EG', {
          hour: '2-digit',
          minute: '2-digit'
        })}</span> : null}
        <span className="grow" />
        {a.status !== 'live' && hasFile ? <button className="btn small ghost" onClick={() => up({
        status: 'live'
      })}>تحديد كظاهر</button> : null}
        {a.status === 'live' ? <button className="btn small ghost" onClick={() => up({
        status: 'paused'
      })}>إيقاف</button> : null}
        <button className="btn small acc" onClick={save} disabled={busy === 'save'}>حفظ</button>
      </div>

      {msg && <div className="an-note ok">{msg}</div>}
      {err && <div className="an-note bad">{err}</div>}

      <div className="an-cols">
        <div className="an-col">
          <div className="an-coltitle">المعاينة — زي ما بتظهر في التطبيق</div>
          <div className="an-stagebox" ref={stageRef} style={{
          height: Math.round((Number(a.bannerH) || 240) * stageK)
        }}>
            <div className="an-stageinner" style={{
            width: APP_CARD_W,
            transform: `scale(${stageK})`,
            transformOrigin: 'top right'
          }}>
            <AnimeCard key={`${a.aspect}-${nonce}`} anim={preview} playing={playing && hasFile} heightPx={Number(a.bannerH) || 240} videoControls onVideoState={onVidState} onCropChange={p => up({
              cropX: Math.round(p.x * 1000) / 1000,
              cropY: Math.round(p.y * 1000) / 1000
            })} />
            </div>
            {blocked ? <button className="an-bigplay" onClick={() => {
            setBlocked(false);
            setPlaying(true);
            setNonce(n => n + 1);
          }}>▶ شغّل الفيديو</button> : null}
          </div>
          <div className="ved-playbar">
            <button className="ved-play" onClick={() => setPlaying(p => !p)} disabled={!hasFile}>{playing ? '❚❚' : '▶'}</button>
            <button className="btn small ghost" onClick={() => setNonce(n => n + 1)} disabled={!hasFile}>من الأول</button>
            <span className="grow" />
            <span className="ved-time">{hasFile ? `${Math.round((Number(a.video.durationMs) || 0) / 100) / 10}s · فيديو` : 'مفيش ملف'}</span>
          </div>
          <div className="an-stagefoot">
            {<div className="an-props">
                <div className="an-upbox">
                  <div className="row" style={{
                gap: 6,
                flexWrap: 'wrap',
                alignItems: 'center'
              }}>
                    <button className="btn ghost" onClick={() => vidRef.current && vidRef.current.click()} disabled={vidUp >= 0}>
                      {a.video.src ? 'استبدل الفيديو' : 'ارفع الفيديو'}
                    </button>
                    {a.video.src ? <button className="btn small danger" onClick={() => {
                  const pid = a.video.publicId;
                  upIn('video', {
                    src: '',
                    publicId: '',
                    bytes: 0,
                    w: 0,
                    h: 0,
                    durationMs: 0,
                    transparent: false
                  });
                  clearPending(pendRef.current.main);
                  pendRef.current.main = '';
                  dropAsset(pid, 'video');
                }}>شيل الفيديو</button> : null}
                    <span className="muted">
                      {a.video.src ? `${KB(a.video.bytes)} كيلوبايت · ${Math.round((Number(a.video.durationMs) || 0) / 100) / 10}ث · ${a.video.w || '?'}×${a.video.h || '?'}${a.video.transparent ? ' · شفاف' : ''}${Number(a.video.w) > 1920 || Number(a.video.h) > 1080 ? ' · بيتشغّل بنسخة 1080p' : ' · بيتشغّل بجودته الكاملة'}` : 'mp4 أو webm — حد 50 ميجا و120 ثانية'}
                    </span>
                  </div>
                  <input ref={vidRef} type="file" accept="video/mp4,video/webm,.mp4,.webm" style={{
                display: 'none'
              }} onChange={e => onVideoFile(e, 'main')} />
                  {vidUp >= 0 && vidWho === 'main' ? <div className="an-upbar"><div className="an-upfill" style={{
                  width: `${vidUp}%`
                }} /><span>{vidUp}%</span></div> : null}
                </div>

                <div className="an-upbox">
                  <div className="row" style={{
                gap: 6,
                flexWrap: 'wrap',
                alignItems: 'center'
              }}>
                    <button className="btn small ghost" onClick={() => fbRef.current && fbRef.current.click()} disabled={vidUp >= 0}>
                      {a.video.fallbackSrc ? 'استبدل نسخة mp4' : 'ارفع نسخة mp4 بديلة (اختياري)'}
                    </button>
                    {a.video.fallbackSrc ? <button className="btn small danger" onClick={() => {
                  const pid = a.video.fallbackPublicId;
                  upIn('video', {
                    fallbackSrc: '',
                    fallbackPublicId: ''
                  });
                  clearPending(pendRef.current.fb);
                  pendRef.current.fb = '';
                  dropAsset(pid, 'video');
                }}>شيلها</button> : null}
                    <span className="muted">{a.video.fallbackSrc ? 'جاهزة ✓' : 'بتشتغل لو الجهاز مش بيدعم شفافية webm'}</span>
                  </div>
                  <input ref={fbRef} type="file" accept="video/mp4,.mp4" style={{
                display: 'none'
              }} onChange={e => onVideoFile(e, 'fb')} />
                  {vidUp >= 0 && vidWho === 'fb' ? <div className="an-upbar"><div className="an-upfill" style={{
                  width: `${vidUp}%`
                }} /><span>{vidUp}%</span></div> : null}
                </div>

                <div className="an-check">
                  <input id="vtr" type="checkbox" checked={!!a.video.transparent} onChange={e => upIn('video', {
                transparent: e.target.checked
              })} />
                  <label htmlFor="vtr">الفيديو بخلفية شفافة (webm) — لو الجهاز مش داعمها بيشتغل نسخة mp4</label>
                </div>
                <div className="muted">الملف بيترفع على Cloudinary ويتحفظ على جهاز العميل أول تشغيل، فيشتغل من غير نت بعد كده. المدة والحجم والأبعاد بتتملى لوحدها من الملف.</div>

                <details className="an-adv">
                  <summary>خيار متقدم (لصق رابط جاهز)</summary>
                  <div className="an-props" style={{
                marginTop: 8
              }}>
                    <label className="ved-f">رابط الفيديو<input className="finput" dir="ltr" value={a.video.src || ''} onChange={e => upIn('video', {
                    src: e.target.value.trim()
                  })} placeholder="https://res.cloudinary.com/.../anime.mp4" /></label>
                    <label className="ved-f">رابط نسخة mp4 البديلة<input className="finput" dir="ltr" value={a.video.fallbackSrc || ''} onChange={e => upIn('video', {
                    fallbackSrc: e.target.value.trim()
                  })} placeholder="https://…/anime-fallback.mp4" /></label>
                    <div className="an-geo">
                      <label>المدة (ثانية)<input className="finput" type="number" min={0.8} max={120} step={0.1} value={Math.round((Number(a.video.durationMs) || 0) / 100) / 10} onChange={e => upIn('video', {
                      durationMs: Math.round((Number(e.target.value) || 0) * 1000)
                    })} /></label>
                      <label>الحجم (كيلوبايت)<input className="finput" type="number" min={1} value={KB(a.video.bytes)} onChange={e => upIn('video', {
                      bytes: (Number(e.target.value) || 0) * 1024
                    })} /></label>
                      <label>العرض<input className="finput" type="number" min={1} max={1920} value={a.video.w} onChange={e => upIn('video', {
                      w: Number(e.target.value) || 0
                    })} /></label>
                      <label>الارتفاع<input className="finput" type="number" min={1} max={1920} value={a.video.h} onChange={e => upIn('video', {
                      h: Number(e.target.value) || 0
                    })} /></label>
                    </div>
                  </div>
                </details>
              </div>}
          </div>
        </div>

        <div className="an-col">
          <div className="an-coltitle">ارتفاع الكارت في التطبيق: <b>{a.bannerH}px</b></div>
          <input className="an-range" type="range" min={120} max={420} step={4} value={Number(a.bannerH) || 240} onChange={e => up({
          bannerH: Number(e.target.value)
        })} />
          <div className="an-divider" />
          <div className="an-coltitle">القص والتكبير جوه الكارت</div>
          <div className="muted">اسحب الفيديو في المعاينة عشان تختار الجزء اللي يبان — الفيديو دايمًا مالي الكارت، مفيش فراغ. لو الفيديو عرضي والكارت طويل، زوّد التكبير الأول عشان تقدر تحركه لفوق وتحت.</div>
          <div className="an-geo" style={{
          marginTop: 8
        }}>
            <label>تكبير <b>{Math.round((Number(a.cropScale) || 1) * 100) / 100}×</b>
              <input className="an-range" type="range" min={1} max={3} step={0.05} value={Number(a.cropScale) || 1} onChange={e => up({
              cropScale: Math.round((Number(e.target.value) || 1) * 100) / 100
            })} />
            </label>
            <label>الموضع أفقي <b>{Math.round((Number(a.cropX) || 0.5) * 100)}٪</b>
              <input className="an-range" type="range" min={0} max={1} step={0.01} value={Number(a.cropX) || 0.5} onChange={e => up({
              cropX: Math.round((Number(e.target.value) || 0) * 100) / 100
            })} />
            </label>
            <label>الموضع رأسي <b>{Math.round((Number(a.cropY) || 0.5) * 100)}٪</b>
              <input className="an-range" type="range" min={0} max={1} step={0.01} value={Number(a.cropY) || 0.5} onChange={e => up({
              cropY: Math.round((Number(e.target.value) || 0) * 100) / 100
            })} />
            </label>
          </div>
          <div className="row" style={{
          gap: 6,
          flexWrap: 'wrap',
          marginTop: 6
        }}>
            <button className="btn small ghost" onClick={() => up({
            cropX: 0.5,
            cropY: 0.5,
            cropScale: 1
          })}>رجّع للمنتصف</button>
            <button className="btn small ghost" onClick={() => up({
            cropScale: Math.min(3, Math.round(((Number(a.cropScale) || 1) + 0.25) * 100) / 100)
          })}>+ تكبير</button>
            <button className="btn small ghost" onClick={() => up({
            cropScale: Math.max(1, Math.round(((Number(a.cropScale) || 1) - 0.25) * 100) / 100)
          })}>− تصغير</button>
            <button className="btn small ghost rotbtn" onClick={() => up({
            cropRotate: ((Number(a.cropRotate) || 0) + 90) % 360
          })}>لف 90° <b>{Number(a.cropRotate) || 0}°</b></button>
          </div>
          <div className="an-divider" />
          <div className="an-coltitle">الترتيب لو فيه أكتر من إعلان ظاهر</div>
          <input className="finput an-num" type="number" min={1} max={20} value={Number(a.placement.order) || 1} onChange={e => upIn('placement', {
          order: Math.min(20, Math.max(1, Number(e.target.value) || 1))
        })} />
          <div className="an-divider" />
          <div className="an-coltitle">لون الخلفية ورا الإعلان</div>
          <div className="row" style={{
          gap: 6,
          flexWrap: 'wrap'
        }}>
            <button className={`chipbtn${a.bg.type === 'solid' ? ' on' : ''}`} onClick={() => upIn('bg', {
            type: 'solid'
          })}>لون واحد</button>
            <button className={`chipbtn${a.bg.type === 'gradient' ? ' on' : ''}`} onClick={() => upIn('bg', {
            type: 'gradient'
          })}>تدرّج</button>
            <input className="an-color" type="color" value={a.bg.color || '#0B0F14'} onChange={e => upIn('bg', {
            color: e.target.value.toUpperCase()
          })} />
          </div>
        </div>

        <div className="an-col">
          <div className="an-coltitle">النص فوق الإعلان</div>
          <div className="an-check" style={{
          marginTop: 0
        }}>
            <input id="oven" type="checkbox" checked={!!a.overlay.enabled} onChange={e => upIn('overlay', {
            enabled: e.target.checked
          })} />
            <label htmlFor="oven">بيظهر النص على الإعلان</label>
          </div>
          <div className="an-props" style={{
          marginTop: 8
        }}>
            <label className="ved-f">السطر الأول<input className="finput" maxLength={24} value={a.overlay.title || ''} onChange={e => upIn('overlay', {
              title: e.target.value
            })} placeholder="فاضي = مفيش سطر" /></label>
            <label className="ved-f">السطر التاني<input className="finput" maxLength={40} value={a.overlay.subtitle || ''} onChange={e => upIn('overlay', {
              subtitle: e.target.value
            })} placeholder="اختياري" /></label>
          </div>
          <div className="an-coltitle" style={{
          marginTop: 8
        }}>مكانه</div>
          <div className="row" style={{
          gap: 5,
          flexWrap: 'wrap'
        }}>
            {[['right', 'فوق يمين', 94, 26], ['center', 'فوق وسط', 50, 26], ['left', 'فوق شمال', 6, 26], ['right', 'تحت يمين', 94, 74], ['center', 'تحت وسط', 50, 74], ['left', 'تحت شمال', 6, 74]].map(([al, lb, px, py], i) => <button key={lb} className={`chipbtn${a.overlay.align === al && Math.abs(Number(a.overlay.x) - px) < 2 && Math.abs(Number(a.overlay.y) - py) < 2 ? ' on' : ''}`} onClick={() => upIn('overlay', {
            align: al,
            x: px,
            y: py
          })}>{lb}</button>)}
          </div>
          <div className="an-geo" style={{
          marginTop: 6
        }}>
            <label>يمين x<input className="finput" type="number" min={0} max={100} value={a.overlay.x} onChange={e => upIn('overlay', {
              x: Number(e.target.value)
            })} /></label>
            <label>رأسي y<input className="finput" type="number" min={0} max={100} value={a.overlay.y} onChange={e => upIn('overlay', {
              y: Number(e.target.value)
            })} /></label>
          </div>
          <div className="an-coltitle" style={{
          marginTop: 8
        }}>شكل الخط</div>
          <div className="row" style={{
          gap: 5,
          flexWrap: 'wrap'
        }}>
            {[['plex', 'IBM Plex'], ['cairo', 'Cairo'], ['tajawal', 'Tajawal']].map(([v, l]) => <button key={v} className={`chipbtn${(a.overlay.font || 'plex') === v ? ' on' : ''}`} onClick={() => upIn('overlay', {
            font: v
          })}>{l}</button>)}
          </div>
          <div className="an-geo" style={{
          marginTop: 6
        }}>
            <label>حجم الخط <b>{Math.round(Number(a.overlay.size) || 7)}٪</b>
              <input className="an-range" type="range" min={3} max={14} step={1} value={Number(a.overlay.size) || 7} onChange={e => upIn('overlay', {
              size: Number(e.target.value)
            })} />
            </label>
          </div>
          <div className="an-coltitle" style={{
          marginTop: 8
        }}>اللون</div>
          <div className="row" style={{
          gap: 6,
          flexWrap: 'wrap',
          alignItems: 'center'
        }}>
            <label className="muted">النص</label>
            <input className="an-color" type="color" value={a.overlay.color || '#FFFFFF'} onChange={e => upIn('overlay', {
            color: e.target.value.toUpperCase()
          })} />
            <label className="muted">خلفية</label>
            <input className="an-color" type="color" value={a.overlay.bg || '#0B0F14'} onChange={e => upIn('overlay', {
            bg: e.target.value.toUpperCase()
          })} />
            <button className={`chipbtn${!a.overlay.bg ? ' on' : ''}`} onClick={() => upIn('overlay', {
            bg: ''
          })}>بدون خلفية</button>
          </div>
          <div className="an-check" style={{
          marginTop: 6
        }}>
            <input id="ovsh" type="checkbox" checked={a.overlay.shadow !== false} onChange={e => upIn('overlay', {
            shadow: e.target.checked
          })} />
            <label htmlFor="ovsh">ظل خفيف يخلي النص يبان على الفيديو</label>
          </div>
          <div className="muted" style={{
          marginTop: 6
        }}>النص بيتحط جوّه الكارت فوق الفيديو مباشرة. لو مقفول أو السطور فاضية، مفيش أي نص بيظهر.</div>
          <div className="an-divider" />
          <div className="an-coltitle">مصدر الملف وترخيصه</div>
          <div className="an-props">
            <input className="finput" placeholder="المصمم / المصدر" maxLength={80} value={a.source.author || ''} onChange={e => upIn('source', {
            author: e.target.value
          })} />
            <input className="finput" placeholder="الترخيص (مثال: LottieFiles Free License)" maxLength={80} value={a.source.license || ''} onChange={e => upIn('source', {
            license: e.target.value
          })} />
            <input className="finput" placeholder="رابط المصدر https://" value={a.source.url || ''} onChange={e => upIn('source', {
            url: e.target.value
          })} />
          </div>
        </div>
      </div>

    </div>;
}
