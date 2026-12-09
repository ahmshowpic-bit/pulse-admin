import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useNode } from '../hooks';
import { useRequestsFeed } from '../lib/feed';
import { fmt } from '../lib/util';

// صفحة "اليوم": ملخص سريع لأهم حاجة محتاجة ردك
export default function Overview() {
  const { items, legacy, legacyRaw } = useRequestsFeed();
  const settings = useNode('settings', null);

  const list = useMemo(() => {
    if (!legacy) return items;
    const out = [];
    Object.entries(legacyRaw || {}).forEach(([visitorId, reqs]) => {
      Object.entries(reqs || {}).forEach(([id, v]) => out.push({ id, visitorId, ...v }));
    });
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [items, legacy, legacyRaw]);

  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const fresh = list.filter((r) => (r.status || 'new') === 'new');
  const today = list.filter((r) => (r.createdAt || 0) >= startOfDay.getTime());
  const fix = fresh.filter((r) => r.type === 'طلب صيانة' || r.type === 'سؤال سعر');
  const stats = (settings && settings.stats) || {};
  const prodCount = stats.products || 0;
  const offerCount = stats.offersActive || 0;
  const shop = (settings && settings.shopStatus) || 'open';
  const shopLabel = { open: 'المحل مفتوح', busy: 'المحل مشغول', closed: 'المحل مقفول' }[shop] || 'المحل مفتوح';

  return (
    <>
      <div className="stats">
        <Link to="/requests" className="stat hot"><b>{fresh.length}</b><span>طلب جديد محتاج ردك</span></Link>
        <Link to="/requests" className="stat"><b>{today.length}</b><span>طلبات النهارده</span></Link>
        <Link to="/requests" className="stat"><b>{fix.length}</b><span>صيانة وأسعار مستنية</span></Link>
        <Link to="/store/products" className="stat"><b>{prodCount}</b><span>منتج في المتجر</span></Link>
        <Link to="/store/offers" className="stat"><b>{offerCount}</b><span>عرض ظاهر</span></Link>
        <Link to="/contact/status" className="stat"><b style={{ fontSize: 16 }}>{shopLabel}</b><span>حالة المحل للعملاء</span></Link>
      </div>

      <div className="sectiontitle">أحدث الطلبات</div>
      {list.length === 0 && <div className="empty">مفيش طلبات لسه</div>}
      {list.slice(0, 6).map((r) => (
        <Link key={`${r.visitorId}-${r.id}`} to="/requests" className="req link">
          <div className="r1">
            <span className="tchip t-msg">{r.type || 'طلب'}</span>
            <span className="who"><bdi>{r.name || 'بدون اسم'}</bdi></span>
            <span className={`dot ${(r.status || 'new') === 'new' ? '' : 'done'}`} />
          </div>
          <div className="when">{fmt(r.createdAt)}</div>
        </Link>
      ))}
    </>
  );
}
