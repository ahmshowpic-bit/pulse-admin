import React from 'react';
import { optimizedImage, fmtPrice, waLink } from '../defaults';
import { Icon } from '../icons';
function specRows(p) {
  const rows = [];
  if (p.storage) rows.push(['التخزين', p.storage]);
  if (p.ram) rows.push(['الرام', p.ram]);
  if (p.screen) rows.push(['الشاشة', p.screen]);
  if (p.chipset) rows.push(['المعالج', p.chipset]);
  if (p.color) rows.push(['اللون', p.color]);
  if (p.model) rows.push(['الموديل', p.model]);
  if (p.warranty) rows.push(['الضمان', p.warranty]);
  if (p.condition) rows.push(['الحالة', p.condition]);
  if (p.type) rows.push(['النوع', p.type]);
  return rows;
}
export default function ProductDetails({
  p,
  settings,
  onBack,
  onOrder
}) {
  if (!p) return null;
  const img = optimizedImage(p.image);
  const battery = Number(String(p.battery || '').replace(/[^0-9]/g, ''));
  const rows = specRows(p);
  const wa = waLink(settings, `السلام عليكم، عايز أستفسر عن ${p.name}${p.price ? ` بسعر ${p.price} ج.م` : ''}`);
  return <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>تفاصيل المنتج</h3></div>
      <div className="pdetail">
        <div className="pdimg" style={img ? {
        backgroundImage: `url(${img})`
      } : {}}>
          {!img && <Icon name="phoneNew" size={64} style={{
          color: '#C9CDD3'
        }} />}
        </div>
        <h2 dir="auto">{p.name}</h2>
        <div className="pdprice">{fmtPrice(p.price)} <small>ج.م</small></div>
        {p.specs ? <p className="pddesc" dir="auto">{p.specs}</p> : null}

        {battery > 0 && <div className="batt">
            <div className="battline"><span>صحة البطارية</span><b>{battery}%</b></div>
            <div className="battbar"><i style={{
            width: `${Math.min(100, battery)}%`,
            background: battery >= 85 ? '#16A34A' : battery >= 70 ? '#D97706' : '#DC2626'
          }} /></div>
          </div>}

        {rows.length > 0 && <div className="specgrid">
            {rows.map(([k, v]) => <div key={k} className="sprow"><span>{k}</span><b dir="auto">{v}</b></div>)}
          </div>}

        {p.details ? <p className="pddesc" dir="auto" style={{
        whiteSpace: 'pre-line'
      }}>{p.details}</p> : null}
      </div>

      <div className="pdact">
        <button className="btn" onClick={() => onOrder(p)}>اطلب الجهاز</button>
        {wa ? <a className="ghostbtn pdwa" href={wa} target="_blank" rel="noopener noreferrer">اسأل</a> : null}
      </div>
      <div style={{
      height: 20
    }} />
    </>;
}
