import React from 'react';
import { bannerImage } from './defaults';
import './appview.css';

/* معاينة العرض بنفس شريحة التطبيق (نفس المكوّن والأنماط):
   شريحة الهيرو اللي بتظهر في أول الصفحة، نصية أو بصورة.
   صفحة عرض بس: أي دوس هنا مش بيبعت حاجة. */
export default function AppOfferPreview({ form, compact }) {
  const isImage = form.type === 'image' && !!form.image;
  const badge = (form.badge || '').trim();
  const title = form.title || 'عنوان العرض';
  const text = form.text || 'نص العرض يظهر هنا';
  const btn = form.btnLabel || 'شوف العرض';
  const caption = (form.caption || '').trim();

  return (
    <div className={`pvapp${compact ? ' compact' : ''}`}>
      <div className="pvapp-title">كده هيظهر في التطبيق</div>
      <div className="pvapp-phone">
        <div className="appview">
          <div className="car">
            {isImage ? (
              <div className="slide img" style={{ backgroundImage: `url(${bannerImage(form.image)})` }}>
                {caption ? <div className="scap"><span>{caption}</span></div> : null}
              </div>
            ) : (
              <div className="slide hs1">
                {badge ? <span className="sbadge">{badge}</span> : null}
                <h3>{title}</h3>
                <p>{text}</p>
                <button type="button" className="sgo">{btn}</button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="pvapp-note">
        {form.hero
          ? 'بيظهر كشريحة في أول الصفحة، والعروض بتتقلب لوحدها كل ٤ ثواني.'
          : 'مش معلّم كشريحة، فهيظهر بس لو مفيش عروض تانية معلّمة.'}
      </div>
    </div>
  );
}
