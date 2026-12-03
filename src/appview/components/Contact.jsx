import React, { useState } from 'react';
import { submitRequest } from '../requests';
import { cleanText, checkLongText, LIMITS } from '../sanitize';
import { SHOP_STATUS, waLink, callLink, technicianList, techWaLink } from '../defaults';
import { IconTile } from '../icons';

export default function Contact({ visitorId, name, settings }) {
  const st = SHOP_STATUS[settings.shopStatus] || SHOP_STATUS.open;
  const wa = waLink(settings, name ? `أهلاً، أنا ${name}` : 'أهلاً، عندي استفسار');
  const tel = callLink(settings);
  const msgOn = settings.contactMsg !== false;
  const techs = technicianList(settings);

  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!visitorId) return setErr('استنى ثانية وحاول تاني.');
    if (!msg.trim()) return;
    const lenErr = checkLongText(msg, LIMITS.message);
    if (lenErr) return setErr(lenErr);
    setErr(''); setBusy(true);
    try {
      await submitRequest(visitorId, { type: 'رسالة', name, details: cleanText(msg, LIMITS.message) });
      setMsg(''); setSent(true);
      setTimeout(() => setSent(false), 4000);
    } catch (e) { setErr(e.arabic || 'حصل خطأ في الإرسال. حاول تاني.'); }
    setBusy(false);
  };

  return (
    <>
      <div className="phead"><div className="backbtn" style={{ visibility: 'hidden' }}>‹</div><h3>تواصل معنا</h3></div>

      <div className="statuscard" style={{ background: st.bg, color: st.fg }}>
        <div className="strow">
          <span className="stdot" style={{ background: st.dot }} />
          <b>{st.label}</b>
        </div>
        <p>{settings.statusNote || st.sub}</p>
      </div>

      <div className="contactacts">
        {wa ? (
          <a className="cact" href={wa} target="_blank" rel="noopener noreferrer">
            <IconTile name="contact" color="#1FA855" size={52} icon={26} />
            <b>واتساب</b>
            <span>أسرع رد</span>
          </a>
        ) : null}
        {tel ? (
          <a className="cact" href={tel}>
            <IconTile name="phone" color="#2563EB" size={52} icon={26} />
            <b>اتصال</b>
            <span>{settings.callNumber || settings.whatsappNumber}</span>
          </a>
        ) : null}
      </div>

      {techs.length ? (
        <>
          <div className="sect"><h4>الفنيين</h4></div>
          <div className="techlist">
            {techs.map((t, i) => {
              const w = techWaLink(t, name ? `أهلاً يا ${t.name}، أنا ${name}` : `أهلاً يا ${t.name}`);
              return (
                <div className="tech" key={i}>
                  <div className="tav">{t.name.slice(0, 1)}</div>
                  <div className="tinfo"><b>{t.name}</b>{t.role ? <span>{t.role}</span> : null}</div>
                  {t.phone.length >= 8 ? <a className="tbtn call" href={`tel:${t.phone}`} aria-label="اتصال">📞</a> : null}
                  {w ? <a className="tbtn wa" href={w} target="_blank" rel="noopener noreferrer" aria-label="واتساب">💬</a> : null}
                </div>
              );
            })}
          </div>
        </>
      ) : null}

      {msgOn ? (
        <>
          <div className="sect"><h4>ابعت رسالة</h4></div>
          <div className="form" style={{ paddingTop: 4 }}>
            <div>
              <div className="flabel">رسالتك</div>
              <textarea className="finput" rows={5} maxLength={LIMITS.message} placeholder="عايز تسأل عن حاجة؟ موبايل معين؟ خدمة؟" value={msg} onChange={(e) => setMsg(e.target.value)} />
            </div>
            {sent && <div className="okmsg">وصلت رسالتك للمحل ✓</div>}
            {err && <div className="errmsg">{err}</div>}
          </div>
          <button className="btn big" disabled={busy || !msg.trim()} onClick={submit}>{busy ? 'بيتم الإرسال…' : 'إرسال'}</button>
        </>
      ) : (
        <div className="note" style={{ margin: '16px 20px' }}><span className="nic">!</span>الرسائل مقفولة دلوقتي، كلمنا على واتساب أو اتصل بينا.</div>
      )}
      <div style={{ height: 16 }} />
    </>
  );
}
