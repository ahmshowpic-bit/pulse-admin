import React, { useMemo, useState } from 'react';
import { db, ref, update, remove } from '../firebase';
import { useNode } from '../hooks';

const TYPE_FILTERS = ['الكل', 'طلب منتج', 'شحن رصيد', 'تجديد باقة', 'رسالة'];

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
  const newCount = items.filter((r) => r.status !== 'done').length;

  const toggle = (r) => update(ref(db, `requests/${r.visitorId}/${r.id}`), { status: r.status === 'done' ? 'new' : 'done' });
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
        <span className="muted" style={{ marginInlineStart: 'auto' }}>{newCount > 0 ? `عندك ${newCount} طلب جديد` : 'كل الطلبات اتنفذت'}</span>
      </div>

      {filtered.length === 0 && <div className="empty">مفيش طلبات هنا</div>}
      {filtered.map((r) => (
        <div key={`${r.visitorId}-${r.id}`} className="reqcard">
          <div className="row">
            <span className="rtype">{r.type || 'طلب'}</span>
            <span className="who">من: <bdi>{r.name || 'بدون اسم'}</bdi>{r.phone ? ` — ${r.phone}` : ''}</span>
            <span className={`stchip ${r.status === 'done' ? 'done' : 'new'}`} style={{ marginInlineStart: 'auto' }}>{r.status === 'done' ? 'اتنفذ' : 'جديد'}</span>
          </div>
          <div className="det">{r.details}</div>
          <div className="when">{fmt(r.createdAt)}</div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn small ghost" onClick={() => toggle(r)}>{r.status === 'done' ? 'ارجعه جديد' : 'تم التنفيذ ✓'}</button>
            <button className="btn small danger" onClick={() => del(r)}>مسح</button>
          </div>
        </div>
      ))}
    </>
  );
}
