import React, { useMemo, useState } from 'react';
import { useRequestsFeed } from '../lib/feed';
import { fmt, cleanText, waHref } from '../lib/util';

function fmtDate(ts) { return fmt(ts); }

// طلب واحد: ملخص من الـ feed، والتفاصيل الكاملة بتتجاب عند الفتح بس
function Row({ item, patchEntry, deleteEntry, getFull }) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const st = item.status || 'new';

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && !full) {
      const f = await getFull(item);
      setFull(f);
      setDraft((f && f.reply) || '');
    }
  };
  const saveReply = async () => {
    setBusy(true);
    try { await patchEntry(item, { reply: cleanText(draft, 300), status: 'done' }); setOpen(false); } catch (e) { /* تجاهل */ }
    setBusy(false);
  };
  const markDone = async () => { setBusy(true); try { await patchEntry(item, { status: st === 'done' ? 'new' : 'done' }); } catch (e) { /* تجاهل */ } setBusy(false); };
  const del = async () => {
    if (!window.confirm('تمسح الطلب ده نهائي؟')) return;
    await deleteEntry(item);
  };
  const wa = full && full.phone ? waHref(full.phone, `أهلاً ${full.name || ''}، بخصوص طلبك في المتخصص ستور`) : '';

  return (
    <div className={`req ${open ? 'open' : ''}`}>
      <div className="r1" onClick={toggle} role="button">
        <span className={`tchip t-${(item.type || '').includes('صيانة') || (item.type || '').includes('سعر') ? 'fix' : (item.type || '').includes('منتج') ? 'order' : (item.type || '').includes('شحن') ? 'topup' : 'msg'}`}>{item.type || 'طلب'}</span>
        <span className="who"><bdi>{item.name || 'بدون اسم'}</bdi></span>
        <span className={`dot ${st === 'done' ? 'done' : ''}`} title={st === 'done' ? 'اتعامل معاه' : 'جديد'} />
      </div>
      <div className="when">{fmtDate(item.createdAt)}</div>
      {open && (
        <div className="rbody">
          {full ? (
            <>
              <div className="det">{full.details}</div>
              {full.phone && <div className="rphone" dir="ltr">{full.phone}</div>}
              <textarea className="finput" maxLength={300} rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="ردك للعميل (بيظهر له في التطبيق)" />
              <div className="row">
                <button className="btn small" onClick={saveReply} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ الرد'}</button>
                <button className="btn small ghost" onClick={markDone} disabled={busy}>{st === 'done' ? 'رجّعه جديد' : 'اتعامل معاه ✓'}</button>
                {wa && <a className="btn small wa" href={wa} target="_blank" rel="noopener noreferrer">واتساب</a>}
                <button className="btn small danger" style={{ marginInlineStart: 'auto' }} onClick={del}>مسح</button>
              </div>
            </>
          ) : <div className="muted">جاري تحميل التفاصيل…</div>}
        </div>
      )}
    </div>
  );
}

export default function Requests() {
  const { items, loading, error, hasMore, legacy, legacyRaw, loadMore, patchEntry, deleteEntry, getFull } = useRequestsFeed();
  const [filter, setFilter] = useState('الكل');

  // وضع قديم (العملاء لسه على تطبيقات قبل الـ feed): نفس السلوك القديم
  const legacyItems = useMemo(() => {
    if (!legacyRaw) return [];
    const list = [];
    Object.entries(legacyRaw).forEach(([visitorId, reqs]) => {
      if (!reqs) return;
      Object.entries(reqs).forEach(([id, v]) => list.push({ id, visitorId, ...v }));
    });
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [legacyRaw]);

  const list = legacy ? legacyItems : items;
  const types = ['الكل', ...new Set(list.map((i) => i.type || 'طلب'))];
  const filtered = filter === 'الكل' ? list : list.filter((i) => (i.type || 'طلب') === filter);
  const newCount = list.filter((i) => (i.status || 'new') === 'new').length;

  return (
    <>
      {legacy && (
        <div className="notebar">الوضع القديم: الطلبات بتتحمل كلها لأن تطبيقات العملاء لسه ما حدّثتش. لما التحديث ينتشر هتشتغل الصفحات (١٠ كل مرة) تلقائيًا.</div>
      )}
      <div className="chipsbar">
        {types.slice(0, 8).map((t) => (
          <button key={t} className={`chipbtn ${filter === t ? 'on' : ''}`} onClick={() => setFilter(t)}>{t}</button>
        ))}
        <span className="muted" style={{ marginInlineStart: 'auto', fontSize: 12 }}>{newCount} جديد</span>
      </div>
      {error && <div className="denied">{error}</div>}
      {loading && <div className="empty">جاري التحميل…</div>}
      {legacy && legacyRaw === null && !error && <div className="empty">جاري التحميل…</div>}
      {!loading && !(legacy && legacyRaw === null) && filtered.length === 0 && <div className="empty">مفيش طلبات</div>}
      {filtered.map((r) => <Row key={r.id} item={r} patchEntry={patchEntry} deleteEntry={deleteEntry} getFull={legacy ? async () => r : getFull} />)}
      {!legacy && hasMore && filtered.length > 0 && (
        <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>
      )}
    </>
  );
}
