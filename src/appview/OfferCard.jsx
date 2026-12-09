import React from 'react';
import { bannerImage } from './defaults';

/* شريحة العرض زي ما التطبيق بيرسمها بالظبط.
   المرجع: 01-app/src/components/Home.jsx (بلوك <div className="car"> والـ cdots).
   أي تعديل في ماركب الشريحة هناك لازم يتعمل هنا كمان — الأنماط نفسها مش منسوخة،
   دي 01-app/src/styles.css نفسها اللي بتتحقن في الإطار (شوف scripts/sync-app-styles.mjs). */
const COLORS = ['hs1', 'hs2', 'hs3', 'hs4'];

export default function OfferCard({ slides, index }) {
  return (
    <>
      <div className="car">
        {slides.map((sl, i) => (
          sl.type === 'image' && sl.image ? (
            <div key={sl.id} className="slide img" style={{ backgroundImage: `url(${bannerImage(sl.image)})` }}>
              {sl.caption ? <div className="scap"><span>{sl.caption}</span></div> : null}
            </div>
          ) : (
            <div key={sl.id} className={`slide ${COLORS[i % COLORS.length]}`}>
              {sl.badge ? <span className="sbadge">{sl.badge}</span> : null}
              <h3>{sl.title}</h3>
              <p>{sl.text}</p>
              <button type="button" className="sgo">{sl.btn}</button>
            </div>
          )
        ))}
      </div>
      {slides.length > 1 && (
        <div className="cdots">
          {slides.map((sl, i) => <i key={sl.id} className={i === index ? 'on' : ''} />)}
        </div>
      )}
    </>
  );
}
