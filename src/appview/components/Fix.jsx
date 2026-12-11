import React, { useMemo, useState } from 'react';
import { submitRequest } from '../requests';
import { cleanText, checkLongText, LIMITS } from '../sanitize';
import Troubleshoot from './Troubleshoot';
import DeviceCheck from './DeviceCheck';
import { deviceCheckAvailable } from '../deviceCheck';
import { waLink, waDigits } from '../defaults';
import { Icon } from '../icons';
const FAULTS = ['شاشة مكسورة', 'بطارية ضعيفة', 'مشكلة شحن', 'كاميرا', 'سماعة أو ميكروفون', 'زر الباور', 'سوفت وير / بطء', 'مشكلة تانية'];
const PARTS = ['شاشة', 'بطارية', 'كونيكتور شحن', 'كاميرا خلفية', 'كاميرا أمامية', 'سماعة داخلية', 'غطاء خلفي'];
const STEPS = [{
  t: 'استلام الطلب',
  d: 'بنستلم طلبك ونتواصل معاك نأكد التفاصيل'
}, {
  t: 'فحص وتشخيص',
  d: 'الفني بيفحص الجهاز ويحدد المشكلة والتكلفة'
}, {
  t: 'الإصلاح',
  d: 'بعد موافقتك بنبدأ الإصلاح بقطع غيار مضمونة'
}, {
  t: 'جاهز للاستلام',
  d: 'بنكلمك تستلم جهازك، وضمان على الإصلاح'
}];
function statValue(v, fallback) {
  const s = String(v || '').trim();
  return s || fallback;
}
export default function Fix({
  settings,
  visitorId,
  name
}) {
  const [view, setView] = useState('menu');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [model, setModel] = useState('');
  const [fault, setFault] = useState(FAULTS[0]);
  const [desc, setDesc] = useState('');
  const [phone, setPhone] = useState('');
  const [part, setPart] = useState(PARTS[0]);
  const [pmodel, setPmodel] = useState('');
  const banner = settings.fixBannerOn !== false;
  const waMsg = settings.fixWaMsg || 'السلام عليكم، عندي استفسار عن صيانة موبايل';
  const wa = waLink(settings, waMsg);
  const stats = useMemo(() => [{
    v: statValue(settings.fixStat1v, '+2000'),
    l: statValue(settings.fixStat1l, 'جهاز اتصلح')
  }, {
    v: statValue(settings.fixStat2v, '90%'),
    l: statValue(settings.fixStat2l, 'إصلاح من أول مرة')
  }, {
    v: statValue(settings.fixStat3v, 'سنة'),
    l: statValue(settings.fixStat3l, 'ضمان على الإصلاح')
  }], [settings]);
  const submitOrder = async () => {
    if (!visitorId) return setErr('استنى ثانية وحاول تاني.');
    if (!model.trim()) return setErr('اكتب نوع الموبايل (مثال: iPhone 12)');
    if (phone.trim() && !/^01[0-9]{9}$/.test(phone.trim())) return setErr('رقم الواتساب لازم يكون 11 رقم يبدأ بـ 01');
    const lenErr = checkLongText(desc, LIMITS.notes);
    if (lenErr) return setErr(lenErr);
    setErr('');
    setBusy(true);
    try {
      const m = cleanText(model, LIMITS.model).replace(/\n/g, ' ');
      const d = cleanText(desc, LIMITS.notes);
      await submitRequest(visitorId, {
        type: 'طلب صيانة',
        name,
        phone: phone.trim(),
        details: `الجهاز: ${m}\nالمشكلة: ${fault}${d ? `\nتفاصيل: ${d}` : ''}`
      });
      setSent('طلب الصيانة وصل للمحل، وهنكلمك نأكد');
      setModel('');
      setDesc('');
      setPhone('');
      setView('menu');
      setTimeout(() => setSent(''), 5000);
    } catch (e) {
      setErr(e.arabic || 'حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.');
    }
    setBusy(false);
  };
  const submitPrice = async () => {
    if (!visitorId) return setErr('استنى ثانية وحاول تاني.');
    if (!pmodel.trim()) return setErr('اكتب نوع الموبايل عشان نحدد السعر');
    setErr('');
    setBusy(true);
    try {
      await submitRequest(visitorId, {
        type: 'سؤال سعر',
        name,
        details: `القطعة: ${part}\nالجهاز: ${cleanText(pmodel, LIMITS.model).replace(/\n/g, ' ')}`
      });
      setSent('سؤال السعر وصل، وهنرد عليك بالسعر');
      setPmodel('');
      setView('menu');
      setTimeout(() => setSent(''), 5000);
    } catch (e) {
      setErr(e.arabic || 'حصل خطأ في الإرسال. حاول تاني.');
    }
    setBusy(false);
  };
  if (view === 'solve') {
    return <Troubleshoot name={name} visitorId={visitorId} onBack={() => setView('menu')} />;
  }
  if (view === 'check') {
    return <DeviceCheck settings={settings} name={name} onBack={() => setView('menu')} />;
  }
  if (view === 'order') {
    return <>
        <div className="phead"><button className="backbtn" onClick={() => setView('menu')}>→</button><h3>اطلب صيانة</h3></div>
        <div className="form">
          <div>
            <div className="flabel">نوع الموبايل</div>
            <input className="finput" maxLength={LIMITS.model} placeholder="مثال: iPhone 12 / Samsung A52" value={model} onChange={e => setModel(e.target.value)} />
          </div>
          <div>
            <div className="flabel">المشكلة</div>
            <div className="chips wrap" style={{
            padding: 0
          }}>
              {FAULTS.map(f => <button key={f} className={`chip ${fault === f ? 'on' : ''}`} onClick={() => setFault(f)}>{f}</button>)}
            </div>
          </div>
          <div>
            <div className="flabel">تفاصيل <small>(اختياري)</small></div>
            <textarea className="finput" rows={3} placeholder="احكي المشكلة باختصار: امتى بدأت، وحصل إيه…" value={desc} onChange={e => setDesc(e.target.value)} />
          </div>
          <div>
            <div className="flabel">رقم الواتساب <small>(اختياري)</small></div>
            <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />
          </div>
          <div className="note"><span className="nic">!</span>بعد ما تبعت الطلب، الفني بيتواصل معاك ويقولك التكلفة قبل ما يبدأ أي شغل.</div>
          {err && <div className="errmsg">{err}</div>}
        </div>
        <button className="btn big" disabled={busy} onClick={submitOrder}>{busy ? 'بيتم الإرسال…' : 'ابعت طلب الصيانة'}</button>
      </>;
  }
  if (view === 'price') {
    return <>
        <div className="phead"><button className="backbtn" onClick={() => setView('menu')}>→</button><h3>اسأل عن سعر</h3></div>
        <div className="form">
          <div>
            <div className="flabel">القطعة</div>
            <div className="chips wrap" style={{
            padding: 0
          }}>
              {PARTS.map(p => <button key={p} className={`chip ${part === p ? 'on' : ''}`} onClick={() => setPart(p)}>{p}</button>)}
            </div>
          </div>
          <div>
            <div className="flabel">نوع الموبايل</div>
            <input className="finput" maxLength={LIMITS.model} placeholder="مثال: iPhone 11" value={pmodel} onChange={e => setPmodel(e.target.value)} />
          </div>
          <div className="note"><span className="nic">!</span>السعر بيختلف حسب الموديل وجودة القطعة. بنرد عليك بالسعر بالظبط على واتساب.</div>
          {err && <div className="errmsg">{err}</div>}
        </div>
        <button className="btn big" disabled={busy} onClick={submitPrice}>{busy ? 'بيتم الإرسال…' : 'ابعت سؤال السعر'}</button>
        {wa ? <a className="ghostbtn" style={{
        display: 'block',
        textAlign: 'center',
        margin: '10px 20px 20px',
        textDecoration: 'none'
      }} href={wa} target="_blank" rel="noopener noreferrer">
            أو اسأل على واتساب
          </a> : null}
      </>;
  }
  return <>
      <div className="phead"><div className="backbtn" style={{
        visibility: 'hidden'
      }}>‹</div><h3>صيانة</h3></div>

      {sent && <div className="okmsg">{sent} ✓</div>}

      {banner && <div className="fixbanner">
          {settings.fixTag ? <span className="fbtag">{settings.fixTag}</span> : null}
          <h3>{settings.fixTitle || 'عندك مشكلة في موبايلك؟'}</h3>
          <div className="fbstats">
            {stats.map((s, i) => <div key={i} className="fbs">
                <b>{s.v}</b>
                <span>{s.l}</span>
              </div>)}
          </div>
          {settings.fixLine ? <p className="fbline">{settings.fixLine}</p> : null}
          {wa ? <a className="fbwa" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="contact" size={18} />اسأل على واتساب</a> : null}
        </div>}

      <div className="fixacts">
        <button className="fixact" onClick={() => {
        setErr('');
        setView('order');
      }}>
          <div className="faic" style={{
          background: '#0D94881F',
          color: '#0D9488'
        }}><Icon name="fix" size={26} /></div>
          <b>اطلب صيانة</b>
          <span>ابعت مشكلة جهازك والفني هيتواصل معاك</span>
        </button>
        <button className="fixact" onClick={() => {
        setErr('');
        setView('price');
      }}>
          <div className="faic" style={{
          background: '#2563EB1F',
          color: '#2563EB'
        }}><Icon name="tag" size={26} /></div>
          <b>اسأل عن سعر</b>
          <span>سعر شاشة أو بطارية أو أي قطعة</span>
        </button>
      </div>

      <div className="sect"><h4>خطوات الصيانة</h4></div>
      <div className="steps">
        {STEPS.map((s, i) => <div key={s.t} className="step">
            <div className="snum">{i + 1}</div>
            <div><b>{s.t}</b><span>{s.d}</span></div>
          </div>)}
      </div>

      {wa ? <a className="btn big" style={{
      display: 'flex',
      textDecoration: 'none',
      background: '#1FA855',
      boxShadow: '0 10px 22px rgba(31,168,85,.25)'
    }} href={wa} target="_blank" rel="noopener noreferrer">
          <Icon name="contact" size={18} style={{
        marginLeft: 6
      }} />تابع مع الفني على واتساب
        </a> : null}
      {deviceCheckAvailable() ? <button className="dcentry" onClick={() => setView('check')} style={{
      borderColor: 'var(--line2)'
    }}>
          <span className="dcring"><i /><i /><i /></span>
          <span className="dctxt">
            <b>فحص جهازك</b>
            <small>اعرف مين بياكل النت، وحالة البطارية والرام والتخزين — لو حبيت</small>
          </span>
          <span className="dcgo">‹</span>
        </button> : null}

      <button className="dcentry" onClick={() => setView('solve')}>
        <span style={{
        width: 58,
        height: 58,
        borderRadius: 18,
        background: '#0F1419',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 'none',
        color: '#fff'
      }}>
            <Icon name="bolt" size={24} />
          </span>
        <span className="dctxt">
          <b>حل مشكلة</b>
          <small>جرّب تحلها بنفسك في دقيقة — ولو ماحلّتش، ابعتلنا العطل</small>
        </span>
        <span className="dcgo">‹</span>
      </button>
      <div style={{
      height: 20
    }} />
    </>;
}
