import React from 'react';
import { DESTS } from './defaults';

const destLabel = (d) => (DESTS.find(([k]) => k === (d || '')) || DESTS[0])[1];

function Phone({ children, label }) {
  return (
    <div className="pv">
      <div className="pv-label">{label}</div>
      <div className="pv-phone">{children}</div>
    </div>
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
