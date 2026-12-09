import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNodeState } from '../hooks';
import AnimScene, { defaultAnim, newLayer } from '../anim-renderer';
import { animToMarkdown, importAnimation, downloadText, safeFileName } from '../lib/portable';
import '../anim-editor.css';

const STATUS = {
  live: { label: 'ظاهرة في التطبيق', cls: 'live' },
  paused: { label: 'متوقفة', cls: 'paused' },
  draft: { label: 'مسودة', cls: 'draft' },
};

const listOf = (node) => Object.entries(node || {})
  .map(([id, a]) => ({ id, ...a }))
  .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

export default function Animations() {
  const nav = useNavigate();
  const { value: node, loading: aLoading, error: aError, reload: aReload } = useNodeState('animations', null);
  const items = useMemo(() => listOf(node), [node]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const touch = () => set(ref(db, 'settings/versions/animations'), Date.now()).catch(() => {});

  const create = async () => {
    setBusy('new'); setErr('');
    try {
      const a = defaultAnim('حركة جديدة');
      const t = newLayer('text');
      t.text = 'خصم ٢٠٪';
      t.fontSize = 10; t.y = 18;
      const s = newLayer('text');
      s.text = 'على الشاشات لحد آخر الشهر';
      s.fontSize = 6; s.y = 34; s.fontWeight = 500;
      s.anim = { type: 'slideUp', delayMs: 350, durationMs: 700, easing: 'cubic-bezier(.2,.8,.2,1)', loop: false };
      a.layers = [t, s];
      const id = push(ref(db, 'animations')).key;
      await set(ref(db, `animations/${id}`), { ...a, name: String(a.name || '').slice(0, 60), createdAt: Date.now(), updatedAt: Date.now() });
      await touch();
      nav(`/animations/${id}`);
    } catch (e) { setErr('ما قدرناش نعمل حركة جديدة.'); }
    setBusy('');
  };

  const setStatus = async (id, status) => {
    setBusy(id);
    try {
      await update(ref(db, `animations/${id}`), { status, updatedAt: Date.now() });
      await touch();
      setMsg(status === 'live' ? 'بقت ظاهرة في التطبيق ✓' : 'اتوقفت ✓');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) { setErr('تغيير الحالة ما تمش.'); }
    setBusy('');
  };

  // نسخ: نسخة جديدة مسودة بنفس المحتوى، من غير ما نلمس الأصل
  const dup = async (a) => {
    setBusy(`dup${a.id}`); setErr('');
    try {
      const { id: drop, ...rest } = a;
      const k = push(ref(db, 'animations')).key;
      await set(ref(db, `animations/${k}`), {
        ...rest,
        name: `${String(a.name || 'حركة').slice(0, 52)} (نسخة)`,
        status: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      await touch();
      setMsg('اتعملت نسخة مسودة ✓');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) { setErr('النسخ ما تمش.'); }
    setBusy('');
  };

  // تصدير الحركة كملف JSON صغير يتعدل بره ويرجع بالاستيراد
  const exportOne = (a) => {
    try {
      const md = animToMarkdown(a);
      const ok = downloadText(`animation-${safeFileName(a.name)}.md`, md);
      if (!ok) throw new Error('download');
      setMsg('الملف اتنزّل ✓');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) { setErr(`التصدير ما تمش: ${e && e.message ? e.message : 'خطأ'}`); }
  };

  const fileRef = useRef(null);
  const onImport = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    if (f.size > 300 * 1024) { setErr('الملف كبير أوي (أقصى 300 كيلوبايت).'); return; }
    let text = '';
    try { text = await f.text(); } catch (err) { setErr('ما قدرناش نقرا الملف.'); return; }
    const r = importAnimation(text);
    if (!r.ok) { setErr(`الملف مرفوض: ${r.error}`); return; }
    setBusy('import');
    try {
      const k = push(ref(db, 'animations')).key;
      await set(ref(db, `animations/${k}`), {
        ...r.value,
        name: `${String(r.value.name || 'حركة').slice(0, 52)} (مستوردة)`,
        status: 'draft',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      await touch();
      setMsg('اتعملت حركة جديدة مسودة من الملف ✓ راجعها قبل ما تنشرها');
      setTimeout(() => setMsg(''), 4000);
    } catch (err2) { setErr('الاستيراد ما تمش.'); }
    setBusy('');
  };

  const del = async (a) => {
    if (!window.confirm(`تمسح «${a.name || 'حركة'}»؟ مش هينفع ترجعها.`)) return;
    setBusy(a.id);
    try {
      await remove(ref(db, `animations/${a.id}`));
      await touch();
      setMsg('اتمسحت ✓');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) { setErr('المسح ما تمش.'); }
    setBusy('');
  };

  return (
    <>
      <div className="an-head">
        <div className="muted">حركة واحدة تتستخدم في أي عرض أو إعلان. بتتحفظ كبيانات، مش فيديو ولا GIF، والتطبيق بيلعبها بنفس الشكل اللي شايفه هنا.</div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy === 'import'}>استيراد ملف</button>
          <input ref={fileRef} type="file" accept=".md,.json,text/markdown,application/json" style={{ display: 'none' }} onChange={onImport} />
          <button className="btn" onClick={create} disabled={busy === 'new'}>+ حركة جديدة</button>
        </div>
      </div>

      {msg && <div className="an-note ok">{msg}</div>}
      {err && <div className="an-note bad">{err}</div>}
      {aError && (
        <div className="errmsg" style={{ margin: '0 10px 8px' }}>
          <span className="grow">{aError}</span>
          <button type="button" className="btn small ghost" onClick={aReload}>حاول تاني</button>
        </div>
      )}
      {aLoading && !node && <div className="loading">جاري التحميل…</div>}
      {!aLoading && !aError && items.length === 0 && (
        <div className="card an-empty">
          <b>مفيش حركات لسه</b>
          <div style={{ marginTop: 6 }}>اضغط «+ حركة جديدة» فوق عشان تعمل أول حركة.</div>
        </div>
      )}

      <div className="an-list">
        {items.map((a) => {
          const st = STATUS[a.status] || STATUS.draft;
          const layers = Array.isArray(a.layers) ? a.layers : [];
          return (
            <div className="an-row" key={a.id}>
              <div className="an-thumb">
                <AnimScene anim={a} />
              </div>
              <div className="an-info">
                <b>{a.name || 'بدون اسم'}</b>
                <div className="muted">
                  {Math.round((a.durationMs || 0) / 100) / 10} ثواني · {a.loop === false ? 'مرة واحدة' : 'بيتكرر'} · {layers.length} عناصر · {a.aspect || '4:5'}
                </div>
              </div>
              <span className={`an-badge ${st.cls}`}>{st.label}</span>
              <div className="an-actions">
                <button className="btn small" onClick={() => nav(`/animations/${a.id}`)}>تعديل</button>
                {a.status === 'live'
                  ? <button className="btn small ghost" disabled={busy === a.id} onClick={() => setStatus(a.id, 'paused')}>إيقاف</button>
                  : <button className="btn small ghost" disabled={busy === a.id} onClick={() => setStatus(a.id, 'live')}>تشغيل</button>}
                <button className="btn small ghost" disabled={busy === `dup${a.id}`} onClick={() => dup(a)}>نسخ</button>
                <button className="btn small ghost" onClick={() => exportOne(a)}>تصدير</button>
                <button className="btn small danger" disabled={busy === a.id} onClick={() => del(a)}>مسح</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="an-note">
        الحركة بتظهر في التطبيق بس لما حالتها «ظاهرة في التطبيق». لو أكتر من حركة ظاهرة، التطبيق بيلعب الأولى اللي اتعملت آخر واحدة.
      </div>
    </>
  );
}
