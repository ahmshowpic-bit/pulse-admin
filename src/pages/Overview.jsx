import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useNode } from '../hooks';

function fmt(ts) {
  try { return ts ? new Date(ts).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; } catch (e) { return ''; }
}

// صفحة "اليوم": ملخص سريع لأهم حاجة محتاجة ردك
export default function Overview() {
  const requests = useNode('requests', null);
  const products = useNode('products', null);
  const offers = useNode('offers', null);
  const settings = useNode('settings', null);

  const items = useMemo(() => {
    const list = [];
    Object.entries(requests || {}).forEach(([visitorId, reqs]) => {
      Object.entries(reqs || {}).forEach(([id, v]) => list.push({ id, visitorId, ...v }));
    });
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [requests]);

  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const fresh = items.filter((r) => (r.status || 'new') === 'new');
  const today = items.filter((r) => (r.createdAt || 0) >= startOfDay.getTime());
  const fix = fresh.filter((r) => r.type === 'طلب صيانة' || r.type === 'سؤال سعر');
  const prodCount = Object.keys(products || {}).length;
  const offerCount = Object.values(offers || {}).filter((o) => o && o.active !== false).length;
  const shop = (settings && settings.shopStatus) || 'open';
  const shopLabel = { open: 'المحل مفتوح', busy: 'المحل مشغول', closed: 'المحل مقفول' }[shop] || 'المحل مفتوح';

  return (
    <>
      <div className="statgrid">
        <Link to="/requests" className="stat hot"><b>{fresh.length}</b><span>طلب جديد محتاج ردك</span></Link>
        <Link to="/requests" className="stat"><b>{today.length}</b><span>طلب النهارده</span></Link>
        <Link to="/requests" className="stat"><b>{fix.length}</b><span>صيانة وأسعار مستنية</span></Link>
        <Link to="/store/products" className="stat"><b>{prodCount}</b><span>منتج في المتجر</span></Link>
        <Link to="/store/offers" className="stat"><b>{offerCount}</b><span>عرض ظاهر</span></Link>
        <Link to="/contact/status" className="stat"><b style={{ fontSize: 17 }}>{shopLabel}</b><span>حالة المحل للعملاء</span></Link>
      </div>

      <div className="sectiontitle">أحدث الطلبات</div>
      {items.length === 0 && <div className="empty">مفيش طلبات لسه</div>}
      {items.slice(0, 6).map((r) => (
        <Link key={`${r.visitorId}-${r.id}`} to="/requests" className="reqcard" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
          <div className="row">
            <span className="rtype">{r.type || 'طلب'}</span>
            <span className="who"><bdi>{r.name || 'بدون اسم'}</bdi></span>
            <span className={`stchip ${(r.status || 'new') === 'new' ? 'new' : r.status === 'done' ? 'done' : 'mid'}`} style={{ marginInlineStart: 'auto' }}>{(r.status || 'new') === 'new' ? 'جديد' : 'اتعامل معاه'}</span>
          </div>
          <div className="when">{fmt(r.createdAt)}</div>
        </Link>
      ))}
    </>
  );
}
