import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db, ref, set } from '../firebase';
import { useNode } from '../hooks';
import { animToMarkdown, importAnimation, downloadText, safeFileName } from '../lib/portable';
import AnimScene, {
  defaultAnim, newLayer, ASPECTS, SHAPES, FONTS, EASINGS, ANIM_TYPES, normText,
} from '../anim-renderer';
import '../anim-editor.css';

/* محرر الحركة — زي محرر فيديو بسيط:
   يمين: العناصر | النص: الشاشة + شريط التشغيل | شمال: خصائص العنصر المختار | تحت: التايم لاين */

const TYPE_ICON = { text: 'ن', image: 'ص', shape: 'ش' };
const TYPE_NAME = { text: 'نص', image: 'صورة', shape: 'شكل' };

// الحركات اللي بتظهر في الشريط السريع — الباقي في الخيارات المتقدمة
const QUICK_ANIMS = [
  ['none', 'بدون'],
  ['write', 'يكتب'],
  ['fadeIn', 'تلاشي'],
  ['slideUp', 'من تحت'],
  ['scaleIn', 'تكبير'],
  ['pulse', 'نبضة'],
];

const SWATCHES = ['#ffffff', '#0F1419', '#FF7A28', '#16A34A', '#2563EB'];

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const layerName = (l) => (l.type === 'text' ? (l.text || 'نص').slice(0, 22) : l.type === 'image' ? 'صورة' : `شكل ${l.shape === 'circle' ? 'دايرة' : l.shape === 'line' ? 'خط' : 'مستطيل'}`);
const animLabel = (t) => (QUICK_ANIMS.find((x) => x[0] === t) || [t, t])[1];
const fmtMs = (ms) => `${(Math.max(0, ms) / 1000).toFixed(1)}ث`;

export default function AnimationEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const node = useNode('animations', null);
  const saved = node && node[id] ? { id, ...node[id] } : null;

  const [anim, setAnim] = useState(null);
  const [sel, setSel] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [scrub, setScrub] = useState(null);   // وقت ثابت بيتفرج عليه (مش معاينة)
  const [playhead, setPlayhead] = useState(0);
  const [advanced, setAdvanced] = useState(false);
  const [device, setDevice] = useState(0);     // 0 = مقفول
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [dirty, setDirty] = useState(false);
  const [isNew, setIsNew] = useState(false);   // مسودة مستوردة: الحفظ بيعمل حركة جديدة
  const [stageW, setStageW] = useState(430);    // عرض المسرح بالبكسل (مقاس صناديق التحديد)

  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const tlRef = useRef(null);
  const barRef = useRef(null);
  const rafRef = useRef(0);
  const startRef = useRef(0);

  useEffect(() => {
    if (saved && !anim) {
      const a = { ...defaultAnim(saved.name), ...saved, layers: Array.isArray(saved.layers) ? saved.layers : [] };
      setAnim(a);
      if (a.layers[0]) setSel(a.layers[0].id);
    }
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = Math.max(1000, num(anim && anim.durationMs, 4000));
  const layers = (anim && anim.layers) || [];
  const layer = layers.find((l) => l.id === sel) || null;

  const patch = (p) => { setAnim((a) => ({ ...a, ...p })); setDirty(true); };
  const patchLayer = (lid, p) => {
    setAnim((a) => ({ ...a, layers: a.layers.map((l) => (l.id === lid ? { ...l, ...p } : l)) }));
    setDirty(true);
  };
  const patchLayerAnim = (lid, p) => {
    setAnim((a) => ({ ...a, layers: a.layers.map((l) => (l.id === lid ? { ...l, anim: { ...(l.anim || {}), ...p } } : l)) }));
    setDirty(true);
  };

  // ── المعاينة: الحركة الحقيقية + بلاي هيد بيتحرك ──
  const stopPreview = () => {
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
    setPlayhead(0);
    setScrub(null);
  };
  const playPreview = () => {
    cancelAnimationFrame(rafRef.current);
    setScrub(null);
    setPlaying(true);
    setPlayhead(0);
    startRef.current = performance.now();
    const tick = () => {
      const t = performance.now() - startRef.current;
      const p = t % total;
      setPlayhead(p);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };
  // عرض المسرح: صناديق تحديد النص بتطلع بنفس مقاس النص المرسوم بالظبط
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setStageW(el.clientWidth || 430);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [anim]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const scrubTo = (ms) => {
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
    const v = clamp(Math.round(ms), 0, total);
    setScrub(v);
    setPlayhead(v);
  };

  // ── إضافة/ترتيب العناصر ──
  const add = (type) => {
    const l = newLayer(type);
    if (type === 'text') { l.text = 'نص جديد'; l.fontSize = 8; l.y = 20; }
    if (type === 'image') { l.y = 18; l.h = 44; }
    patch({ layers: [...layers, l] });
    setSel(l.id);
  };
  const del = (lid) => {
    patch({ layers: layers.filter((l) => l.id !== lid) });
    if (sel === lid) setSel(null);
  };
  const move = (lid, dir) => {
    const i = layers.findIndex((l) => l.id === lid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= layers.length) return;
    const next = layers.slice();
    const [x] = next.splice(i, 1);
    next.splice(j, 0, x);
    patch({ layers: next });
  };

  // ── سحب العنصر على الشاشة ──
  const startDrag = (e, l) => {
    e.preventDefault();
    e.stopPropagation();
    setSel(l.id);
    const box = stageRef.current && stageRef.current.getBoundingClientRect();
    if (!box) return;
    dragRef.current = { id: l.id, sx: e.clientX, sy: e.clientY, x0: num(l.x), y0: num(l.y), w: box.width, h: box.height };
  };
  const onDrag = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = ((e.clientX - d.sx) / d.w) * 100;
    const dy = ((e.clientY - d.sy) / d.h) * 100;
    patchLayer(d.id, { x: clamp(Math.round(d.x0 + dx), 0, 100), y: clamp(Math.round(d.y0 + dy), 0, 100) });
  };
  const endDrag = () => { dragRef.current = null; };

  // ── سحب أشرطة التايم لاين ──
  const startBarDrag = (e, l, mode) => {
    e.preventDefault();
    e.stopPropagation();
    setSel(l.id);
    const box = tlRef.current && tlRef.current.getBoundingClientRect();
    if (!box) return;
    barRef.current = {
      id: l.id, mode, sx: e.clientX, w: box.width,
      delay0: num(l.anim && l.anim.delayMs), dur0: num(l.anim && l.anim.durationMs, 800),
    };
  };
  const onBarDrag = (e) => {
    const b = barRef.current;
    if (!b) return;
    const dms = ((e.clientX - b.sx) / b.w) * total;
    if (b.mode === 'move') {
      patchLayerAnim(b.id, { delayMs: clamp(Math.round(b.delay0 + dms), 0, Math.max(0, total - b.dur0)) });
    } else {
      patchLayerAnim(b.id, { durationMs: clamp(Math.round(b.dur0 + dms), 100, Math.max(100, total - b.delay0)) });
    }
  };
  const endBarDrag = () => { barRef.current = null; };

  const onRuler = (e) => {
    const box = tlRef.current && tlRef.current.getBoundingClientRect();
    if (!box) return;
    scrubTo(((e.clientX - box.left) / box.width) * total);
  };

  // ── الحفظ والنشر ──
  // تصدير/استيراد: الملف JSON صغير مستقل، والاستيراد بيفتحه كمسودة مش منشورة
  const fileRef = useRef(null);

  const doExport = () => {
    try {
      const md = animToMarkdown(anim || {});
      if (!downloadText(`animation-${safeFileName(anim && anim.name)}.md`, md)) throw new Error('download');
      setMsg('الملف اتنزّل ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setErr(`التصدير ما تمش: ${e && e.message ? e.message : 'خطأ'}`);
    }
  };

  const onImportFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    if (f.size > 300 * 1024) { setErr('الملف كبير أوي (أقصى 300 كيلوبايت).'); return; }
    let text = '';
    try { text = await f.text(); } catch (err) { setErr('ما قدرناش نقرا الملف.'); return; }
    const r = importAnimation(text);
    if (!r.ok) { setErr(`الملف مرفوض: ${r.error}`); return; }
    setAnim({ ...r.value });
    setSel(null); setPlayhead(0); setScrub(null);
    setIsNew(true); setDirty(true);
    setMsg('الملف اتقرأ ✓ — دي مسودة مش محفوظة، راجع المعاينة وبعدين احفظ.');
    setTimeout(() => setMsg(''), 5000);
  };

  const save = async (status) => {
    if (!anim) return;
    if (!String(anim.name || '').trim()) { setErr('اكتب اسم للحركة.'); return; }
    setBusy(true); setErr('');
    try {
      const data = {
        ...anim,
        name: String(anim.name).trim().slice(0, 60),
        status: status || anim.status || 'draft',
        bannerH: clamp(num(anim.bannerH, 220), 120, 420),
        layers: layers.map((l) => ({ ...l, anim: { ...(l.anim || {}) } })),
        updatedAt: Date.now(),
        createdAt: (saved && saved.createdAt) || Date.now(),
      };
      delete data.id;
      const targetId = isNew ? push(ref(db, 'animations')).key : id;
      await set(ref(db, `animations/${targetId}`), data);
      await set(ref(db, 'settings/versions/animations'), Date.now()).catch(() => {});
      setDirty(false);
      if (isNew) { setIsNew(false); nav(`/animations/${targetId}`, { replace: true }); }
      setMsg(status === 'live' ? 'اتحفظت وظهرت في التطبيق ✓' : 'اتحفظت ✓');
      setTimeout(() => setMsg(''), 3500);
    } catch (e) { setErr('الحفظ ما تمش. جرّب تاني.'); }
    setBusy(false);
  };

  // المحرر بياخد الشاشة كلها: نقفل سكرول الصفحة وهو مفتوح
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  if (!anim) return <div className="ved ved-loading">بيحمل الحركة…</div>;

  const scrubAt = scrub == null ? null : scrub;
  const aspect = ASPECTS.includes(anim.aspect) ? anim.aspect : '4:5';
  const ratio = aspect === '1:1' ? 1 : aspect === '9:16' ? 16 / 9 : 1.25;
  const stageBoxW = Math.max(170, Math.min(286, Math.round(336 / ratio)));
  const curAnim = (layer && layer.anim) || {};

  return (
    <div className="ved">
      {/* ── الشريط العلوي: سطر واحد ── */}
      <div className="ved-top">
        <button className="btn small ghost" onClick={() => nav('/animations')}>→ الحركات</button>
        <span className="ved-sep" />
        <input
          className="finput ved-name"
          value={anim.name || ''}
          maxLength={60}
          onChange={(e) => patch({ name: e.target.value.slice(0, 60) })}
          placeholder="اسم الحركة"
        />
        <span className={`ved-state ${anim.status === 'live' ? 'on' : ''}`}>
          {anim.status === 'live' ? 'ظاهرة في التطبيق' : anim.status === 'paused' ? 'موقوفة' : 'مسودة'}
        </span>
        {dirty && <span className="ved-dirty">تغييرات مش محفوظة</span>}
        <span className="grow" />
        <button className="btn small ghost" onClick={() => fileRef.current && fileRef.current.click()} title="استورد حركة من ملف">استيراد</button>
        <button className="btn small ghost" onClick={doExport} title="نزّل ملف الحركة">تصدير</button>
        <input ref={fileRef} type="file" accept=".md,.json,text/markdown,application/json" style={{ display: 'none' }} onChange={onImportFile} />
        <button className="btn small ghost" onClick={() => setDevice(device ? 0 : 390)}>معاينة على جهاز</button>
        <button className="btn small" disabled={busy} onClick={() => save(anim.status)}>حفظ</button>
        <button className="btn small acc" disabled={busy} onClick={() => save('live')}>نشر في التطبيق</button>
      </div>

      {(msg || err) && <div className={`an-note ${err ? 'bad' : 'ok'} ved-flash`}>{err || msg}</div>}

      <div className="ved-main">

        {/* ── يمين: المعاينة الصغيرة اللايف ── */}
        <aside className="ved-side">
          <div className="ved-card ved-prev">
            <div className="ved-chead">
              <b>معاينة لايف</b>
              <span className="ved-live"><i />شغالة</span>
              <span className="grow" />
              <span className="ved-pill">{aspect}</span>
            </div>
            <div className="ved-stagepad">
              <div
                className="ved-stagebox"
                style={{ width: stageBoxW }}
                ref={stageRef}
                onPointerMove={onDrag}
                onPointerUp={endDrag}
                onPointerLeave={endDrag}
              >
                <AnimScene
                  anim={anim}
                  playing={playing}
                  settled={!playing && scrubAt == null}
                  atMs={playing ? null : scrubAt}
                  fill={false}
                />
                {!playing && layers.map((l) => (
                  <div
                    key={l.id}
                    className={`an-hit ${sel === l.id ? 'on' : ''}`}
                    style={{
                      left: `${num(l.x, 0)}%`,
                      top: `${num(l.y, 0)}%`,
                      width: `${Math.min(num(l.w, 100), 100 - num(l.x, 0))}%`,
                      height: l.type === 'text' ? 'auto' : `${num(l.h, 20)}%`,
                      minHeight: l.type === 'text' ? 22 : undefined,
                    }}
                    onPointerDown={(e) => startDrag(e, l)}
                  >
                    {l.type === 'text' && (
                      <div
                        className="an-hit-mirror"
                        style={{
                          fontSize: (num(l.fontSize, 7) / 100) * stageW,
                          lineHeight: num(l.lineHeight, 1.4),
                          fontWeight: num(l.fontWeight, 700),
                          textAlign: l.align || 'right',
                        }}
                      >
                        {normText(l.text) || ' '}
                      </div>
                    )}
                    <span>{TYPE_ICON[l.type]}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="ved-playbar">
              <button className="ved-play" onClick={() => (playing ? stopPreview() : playPreview())} aria-label="تشغيل">
                {playing ? '❚❚' : '▶'}
              </button>
              <div className="ved-track">
                <i style={{ width: `${Math.min(100, ((playing || scrubAt != null ? playhead : 0) / total) * 100)}%` }} />
              </div>
              <span className="ved-time">{fmtMs(playing || scrubAt != null ? playhead : 0)} / {fmtMs(total)}</span>
            </div>
          </div>

          <div className="ved-card ved-opts">
            <div className="ved-lbl">مقاس الكارت</div>
            <div className="ved-chips">
              {ASPECTS.map((a) => (
                <button key={a} className={`chipbtn ${aspect === a ? 'on' : ''}`} onClick={() => patch({ aspect: a })}>{a}</button>
              ))}
            </div>
            <div className="ved-lbl">ارتفاع الكارت في التطبيق <b>{num(anim.bannerH, 220)}px</b></div>
            <input className="an-range" type="range" min="120" max="420" step="10" value={num(anim.bannerH, 220)}
              onChange={(e) => patch({ bannerH: clamp(Number(e.target.value) || 220, 120, 420) })} />
            <div className="ved-bg">
              <span className="ved-sub">خلفية الحركة</span>
              <button className={`chipbtn ${(anim.bg && anim.bg.type) === 'gradient' ? 'on' : ''}`}
                onClick={() => patch({ bg: { ...(anim.bg || {}), type: 'gradient' } })}>تدرج</button>
              <button className={`chipbtn ${(anim.bg && anim.bg.type) === 'solid' ? 'on' : ''}`}
                onClick={() => patch({ bg: { ...(anim.bg || {}), type: 'solid' } })}>لون</button>
              {(anim.bg && anim.bg.type) === 'solid' ? (
                <input type="color" className="an-color" value={(anim.bg && anim.bg.color) || '#0F1419'}
                  onChange={(e) => patch({ bg: { ...anim.bg, color: e.target.value } })} />
              ) : (
                <>
                  <input type="color" className="an-color" value={(anim.bg && anim.bg.from) || '#241a12'}
                    onChange={(e) => patch({ bg: { ...anim.bg, from: e.target.value } })} />
                  <input type="color" className="an-color" value={(anim.bg && anim.bg.to) || '#0F1419'}
                    onChange={(e) => patch({ bg: { ...anim.bg, to: e.target.value } })} />
                  <input className="an-range" style={{ maxWidth: 120 }} type="range" min="0" max="360" value={num(anim.bg && anim.bg.angle, 160)}
                    onChange={(e) => patch({ bg: { ...anim.bg, angle: Number(e.target.value) } })} />
                </>
              )}
            </div>
          </div>
        </aside>

        {/* ── شمال: الطبقات + الخصائص + التايم لاين ── */}
        <section className="ved-work">

          <div className="ved-card ved-layers">
            <div className="ved-chead">
              <b>الطبقات</b>
              <span className="ved-pill">{layers.length}</span>
              <span className="grow" />
              <button className="btn small ghost" onClick={() => add('text')}>+ نص</button>
              <button className="btn small ghost" onClick={() => add('image')}>+ صورة</button>
              <button className="btn small ghost" onClick={() => add('shape')}>+ شكل</button>
            </div>
            <div className="ved-laylist">
              {layers.length === 0 && <div className="muted" style={{ padding: '6px 4px' }}>لسه مفيش طبقات. ابدأ بـ «+ نص».</div>}
              {layers.map((l, i) => (
                <div key={l.id} className={`ved-lay ${sel === l.id ? 'on' : ''}`} onClick={() => setSel(l.id)}>
                  <span className="ved-lic">{TYPE_ICON[l.type] || '?'}</span>
                  <span className="ved-lname"><b dir="auto">{layerName(l)}</b></span>
                  <span className="ved-lanim">{animLabel((l.anim && l.anim.type) || 'none')} · {fmtMs(num(l.anim && l.anim.durationMs, 800))}</span>
                  <span className="ved-lctl">
                    <button onClick={(e) => { e.stopPropagation(); move(l.id, -1); }} disabled={i === 0} title="فوق">▲</button>
                    <button onClick={(e) => { e.stopPropagation(); move(l.id, 1); }} disabled={i === layers.length - 1} title="تحت">▼</button>
                    <button onClick={(e) => { e.stopPropagation(); del(l.id); }} title="مسح">✕</button>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="ved-card ved-props">
            <div className="ved-chead">
              <b>{layer ? `خصائص ${TYPE_NAME[layer.type]}` : 'خصائص الطبقة'}</b>
              <span className="grow" />
              {layer && (
                <div className="ved-chips">
                  <button className={`chipbtn ${layer.type === 'text' ? 'on' : ''}`} onClick={() => patchLayer(layer.id, { type: 'text' })}>نص</button>
                  <button className={`chipbtn ${layer.type === 'image' ? 'on' : ''}`} onClick={() => patchLayer(layer.id, { type: 'image' })}>صورة</button>
                  <button className={`chipbtn ${layer.type === 'shape' ? 'on' : ''}`} onClick={() => patchLayer(layer.id, { type: 'shape' })}>شكل</button>
                </div>
              )}
            </div>

            {!layer && <div className="muted" style={{ padding: '6px 2px' }}>اختار طبقة من القايمة أو من المعاينة.</div>}

            {layer && (
              <div className="ved-fields">
                {layer.type === 'text' && (
                  <>
                    <div className="ved-g ved-g2">
                      <label className="ved-f"><span>النص</span>
                        <textarea className="finput" rows={1} value={layer.text || ''} maxLength={120}
                          onChange={(e) => patchLayer(layer.id, { text: e.target.value })} />
                      </label>
                      <div>
                        <label className="ved-f"><span>الخط</span>
                          <select className="finput" value={layer.fontFamily || FONTS[0][0]} onChange={(e) => patchLayer(layer.id, { fontFamily: e.target.value })}>
                            {FONTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                          </select>
                        </label>
                        <div className="ved-g ved-g2" style={{ marginTop: 6 }}>
                          <label className="ved-f"><span>السُمك</span>
                            <select className="finput" value={String(num(layer.fontWeight, 700))} onChange={(e) => patchLayer(layer.id, { fontWeight: Number(e.target.value) })}>
                              {[400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
                            </select>
                          </label>
                          <label className="ved-f"><span>المحاذاة</span>
                            <select className="finput" value={layer.align || 'right'} onChange={(e) => patchLayer(layer.id, { align: e.target.value })}>
                              <option value="right">يمين</option>
                              <option value="center">وسط</option>
                              <option value="left">شمال</option>
                            </select>
                          </label>
                        </div>
                      </div>
                    </div>
                    <div className="ved-g ved-g4">
                      <label className="ved-f"><span>الحجم {num(layer.fontSize, 7)}</span>
                        <input className="an-range" type="range" min="3" max="20" step="0.5" value={num(layer.fontSize, 7)}
                          onChange={(e) => patchLayer(layer.id, { fontSize: Number(e.target.value) })} />
                      </label>
                      <label className="ved-f"><span>تباعد السطور {num(layer.lineHeight, 1.4)}</span>
                        <input className="an-range" type="range" min="1" max="2.2" step="0.05" value={num(layer.lineHeight, 1.4)}
                          onChange={(e) => patchLayer(layer.id, { lineHeight: Number(e.target.value) })} />
                      </label>
                      <label className="ved-f"><span>اللون</span>
                        <div className="ved-color">
                          <input type="color" className="an-color" value={layer.color || '#ffffff'} onChange={(e) => patchLayer(layer.id, { color: e.target.value })} />
                          <div className="ved-sw">
                            {SWATCHES.map((c) => (
                              <button key={c} className={`ved-swatch ${(layer.color || '#ffffff').toLowerCase() === c.toLowerCase() ? 'on' : ''}`}
                                style={{ background: c }} onClick={() => patchLayer(layer.id, { color: c })} aria-label={c} />
                            ))}
                          </div>
                        </div>
                      </label>
                      <label className="ved-f"><span>الشفافية {Math.round(num(layer.opacity, 1) * 100)}%</span>
                        <input className="an-range" type="range" min="0" max="100" value={Math.round(num(layer.opacity, 1) * 100)}
                          onChange={(e) => patchLayer(layer.id, { opacity: Number(e.target.value) / 100 })} />
                      </label>
                    </div>
                  </>
                )}

                {layer.type === 'image' && (
                  <>
                    <div className="ved-g ved-g2">
                      <label className="ved-f"><span>رابط الصورة</span>
                        <input className="finput" dir="ltr" value={layer.url || ''} placeholder="https://…"
                          onChange={(e) => patchLayer(layer.id, { url: e.target.value.trim() })} />
                      </label>
                      <label className="ved-f"><span>استدارة {num(layer.radius, 16)}</span>
                        <input className="an-range" type="range" min="0" max="60" value={num(layer.radius, 16)}
                          onChange={(e) => patchLayer(layer.id, { radius: Number(e.target.value) })} />
                      </label>
                    </div>
                    <div className="ved-g ved-g4">
                      <label className="ved-f"><span>ملء الصورة</span>
                        <select className="finput" value={layer.objectFit || 'cover'} onChange={(e) => patchLayer(layer.id, { objectFit: e.target.value })}>
                          <option value="cover">تملأ وتقص</option>
                          <option value="contain">تظهر كاملة</option>
                        </select>
                      </label>
                      <label className="ved-f"><span>الشفافية {Math.round(num(layer.opacity, 1) * 100)}%</span>
                        <input className="an-range" type="range" min="0" max="100" value={Math.round(num(layer.opacity, 1) * 100)}
                          onChange={(e) => patchLayer(layer.id, { opacity: Number(e.target.value) / 100 })} />
                      </label>
                    </div>
                  </>
                )}

                {layer.type === 'shape' && (
                  <div className="ved-g ved-g4">
                    <label className="ved-f"><span>الشكل</span>
                      <select className="finput" value={layer.shape || 'rect'} onChange={(e) => patchLayer(layer.id, { shape: e.target.value })}>
                        {SHAPES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                      </select>
                    </label>
                    <label className="ved-f"><span>اللون</span>
                      <input type="color" className="an-color" value={layer.fill || '#FF7A28'} onChange={(e) => patchLayer(layer.id, { fill: e.target.value })} />
                    </label>
                    <label className="ved-f"><span>استدارة {num(layer.radius, 14)}</span>
                      <input className="an-range" type="range" min="0" max="60" value={num(layer.radius, 14)}
                        onChange={(e) => patchLayer(layer.id, { radius: Number(e.target.value) })} />
                    </label>
                    <label className="ved-f"><span>الشفافية {Math.round(num(layer.opacity, 1) * 100)}%</span>
                      <input className="an-range" type="range" min="0" max="100" value={Math.round(num(layer.opacity, 1) * 100)}
                        onChange={(e) => patchLayer(layer.id, { opacity: Number(e.target.value) / 100 })} />
                    </label>
                  </div>
                )}

                <div className="ved-divider" />

                <div className="ved-g ved-g4">
                  <label className="ved-f"><span>من اليسار x</span>
                    <input className="finput" type="number" value={num(layer.x)} onChange={(e) => patchLayer(layer.id, { x: clamp(Number(e.target.value) || 0, 0, 100) })} />
                  </label>
                  <label className="ved-f"><span>من فوق y</span>
                    <input className="finput" type="number" value={num(layer.y)} onChange={(e) => patchLayer(layer.id, { y: clamp(Number(e.target.value) || 0, 0, 100) })} />
                  </label>
                  <label className="ved-f"><span>العرض w</span>
                    <input className="finput" type="number" value={num(layer.w, 100)} onChange={(e) => patchLayer(layer.id, { w: clamp(Number(e.target.value) || 10, 5, 100) })} />
                  </label>
                  <label className="ved-f"><span>الارتفاع h</span>
                    <input className="finput" type="number" value={num(layer.h, 20)} onChange={(e) => patchLayer(layer.id, { h: clamp(Number(e.target.value) || 5, 1, 100) })} />
                  </label>
                </div>

                <div className="ved-divider" />

                <div className="ved-animrow">
                  <span className="ved-sub">حركة الطبقة</span>
                  <div className="ved-chips">
                    {QUICK_ANIMS.map(([k, label]) => (
                      <button key={k} className={`chipbtn ${((layer.anim && layer.anim.type) || 'none') === k ? 'on' : ''}`}
                        onClick={() => patchLayerAnim(layer.id, { type: k })}>{label}</button>
                    ))}
                    <select className="finput" style={{ width: 96 }} value={(curAnim.type) || 'none'}
                      onChange={(e) => patchLayerAnim(layer.id, { type: e.target.value })}>
                      {ANIM_TYPES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </div>
                </div>

                <div className="ved-g ved-g4">
                  <label className="ved-f"><span>يبدأ بعد (ث)</span>
                    <input className="finput" type="number" min="0" step="0.1" value={(num(curAnim.delayMs) / 1000).toFixed(1)}
                      onChange={(e) => patchLayerAnim(layer.id, { delayMs: clamp(Math.round(Number(e.target.value) * 1000) || 0, 0, total) })} />
                  </label>
                  <label className="ved-f"><span>المدة (ث)</span>
                    <input className="finput" type="number" min="0.1" step="0.1" value={(num(curAnim.durationMs, 800) / 1000).toFixed(1)}
                      onChange={(e) => patchLayerAnim(layer.id, { durationMs: clamp(Math.round(Number(e.target.value) * 1000) || 100, 100, 20000) })} />
                  </label>
                  <label className="ved-f"><span>التسارع</span>
                    <select className="finput" value={curAnim.easing || EASINGS[0][0]} onChange={(e) => patchLayerAnim(layer.id, { easing: e.target.value })}>
                      {EASINGS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                    </select>
                  </label>
                  <label className="ved-f"><span>التكرار</span>
                    <select className="finput" value={curAnim.loop ? '1' : '0'} onChange={(e) => patchLayerAnim(layer.id, { loop: e.target.value === '1' })}>
                      <option value="0">مرة واحدة</option>
                      <option value="1">متكررة</option>
                    </select>
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="ved-card ved-tl">
            <div className="ved-chead">
              <b>التايم لاين</b>
              <span className="ved-pill">0 – {fmtMs(total)}</span>
              <span className="grow" />
              <span className="ved-time">{playing || scrubAt != null ? `المؤشر عند ${fmtMs(playhead)}` : 'اسحب الشريط تحرّك البداية'}</span>
            </div>
            <div className="ved-tl-rulerwrap">
              <div className="ved-tl-ruler" onPointerDown={onRuler} dir="ltr">
                {Array.from({ length: Math.floor(total / 1000) + 1 }).map((_, i) => (
                  <span key={i} className="ved-tick" style={{ left: `${(i * 1000 / total) * 100}%` }}>{i}s</span>
                ))}
                {(playing || scrubAt != null) && <i className="ved-playhead" style={{ left: `${(playhead / total) * 100}%` }} />}
              </div>
            </div>
            <div className="ved-tl-tracks" ref={tlRef} dir="ltr">
              {(playing || scrubAt != null) && <i className="ved-playhead" style={{ left: `${(playhead / total) * 100}%` }} />}
              {layers.map((l) => {
                const d = num(l.anim && l.anim.delayMs);
                const du = num(l.anim && l.anim.durationMs, 800);
                return (
                  <div className="ved-track" key={l.id}>
                    <div className="ved-trackname" dir="rtl">{TYPE_ICON[l.type]} {layerName(l)}</div>
                    <div className="ved-tracklane">
                      <div
                        className={`ved-bar ${sel === l.id ? 'on' : ''}`}
                        style={{ left: `${(d / total) * 100}%`, width: `${Math.max(2, (du / total) * 100)}%` }}
                        onPointerDown={(e) => startBarDrag(e, l, 'move')}
                        onPointerMove={onBarDrag}
                        onPointerUp={endBarDrag}
                        onPointerLeave={endBarDrag}
                      >
                        <span>{animLabel((l.anim && l.anim.type) || 'none')}</span>
                        <i className="ved-handle" onPointerDown={(e) => startBarDrag(e, l, 'resize')} />
                      </div>
                    </div>
                  </div>
                );
              })}
              {layers.length === 0 && <div className="muted" style={{ padding: 6 }}>ضيف طبقة عشان تظهر في التايم لاين.</div>}
            </div>
          </div>

        </section>
      </div>

      {device ? <DevicePreview anim={anim} width={device} onClose={() => setDevice(0)} onChange={setDevice} /> : null}
    </div>
  );
}

/* معاينة على مقاس موبايل حقيقي جوه إطار جهاز — مع شكل التطبيق حوالين الحركة */
function DevicePreview({ anim, width, onClose, onChange }) {
  const h = clamp(num(anim.bannerH, 220), 120, 420);
  return (
    <div className="ved-devwrap" onClick={onClose}>
      <div className="ved-dev" onClick={(e) => e.stopPropagation()}>
        <div className="ved-devtop">
          <b>معاينة على جهاز</b>
          <div className="row">
            {[360, 390, 430].map((w) => (
              <button key={w} className={`chipbtn ${width === w ? 'on' : ''}`} onClick={() => onChange(w)}>{w}</button>
            ))}
          </div>
          <button className="btn small ghost" onClick={onClose}>قفل</button>
        </div>
        <div className="ved-phone" style={{ width }}>
          <div className="ved-phonebar">
            <span className="ved-logo">المتخصص <b>Store</b></span>
            <span className="ved-bell">🔔</span>
          </div>
          <div className="ved-greet">
            <h2>أهلًا يا أحمد</h2>
            <p>كل اللي موبايلك محتاجه، في مكان واحد</p>
          </div>
          <div className="ved-hero" style={{ height: h }}>
            <AnimScene anim={anim} heightPx={h} />
          </div>
          <div className="ved-sect">وصل حديثًا</div>
          <div className="ved-cards">
            <div className="ved-dcard"><i /><span /><b /></div>
            <div className="ved-dcard"><i /><span /><b /></div>
          </div>
        </div>
        <div className="ved-devfoot">ارتفاع الكارت في التطبيق: {h}px · عرض الشاشة: {width}px</div>
      </div>
    </div>
  );
}
