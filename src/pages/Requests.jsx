import React, { useMemo, useState } from 'react';
import { db, ref, update, remove } from '../firebase';
import { useNode } from '../hooks';

const TYPE_FILTERS = ['الكل', 'طلب منتج', 'طلب صيانة', 'سؤال سعر', 'سؤال إكسسوار', 'شحن رصيد', 'تجديد باقة', 'رسالة'];

function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}

// الحالات: المفاتيح المخزنة في القاعدة (new و done قديمة ومتوافقة)
const STATUSES = [
  ['new', 'قيد المراجعة'],
  ['accepted', 'تم قبول الطلب'],
  ['working', 'جاري التنفيذ'],
  ['done', 'اتنفذ'],
  ['sold', 'اتباع'],
  ['waiting', 'بانتظارك في المحل'],
];
const statusLabel = (st) => (STATUSES.find((x) => x[0] === (st || 'new')) || STATUSES[0])[1];
const statusClass = (st) => ((st || 'new') === 'new' ? 'new' : (st === 'done' ? 'done' : 'mid'));

function fmt(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  } catch (e) { return ''; }
}

export default function Requests() {
  const raw = useNode('requests', null);
  const [filter, setFilter] = useState('الكل');

  const items = useMemo(() => {
    if (!raw) return [];
    const list = [];
    Object.entries(raw).forEach(([visitorId, reqs]) => {
      if (!reqs) return;
      Object.entries(reqs).forEach(([id, v]) => list.push({ id, visitorId, ...v }));
    });
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [raw]);

  const filtered = filter === 'الكل' ? items : items.filter((r) => r.type === filter);
  const newCount = items.filter((r) => (r.status || 'new') === 'new').length;

  const [drafts, setDrafts] = useState({});
  const key = (r) => `${r.visitorId}-${r.id}`;
  const saveReply = async (r, text, st) => {
    const patch = { reply: String(text || '').trim().slice(0, 300) };
    if (st) patch.status = st;
    await update(ref(db, `requests/${r.visitorId}/${r.id}`), patch);
    setDrafts((d) => { const n = { ...d }; delete n[key(r)]; return n; });
  };
  const setStatus = (r, st) => update(ref(db, `requests/${r.visitorId}/${r.id}`), { status: st });
  const del = async (r) => {
    if (!window.confirm('تمسح الطلب ده؟')) return;
    await remove(ref(db, `requests/${r.visitorId}/${r.id}`));
  };

  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
        {TYPE_FILTERS.map((t) => (
          <button key={t} className={`btn small ${filter === t ? '' : 'ghost'}`} onClick={() => setFilter(t)}>{t}</button>
        ))}
        <span className="muted" style={{ marginInlineStart: 'auto' }}>{newCount > 0 ? `عندك ${newCount} طلب جديد` : 'مفيش طلبات جديدة'}</span>
      </div>

      {filtered.length === 0 && <div className="empty">مفيش طلبات هنا</div>}
      {filtered.map((r) => (
        <div key={`${r.visitorId}-${r.id}`} className="reqcard">
          <div className="row">
            <span className="rtype">{r.type || 'طلب'}</span>
            <span className="who">من: <bdi>{r.name || 'بدون اسم'}</bdi>{r.phone ? ` — ${r.phone}` : ''}</span>
            <span className={`stchip ${statusClass(r.status)}`} style={{ marginInlineStart: 'auto' }}>{statusLabel(r.status)}</span>
          </div>
          <div className="det">{r.details}</div>
          {r.reply ? <div className="hint" style={{ margin: '8px 0 0' }}>رد المحل المبعوت للعميل: {r.reply}</div> : null}
          <div className="when">{fmt(r.createdAt)}</div>
          <div className="row" style={{ marginTop: 8 }}>
            <select className="finput" style={{ width: "auto", padding: "6px 10px" }} value={r.status || 'new'} onChange={(e) => setStatus(r, e.target.value)} aria-label="حالة الطلب">
              {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button className="btn small danger" onClick={() => del(r)}>مسح</button>
            {waDigits(r.phone).length >= 10 && (
              <a className="btn small" style={{ background: '#1FA855', textDecoration: 'none' }} target="_blank" rel="noreferrer"
                href={`https://wa.me/${waDigits(r.phone)}?text=${encodeURIComponent(r.reply ? `أهلًا ${r.name || ''}، ${r.reply}` : `أهلًا ${r.name || ''}، بخصوص طلبك`)}`}>رد واتساب</a>
            )}
          </div>
          {['سؤال سعر', 'سؤال إكسسوار', 'طلب صيانة', 'طلب منتج'].includes(r.type) && (
            <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
              <input className="finput grow" style={{ minWidth: 180 }} maxLength={300} placeholder="رد للعميل يظهر في التطبيق (مثال: الشاشة 1200 ج.م، متاحة)"
                value={drafts[key(r)] !== undefined ? drafts[key(r)] : (r.reply || '')} onChange={(e) => setDrafts({ ...drafts, [key(r)]: e.target.value })} />
              <button className="btn small" onClick={() => saveReply(r, drafts[key(r)] !== undefined ? drafts[key(r)] : r.reply, 'accepted')}>ابعت الرد</button>
              <button className="btn small ghost" onClick={() => saveReply(r, 'متاح ✓ تعالى المحل أو كلمنا على واتساب', 'accepted')}>متاح</button>
              <button className="btn small ghost" onClick={() => saveReply(r, 'للأسف مش متاح دلوقتي', 'done')}>مش متاح</button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}
