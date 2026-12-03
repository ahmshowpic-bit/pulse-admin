import React from 'react';

// شريط وضع التعديل: الأقسام الحساسة (الأعطال، أكواد الشركات) بتفتح مقفولة،
// وزرار «تعديل» بيفتحها، و«قفل» بيرجّعها. القفل ده في اللوحة بس لمنع الإدخال بالغلط.
export default function LockBar({ open, onOpen, onLock }) {
  return (
    <div className={`lockbar ${open ? 'on' : ''}`}>
      <span className="lockic">{open ? '✏️' : '🔒'}</span>
      <div className="grow">
        <b>{open ? 'وضع التعديل مفتوح' : 'القسم مقفول'}</b>
        <div className="muted" style={{ fontSize: 12 }}>
          {open ? 'أي تغيير هنا بينزل للعملاء على طول' : 'مفيش إضافة ولا تعديل ولا حذف لحد ما تفتح وضع التعديل'}
        </div>
      </div>
      {open
        ? <button className="btn small ghost" onClick={onLock}>قفل</button>
        : <button className="btn small" onClick={onOpen}>تعديل</button>}
    </div>
  );
}
