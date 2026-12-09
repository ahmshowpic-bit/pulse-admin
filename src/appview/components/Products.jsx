import React from 'react';
import { optimizedImage, fmtPrice } from '../defaults';
import { Icon } from '../icons';

export const CAT_ICONS = { 'موبايلات جديدة': 'phoneNew', 'موبايلات مستعملة': 'recycle', 'إكسسوارات': 'shield', 'صيانة': 'fix' };

export function ProductCard({ p, onOrder, onOpen }) {
  const img = optimizedImage(p.image);
  // الحالة (جديد / مستعمل) بقت في سطر الوصف تحت الاسم — مش على الصورة عشان ما تغطّيهاش
  const meta = [p.condition === 'جديد' || p.condition === 'مستعمل' ? p.condition : '', String(p.specs || '').trim()]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="card" onClick={() => onOpen && onOpen(p)} style={{ cursor: 'pointer' }}>
      <div className="img" style={img ? { backgroundImage: `url(${img})` } : {}}>
        {!img && <Icon name={CAT_ICONS[p.category] || 'phoneNew'} size={40} style={{ color: '#C9CDD3' }} />}
      </div>
      <h5 dir="auto">{p.name}</h5>
      {meta ? <div className="spec" dir="auto">{meta}</div> : null}
      <div className="prow">
        <span className="price">{fmtPrice(p.price)} <small>ج.م</small></span>
        <button className="addbtn" aria-label="اطلب" onClick={(e) => { e.stopPropagation(); onOrder(p); }}>+</button>
      </div>
    </div>
  );
}

export function ProductRow({ p, onOrder, onOpen }) {
  const img = optimizedImage(p.image);
  return (
    <div className="row" onClick={() => onOpen && onOpen(p)} style={{ cursor: 'pointer' }}>
      <div className="thumb" style={img ? { backgroundImage: `url(${img})` } : { color: '#C9CDD3' }}>
        {!img && <Icon name={CAT_ICONS[p.category] || 'phoneNew'} size={26} />}
      </div>
      <div className="rinfo">
        <h5 dir="auto">{p.name}</h5>
        {p.specs && <div className="spec" dir="auto">{p.specs}</div>}
        <div className="rprice">{fmtPrice(p.price)} <small>ج.م</small></div>
      </div>
      <button className="orderbtn" onClick={(e) => { e.stopPropagation(); onOrder(p); }}>اطلب</button>
    </div>
  );
}
