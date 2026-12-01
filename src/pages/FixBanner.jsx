import React, { useEffect, useState } from 'react';
import { db, ref, update } from '../firebase';
import { useNode } from '../hooks';
import { DEFAULT_SETTINGS } from '../defaults';

// بانر صفحة الصيانة في التطبيق: كل النصوص والأرقام هنا قابلة للتعديل
// (الأرقام الافتراضية أمثلة، غيّرها لأرقام محلك الحقيقية)
export default function FixBanner() {
  const raw = useNode('settings', null);
  const [f, setF] = useState(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (raw && !loaded) { setF({ ...DEFAULT_SETTINGS, ...raw }); setLoaded(true); } }, [raw, loaded]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setBusy(true);
    try {
      const keys = ['fixBannerOn', 'fixTag', 'fixTitle', 'fixStat1v', 'fixStat1l', 'fixStat2v', 'fixStat2l', 'fixStat3v', 'fixStat3l', 'fixLine', 'fixWaMsg'];
      const patch = {}; keys.forEach((k) => { patch[k] = f[k] === undefined ? '' : f[k]; });
      await update(ref(db, 'settings'), patch);
      setMsg('اتحفظ ✓ والتطبيق هيتحدث لوحده'); setTimeout(() => setMsg(''), 3500);
    } catch (e) { setMsg('الحفظ ما تمش'); }
    setBusy(false);
  };

  return (
    <div className="formcard">
      <h3>بانر صفحة الصيانة</h3>
      <div className="hint">الأرقام اللي في الخانات دي أمثلة مبدئية. غيّرها لأرقام محلك الحقيقية قبل ما تعتمد عليها، لأن العميل بيشوفها زي ما هي.</div>
      <label style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={f.fixBannerOn !== false} onChange={(e) => setF({ ...f, fixBannerOn: e.target.checked })} />
        إظهار البانر في صفحة الصيانة
      </label>
      <div className="grid2">
        <div><label className="flabel">الشارة الصغيرة</label><input className="finput" value={f.fixTag || ''} onChange={set('fixTag')} /></div>
        <div><label className="flabel">العنوان</label><input className="finput" value={f.fixTitle || ''} onChange={set('fixTitle')} /></div>
      </div>
      {[1, 2, 3].map((n) => (
        <div key={n} className="grid2">
          <div><label className="flabel">رقم {n} (مثال: +2000)</label><input className="finput" value={f[`fixStat${n}v`] || ''} onChange={set(`fixStat${n}v`)} /></div>
          <div><label className="flabel">وصف الرقم {n}</label><input className="finput" value={f[`fixStat${n}l`] || ''} onChange={set(`fixStat${n}l`)} /></div>
        </div>
      ))}
      <div><label className="flabel">سطر تحت الأرقام</label><input className="finput" value={f.fixLine || ''} onChange={set('fixLine')} /></div>
      <div><label className="flabel">رسالة واتساب الجاهزة للصيانة</label><input className="finput" value={f.fixWaMsg || ''} onChange={set('fixWaMsg')} /></div>
      {msg && <div className="okmsg">{msg}</div>}
      <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ البانر'}</button>
    </div>
  );
}
