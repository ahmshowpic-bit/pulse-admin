import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useNode } from '../hooks';
import { useRequestsFeed } from '../lib/feed';
import { useRestList } from '../lib/rest';
import { fmt } from '../lib/util';
import { Icon } from '../icons';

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
  const { items: productsList } = useRestList('products');
  const { items: offersList } = useRestList('offers');
  // العدّ من الداتا الحقيقية مش من عدادات مخزنة (العدادات بتفضل قديمة)
  const prodCount = productsList.filter((x) => x && !x.sold).length;
  const offerCount = offersList.filter((x) => x && x.active !== false && x.hero).length;
  const shop = (settings && settings.shopStatus) || 'open';
  const shopLabel = { open: 'المحل مفتوح', busy: 'المحل مشغول', closed: 'المحل مقفول' }[shop] || 'المحل مفتوح';

  return (
    <>
      <div className="stats">
        <Link to="/requests" className="stat hot">
          <div className="top"><span className="type-ic"><Icon name="requests" size={19} /></span><span className="label">طلب جديد محتاج ردك</span></div>
          <div className="value">{fresh.length}</div>
        </Link>
        <Link to="/requests" className="stat">
          <div className="top"><span className="type-ic"><Icon name="requests" size={19} /></span><span className="label">طلبات النهارده</span></div>
          <div className="value">{today.length}</div>
        </Link>
        <Link to="/requests" className="stat">
          <div className="top"><span className="type-ic"><Icon name="fix" size={19} /></span><span className="label">صيانة وأسعار مستنية</span></div>
          <div className="value">{fix.length}</div>
        </Link>
        <Link to="/store/products" className="stat">
          <div className="top"><span className="type-ic"><Icon name="cats" size={19} /></span><span className="label">منتج في المتجر</span></div>
          <div className="value">{prodCount}</div>
        </Link>
        <Link to="/store/offers" className="stat">
          <div className="top"><span className="type-ic"><Icon name="tag" size={19} /></span><span className="label">عرض ظاهر</span></div>
          <div className="value">{offerCount}</div>
        </Link>
        <Link to="/contact/status" className="stat">
          <div className="top"><span className="type-ic"><Icon name="shield" size={19} /></span><span className="label">حالة المحل للعملاء</span></div>
          <div className="shop-value"><span className={`dot ${shop === 'open' ? 'open' : ''}`} /><span className="value">{shopLabel}</span></div>
        </Link>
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
