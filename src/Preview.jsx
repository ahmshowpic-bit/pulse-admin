import React from 'react';
import { fmtPrice, DESTS } from './defaults';

const destLabel = (d) => (DESTS.find(([k]) => k === (d || '')) || DESTS[0])[1];

function Phone({ children, label }) {
  return (
    <div className="pv">
      <div className="pv-label">{label}</div>
      <div className="pv-phone">{children}</div>
    </div>
  );
}

/* معاينة العرض زي ما بيظهر في التطبيق: شريحة الهيرو + سطر الأخبار */
export function OfferPreview({ form }) {
  const title = form.title || 'عنوان العرض';
  const text = form.text || 'نص العرض يظهر هنا';
  const badge = form.badge || 'عرض';
  const btn = form.btnLabel || 'شوف العرض';
  const isImage = form.type === 'image';
  return (
    <Phone label="كده هيظهر في التطبيق">
      {isImage ? (
        <div className="pv-slide img" style={form.image ? { backgroundImage: `url(${form.image})` } : {}}>
          {!form.image && <div className="pv-ph">ارفع صورة العرض</div>}
          {form.caption ? <div className="pv-cap"><span>{form.caption}</span></div> : null}
        </div>
      ) : (
      <div className={`pv-slide ${form.hero ? 'hs1' : 'hs2'}`}>
        {badge ? <span className="pv-badge">{badge}</span> : null}
        <h4>{title}</h4>
        <p>{text}</p>
        <span className="pv-btn">{btn}</span>
      </div>
      )}
      {form.hero ? <div className="pv-note">بيظهر كشريحة كبيرة في أول الصفحة، والعروض بتتقلب لوحدها كل 4 ثواني.</div>
        : <div className="pv-note">مش معلّم كشريحة، فهيظهر بس لو مفيش عروض تانية معلّمة.</div>}
      <div className="pv-sec">لما العميل يدوس الزر: <b>{destLabel(form.dest)}</b></div>
    </Phone>
  );
}

/* معاينة المنتج: الكارت في الرئيسية + صفحة التفاصيل */
export function ProductPreview({ form }) {
  const used = form.category === 'موبايلات مستعملة';
  const battery = Number(String(form.battery || '').replace(/[^0-9]/g, ''));
  const rows = [
    ['التخزين', form.storage], ['الرام', form.ram], ['الشاشة', form.screen],
    ['المعالج', form.chipset], ['اللون', form.color], ['الضمان', form.warranty],
    ['الحالة', used ? 'مستعمل' : 'جديد'],
  ].filter(([, v]) => v && String(v).trim());
  return (
    <Phone label="كده هيظهر في التطبيق">
      <div className="pv-card">
        <div className="pv-img" style={form.image ? { backgroundImage: `url(${form.image})` } : {}}>
          {!form.image && <span className="pv-ph">صورة</span>}
          <span className="pv-cond">{used ? 'مستعمل' : 'جديد'}</span>
        </div>
        <h5 dir="auto">{form.name || 'اسم المنتج'}</h5>
        <div className="pv-spec" dir="auto">{form.specs || 'المواصفات المختصرة'}</div>
        <div className="pv-prow">
          <span className="pv-price">{fmtPrice(form.price || '0')} <small>ج.م</small></span>
          <span className="pv-add">+</span>
        </div>
      </div>

      <div className="pv-detail">
        <h5 dir="auto">{form.name || 'اسم المنتج'}</h5>
        <div className="pv-price big">{fmtPrice(form.price || '0')} <small>ج.م</small></div>
        {form.specs ? <div className="pv-desc" dir="auto">{form.specs}</div> : null}
        {used && battery > 0 && (
          <div className="pv-batt">
            <div className="pv-battline"><span>صحة البطارية</span><b>{battery}%</b></div>
            <div className="pv-bar"><i style={{ width: `${Math.min(100, battery)}%`, background: battery >= 85 ? '#16A34A' : battery >= 70 ? '#D97706' : '#DC2626' }} /></div>
          </div>
        )}
        {rows.length > 0 && (
          <div className="pv-grid">
            {rows.map(([k, v]) => <div key={k} className="pv-row"><span>{k}</span><b dir="auto">{v}</b></div>)}
          </div>
        )}
        {form.details ? <div className="pv-desc" dir="auto" style={{ whiteSpace: 'pre-line' }}>{form.details}</div> : null}
        <div className="pv-actions"><span className="pv-btn solid">اطلب الجهاز</span><span className="pv-btn ghost">اسأل</span></div>
      </div>
    </Phone>
  );
}

/* معاينة الإشعار على شاشة الموبايل */
export function PushPreview({ title, body, dest }) {
  return (
    <Phone label="كده هيظهر على موبايل العميل">
      <div className="pv-lock">
        <div className="pv-clock">9:41</div>
        <div className="pv-notif">
          <div className="pv-nhead">
            <span className="pv-ico">م</span>
            <span className="pv-app">المتخصص Store</span>
            <span className="pv-time">الآن</span>
          </div>
          <b className="pv-ntitle" dir="auto">{title || 'عنوان الإشعار'}</b>
          <div className="pv-nbody" dir="auto">{body || 'نص الإشعار يظهر هنا'}</div>
        </div>
      </div>
      <div className="pv-sec">لما يدوس: <b>{destLabel(dest)}</b></div>
    </Phone>
  );
}
