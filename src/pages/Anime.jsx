import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNodeState } from '../hooks';
import AnimeCard, { defaultAnime, animeReady, slotLabel, normalizeSlots } from '../anim-renderer';
import AnimeSlots from './AnimeSlots';
import { deleteAssets, usedIn } from '../lib/assets';
import { animeFileIn, animeFileOut, animeFileText, downloadText, safeFileName, KB } from '../lib/anime-portable';
import '../anim-editor.css';

const STATUS = {
  live: { label: 'ظاهر في التطبيق', cls: 'live' },
  paused: { label: 'متوقف', cls: 'paused' },
  draft: { label: 'مسودة', cls: 'draft' },
};

const isAnime = (a) => !!(a && a.lottie && typeof a.lottie === 'object');
const listOf = (node) => Object.entries(node || {})
  .map(([id, a]) => ({ id, ...a }))
  .filter(isAnime)
  .sort((a, b) => (Number(a.placement && a.placement.order) || 99) - (Number(b.placement && b.placement.order) || 99) || (b.createdAt || 0) - (a.createdAt || 0));

const secs = (ms) => `${Math.round((Number(ms) || 0) / 100) / 10}`;

export default function Anime() {
  const nav = useNavigate();
  const { value: node, loading, error, reload } = useNodeState('animations', null);
  const items = useMemo(() => listOf(node), [node]);
  const { value: slotsRaw } = useNodeState('settings/animeSlots', null);
  const slots = useMemo(() => normalizeSlots(slotsRaw).slots, [slotsRaw]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef(null);

  const touch = () => set(ref(db, 'settings/versions/animations'), Date.now()).catch(() => {});
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 3000); };

  const create = async () => {
    setBusy('new'); setErr('');
    try {
      const id = push(ref(db, 'animations')).key;
      await set(ref(db, `animations/${id}`), { ...defaultAnime('أنمي جديد'), createdAt: Date.now(), updatedAt: Date.now() });
      await touch();
      nav(`/anime/${id}`);
    } catch (e) { setErr('ما قدرناش نعمل أنمي جديد.'); }
    setBusy('');
  };

  const setStatus = async (id, status) => {
    setBusy(id);
    try {
      await update(ref(db, `animations/${id}`), { status, updatedAt: Date.now() });
      await touch();
      flash(status === 'live' ? 'بقى ظاهر في التطبيق ✓' : 'اتوقف ✓');
    } catch (e) { setErr('تغيير الحالة ما تمش.'); }
    setBusy('');
  };

  const dup = async (a) => {
    setBusy(`dup${a.id}`); setErr('');
    try {
      const { id: drop, createdAt: c, updatedAt: u, ...rest } = a;
      const k = push(ref(db, 'animations')).key;
      await set(ref(db, `animations/${k}`), { ...rest, name: `${String(a.name || 'أنمي').slice(0, 52)} (نسخة)`, status: 'draft', createdAt: Date.now(), updatedAt: Date.now() });
      await touch();
      flash('اتعملت نسخة مسودة ✓');
    } catch (e) { setErr('النسخ ما تمش.'); }
    setBusy('');
  };

  const exportAll = () => {
    setErr('');
    try {
      const ready = items.filter(animeReady);
      if (!ready.length) { setErr('مفيش أنمي جاهز للتصدير (لازم ملف Lottie).'); return; }
      const file = animeFileOut(ready, { slots });
      const ok = downloadText(`anime-${safeFileName(new Date().toISOString().slice(0, 10))}.json`, animeFileText(file));
      if (!ok) throw new Error('download');
      flash(`اتصدّر ${ready.length} أنمي مع المواصفات ✓`);
    } catch (e) { setErr(`التصدير ما تمش: ${(e && e.message) || 'خطأ'}`); }
  };

  const onImport = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr(''); setMsg('');
    if (f.size > 13 * 1024 * 1024) { setErr('الملف أكبر من 13 ميجا.'); return; }
    let text = '';
    try { text = await f.text(); } catch (er) { setErr('ما قدرناش نقرا الملف.'); return; }
    const r = animeFileIn(text);
    if (!r.ok) { setErr(`الملف مرفوض: ${r.error}`); return; }
    setBusy('import');
    try {
      const { importMode, animations } = r.value;
      const existing = Object.keys(node || {});
      if (importMode === 'replace') {
        const drafts = existing.filter((k) => node[k] && isAnime(node[k]) && node[k].status === 'draft');
        await Promise.all(drafts.map((k) => remove(ref(db, `animations/${k}`))));
      }
      for (const { id, value } of animations) {
        const key = id && ID_OK(id) ? id : push(ref(db, 'animations')).key;
        await set(ref(db, `animations/${key}`), { ...value, createdAt: (node && node[key] && node[key].createdAt) || Date.now(), updatedAt: Date.now() });
      }
      await touch();
      flash(`اتضاف ${animations.length} أنمي من الملف ✓ راجعهم قبل ما تنشرهم`);
    } catch (er) { setErr('الاستيراد ما مشي.'); }
    setBusy('');
  };

  const del = async (a) => {
    if (!window.confirm(`تمسح «${a.name || 'أنمي'}»؟ مش هينفع ترجعها.`)) return;
    setBusy(a.id);
    try {
      await remove(ref(db, `animations/${a.id}`));
      await touch();
      // أصول Cloudinary بتاعة الأنمي تمسح معاه — إلا لو معرّف مستخدم في سجل تاني
      const others = { ...(node || {}) };
      delete others[a.id];
      const v = a.video || {};
      const gone = [{ publicId: v.publicId, type: 'video' }, { publicId: v.fallbackPublicId, type: 'video' }]
        .filter((x) => x.publicId && !usedIn(others, x.publicId));
      const r = gone.length ? await deleteAssets(gone) : null;
      flash(r && r.deleted ? `اتمسح ✓ و${r.deleted} ملف فيديو اتمسح من Cloudinary` : 'اتمسح ✓');
    } catch (e) { setErr('المسح ما تمش.'); }
    setBusy('');
  };

  return (
    <>
      <div className="an-head">
        <div className="muted">الأنمي ملف Lottie (.json) بيتحط فوق خلفية الكارت، والتطبيق بيلعبه بنفس الشكل اللي شايفه هنا. التصدير بيطلّع ملف واحد فيه كل الأنمي + المواصفات الكاملة.</div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy === 'import'}>استيراد ملف</button>
          <input ref={fileRef} type="file" accept=".json,.txt,application/json,text/plain" style={{ display: 'none' }} onChange={onImport} />
          <button className="btn ghost" onClick={exportAll}>تصدير الملف</button>
          <button className="btn" onClick={create} disabled={busy === 'new'}>+ أنمي جديد</button>
        </div>
      </div>

      <AnimeSlots />

      {msg && <div className="an-note ok">{msg}</div>}
      {err && <div className="an-note bad">{err}</div>}
      {error && (
        <div className="errmsg" style={{ margin: '0 10px 8px' }}>
          <span className="grow">{error}</span>
          <button type="button" className="btn small ghost" onClick={reload}>حاول تاني</button>
        </div>
      )}
      {loading && !node && <div className="loading">جاري التحميل…</div>}
      {!loading && !error && items.length === 0 && (
        <div className="card an-empty">
          <b>مفيش أنمي لسه</b>
          <div style={{ marginTop: 6 }}>اضغط «+ أنمي جديد» وارفع ملف Lottie، أو «استيراد ملف» لو معاك ملف تصدير جاهز.</div>
        </div>
      )}

      <div className="an-list">
        {items.map((a) => {
          const st = STATUS[a.status] || STATUS.draft;
          const lt = a.lottie || {};
          const ready = animeReady(a);
          return (
            <div className="an-row" key={a.id}>
              <div className="an-thumb">
                {ready ? <AnimeCard anim={a} heightPx={104} playing={a.status === 'live' && a.asset !== 'video'} /> : <div className="an-thumb-empty">مفيش ملف</div>}
              </div>
              <div className="an-info">
                <b>{a.name || 'بدون اسم'}</b>
                <div className="muted">
                  {ready ? `${secs(lt.durationMs)} ثانية · ${1 + ((a.sequence || []).length)} مشهد · ${KB(lt.bytes)} كيلوبايت · ` : 'لسه مرفعتش ملف Lottie · '}
                  {a.asset === 'video' ? 'فيديو' : 'Lottie'} · {a.role === 'greeting' ? 'ترحيب مرة واحدة' : 'لفة مستمرة'} · {slotLabel(slots, a.timeSlot || 'any')} · {a.aspect || '3:2'} · {a.fit === 'cover' ? 'يملأ ويقص' : 'داخل الكارت'}
                </div>
              </div>
              <span className={`an-badge ${st.cls}`}>{st.label}</span>
              <div className="an-actions">
                <button className="btn small" onClick={() => nav(`/anime/${a.id}`)}>تعديل</button>
                {a.status === 'live'
                  ? <button className="btn small ghost" disabled={busy === a.id} onClick={() => setStatus(a.id, 'paused')}>إيقاف</button>
                  : <button className="btn small ghost" disabled={busy === a.id || !ready} onClick={() => setStatus(a.id, 'live')}>تشغيل</button>}
                <button className="btn small ghost" disabled={busy === `dup${a.id}`} onClick={() => dup(a)}>نسخ</button>
                <button className="btn small danger" disabled={busy === a.id} onClick={() => del(a)}>مسح</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="an-note">
        الأنمي بيظهر في التطبيق بس لما حالته «ظاهر في التطبيق» ومعه ملف Lottie. لو أكتر من أنمي ظاهر، التطبيق بيلف بينهم بالترتيب (order) وبيبدّل في آخر لفة.
      </div>
    </>
  );
}

const ID_OK = (id) => /^[a-zA-Z0-9-]{1,40}$/.test(String(id || ''));
