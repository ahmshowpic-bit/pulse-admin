import React, { useEffect, useState } from 'react';
import { db, ref, update } from '../firebase';
import { useNode } from '../hooks';
import { DEFAULT_SETTINGS } from '../defaults';
const STATUS = [['open', 'مفتوح'], ['busy', 'مشغول'], ['closed', 'مقفول']];
const EMPTY_TECH = {
  name: '',
  role: '',
  phone: '',
  wa: '',
  on: true
};
const digits = v => String(v || '').replace(/[^0-9]/g, '');
export default function ContactSettings() {
  const raw = useNode('settings', null);
  const [f, setF] = useState(DEFAULT_SETTINGS);
  const [techs, setTechs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (raw && !loaded) {
      setF({
        ...DEFAULT_SETTINGS,
        ...raw
      });
      const t = raw.technicians;
      const arr = Array.isArray(t) ? t : t ? Object.values(t) : [];
      setTechs(arr.filter(x => x && typeof x === 'object').map(x => ({
        name: x.name || '',
        role: x.role || '',
        phone: x.phone || '',
        wa: x.wa || '',
        on: x.on !== false
      })));
      setLoaded(true);
    }
  }, [raw, loaded]);
  const save = async () => {
    setBusy(true);
    try {
      const cleanTechs = techs.map(t => ({
        name: (t.name || '').trim().slice(0, 40),
        role: (t.role || '').trim().slice(0, 40),
        phone: digits(t.phone).slice(0, 11),
        wa: digits(t.wa || t.phone).slice(0, 11),
        on: t.on !== false
      })).filter(t => t.name && t.phone);
      await update(ref(db, 'settings'), {
        shopStatus: f.shopStatus || 'open',
        statusNote: f.statusNote || '',
        whatsappNumber: f.whatsappNumber || '',
        callNumber: f.callNumber || '',
        contactWa: f.contactWa !== false,
        contactCall: f.contactCall !== false,
        contactMsg: f.contactMsg !== false,
        technicians: cleanTechs
      });
      setMsg('اتحفظ ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setMsg('الحفظ ما تمش');
    }
    setBusy(false);
  };
  const tog = (k, label) => <label style={{
    fontSize: 14,
    display: 'flex',
    alignItems: 'center',
    gap: 8
  }}>
      <input type="checkbox" checked={f[k] !== false} onChange={e => setF({
      ...f,
      [k]: e.target.checked
    })} /> {label}
    </label>;
  const setT = (i, k, v) => setTechs(techs.map((t, j) => j === i ? {
    ...t,
    [k]: v
  } : t));
  return <div className="formcard">
      <h3>حالة المحل وطرق التواصل</h3>
      <div>
        <label className="flabel">حالة المحل دلوقتي</label>
        <div className="row" style={{
        flexWrap: 'wrap'
      }}>
          {STATUS.map(([k, l]) => <button key={k} className={`btn small ${(f.shopStatus || 'open') === k ? '' : 'ghost'}`} onClick={() => setF({
          ...f,
          shopStatus: k
        })}>{l}</button>)}
        </div>
      </div>
      <div><label className="flabel">ملاحظة تحت الحالة (اختياري)</label><input className="finput" maxLength={120} value={f.statusNote || ''} onChange={e => setF({
        ...f,
        statusNote: e.target.value
      })} placeholder="مثال: بنرد في خلال ساعة" /></div>
      <div className="grid2">
        <div><label className="flabel">رقم واتساب</label><input className="finput" value={f.whatsappNumber || ''} onChange={e => setF({
          ...f,
          whatsappNumber: e.target.value
        })} placeholder="01012345678" /></div>
        <div><label className="flabel">رقم الاتصال (لو مختلف)</label><input className="finput" value={f.callNumber || ''} onChange={e => setF({
          ...f,
          callNumber: e.target.value
        })} placeholder="سيبه فاضي لو نفس الواتساب" /></div>
      </div>
      <div className="sectiontitle" style={{
      margin: '4px 0'
    }}>إيه اللي يظهر للعميل؟</div>
      {tog('contactWa', 'زر واتساب')}
      {tog('contactCall', 'زر الاتصال')}
      {tog('contactMsg', 'نموذج إرسال رسالة')}

      <div className="sectiontitle" style={{
      margin: '14px 0 4px'
    }}>فنيين المحل</div>
      <div className="hint">الفنيين دول بيظهروا للعميل في تبويب "تواصل" مع زرار اتصال وزرار واتساب لكل فني. سيب القايمة فاضية لو عايز زراير المحل العادية بس.</div>
      {techs.map((t, i) => <div key={i} style={{
      border: '1px solid var(--border, #e5e2dc)',
      borderRadius: 14,
      padding: 12,
      marginBottom: 10,
      display: 'flex',
      flexDirection: 'column',
      gap: 8
    }}>
          <div className="grid2">
            <div><label className="flabel">الاسم</label><input className="finput" maxLength={40} value={t.name} onChange={e => setT(i, 'name', e.target.value)} placeholder="مثال: أحمد" /></div>
            <div><label className="flabel">التخصص (اختياري)</label><input className="finput" maxLength={40} value={t.role} onChange={e => setT(i, 'role', e.target.value)} placeholder="مثال: سوفتوير وشاشات" /></div>
          </div>
          <div className="grid2">
            <div><label className="flabel">رقم الاتصال</label><input className="finput" dir="ltr" style={{
            textAlign: 'left'
          }} value={t.phone} onChange={e => setT(i, 'phone', e.target.value)} placeholder="01012345678" /></div>
            <div><label className="flabel">رقم واتساب (لو مختلف)</label><input className="finput" dir="ltr" style={{
            textAlign: 'left'
          }} value={t.wa} onChange={e => setT(i, 'wa', e.target.value)} placeholder="سيبه فاضي لو نفس الرقم" /></div>
          </div>
          <div className="row" style={{
        justifyContent: 'space-between'
      }}>
            <label style={{
          fontSize: 14,
          display: 'flex',
          alignItems: 'center',
          gap: 8
        }}>
              <input type="checkbox" checked={t.on !== false} onChange={e => setT(i, 'on', e.target.checked)} /> يظهر للعميل
            </label>
            <button className="btn small danger" onClick={() => setTechs(techs.filter((_, j) => j !== i))}>مسح</button>
          </div>
        </div>)}
      <button className="btn ghost" onClick={() => setTechs([...techs, {
      ...EMPTY_TECH
    }])}>+ إضافة فني</button>

      {msg && <div className="okmsg">{msg}</div>}
      <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button>
    </div>;
}
