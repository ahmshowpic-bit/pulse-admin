import React, { useEffect, useState } from 'react';
import { db, ref, update } from '../firebase';
import { useNode } from '../hooks';
import { DEFAULT_SETTINGS } from '../defaults';

const STATUS = [['open', 'مفتوح'], ['busy', 'مشغول'], ['closed', 'مقفول']];

// حالة المحل وطرق التواصل اللي بتظهر للعميل في تبويب "تواصل"
export default function ContactSettings() {
  const raw = useNode('settings', null);
  const [f, setF] = useState(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (raw && !loaded) { setF({ ...DEFAULT_SETTINGS, ...raw }); setLoaded(true); } }, [raw, loaded]);

  const save = async () => {
    setBusy(true);
    try {
      await update(ref(db, 'settings'), {
        shopStatus: f.shopStatus || 'open', statusNote: f.statusNote || '',
        whatsappNumber: f.whatsappNumber || '', callNumber: f.callNumber || '',
        contactWa: f.contactWa !== false, contactCall: f.contactCall !== false, contactMsg: f.contactMsg !== false,
      });
      setMsg('اتحفظ ✓'); setTimeout(() => setMsg(''), 3000);
    } catch (e) { setMsg('الحفظ ما تمش'); }
    setBusy(false);
  };
  const tog = (k, label) => (
    <label style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="checkbox" checked={f[k] !== false} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /> {label}
    </label>
  );

  return (
    <div className="formcard">
      <h3>حالة المحل وطرق التواصل</h3>
      <div>
        <label className="flabel">حالة المحل دلوقتي</label>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {STATUS.map(([k, l]) => <button key={k} className={`btn small ${(f.shopStatus || 'open') === k ? '' : 'ghost'}`} onClick={() => setF({ ...f, shopStatus: k })}>{l}</button>)}
        </div>
      </div>
      <div><label className="flabel">ملاحظة تحت الحالة (اختياري)</label><input className="finput" maxLength={120} value={f.statusNote || ''} onChange={(e) => setF({ ...f, statusNote: e.target.value })} placeholder="مثال: بنرد في خلال ساعة" /></div>
      <div className="grid2">
        <div><label className="flabel">رقم واتساب</label><input className="finput" value={f.whatsappNumber || ''} onChange={(e) => setF({ ...f, whatsappNumber: e.target.value })} placeholder="01012345678" /></div>
        <div><label className="flabel">رقم الاتصال (لو مختلف)</label><input className="finput" value={f.callNumber || ''} onChange={(e) => setF({ ...f, callNumber: e.target.value })} placeholder="سيبه فاضي لو نفس الواتساب" /></div>
      </div>
      <div className="sectiontitle" style={{ margin: '4px 0' }}>إيه اللي يظهر للعميل؟</div>
      {tog('contactWa', 'زر واتساب')}
      {tog('contactCall', 'زر الاتصال')}
      {tog('contactMsg', 'نموذج إرسال رسالة')}
      {msg && <div className="okmsg">{msg}</div>}
      <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button>
    </div>
  );
}
