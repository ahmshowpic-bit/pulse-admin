import React, { useEffect, useMemo, useState } from 'react';
import { submitRequest } from '../requests';
import { cleanText, cleanDigits } from '../sanitize';
import { NETWORKS, AMOUNTS, PAY_METHODS, TRANSFER_TEMPLATES, DEFAULT_CODES, telLink, fixDbCodes, fillCode, codeParams, networksFrom } from '../defaults';
import { Icon, IconTile } from '../icons';

function sendRequest(visitorId, name, type, details) {
  return submitRequest(visitorId, { type, name, details });
}

/* ─── نموذج شحن رصيد ─── */
function TopUp({ visitorId, name, settings, onBack, onDone }) {
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState(50);
  const [other, setOther] = useState(false);
  const [custom, setCustom] = useState('');
  const [pay, setPay] = useState('wallet');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!/^01[0-9]{9}$/.test(phone.trim())) return setErr('اكتب رقم الموبايل اللي هيتشحن (11 رقم يبدأ بـ 01)');
    const finalAmount = other ? parseInt(custom, 10) : amount;
    if (!finalAmount || finalAmount < 1 || finalAmount > 5000) return setErr('اكتب مبلغ صحيح من 1 لحد 5000 جنيه');
    setErr(''); setBusy(true);
    try {
      const payTitle = PAY_METHODS.find((m) => m.id === pay)?.title || pay;
      await sendRequest(visitorId, name, 'شحن رصيد',
        `الشبكة: ${network}\nالرقم: ${phone.trim()}\nالمبلغ: ${finalAmount} ج.م\nطريقة الدفع: ${payTitle}`);
      onDone();
    } catch (e) { setErr(e.arabic || 'حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.'); }
    setBusy(false);
  };

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>شحن رصيد</h3></div>
      <div className="form">
        <div>
          <div className="flabel">الشبكة</div>
          <div className="chips" style={{ padding: 0 }}>
            {NETWORKS.map((n) => <button key={n} className={`chip ${network === n ? 'on' : ''}`} onClick={() => setNetwork(n)}>{n}</button>)}
          </div>
        </div>
        <div>
          <div className="flabel">رقم الموبايل اللي هيتشحن</div>
          <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />
        </div>
        <div>
          <div className="flabel">المبلغ</div>
          <div className="amts">
            {AMOUNTS.map((a) => <button key={a} className={`amt ${!other && amount === a ? 'on' : ''}`} onClick={() => { setOther(false); setAmount(a); }}>{a}</button>)}
            <button className={`amt ${other ? 'on' : ''}`} onClick={() => setOther(true)}>أخرى</button>
          </div>
          {other && (
            <input className="finput" style={{ marginTop: 10 }} inputMode="numeric" maxLength={4} placeholder="اكتب المبلغ بالجنيه" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ''))} />
          )}
        </div>
        <div>
          <div className="flabel">طريقة الدفع</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PAY_METHODS.map((m) => (
              <button key={m.id} className={`radio ${pay === m.id ? 'on' : ''}`} onClick={() => setPay(m.id)}>
                <span className="rdot" />
                <span><b>{m.title}</b><small>{m.desc}</small></span>
              </button>
            ))}
          </div>
        </div>
        {settings.walletNumber ? (
          <div className="note"><span className="nic">!</span>رقم محفظة المحل للتحويل: <span className="paynum">{settings.walletNumber}</span> — بعد التحويل ابعت الطلب وهيتنفذ فورًا.</div>
        ) : null}
        {err && <div className="errmsg">{err}</div>}
      </div>
      <button className="btn big" disabled={busy} onClick={submit}>{busy ? 'بيتم الإرسال…' : 'ابعت طلب الشحن'}</button>
    </>
  );
}

/* ─── نموذج تجديد باقة ─── */
function Renew({ visitorId, name, settings, onBack, onDone }) {
  const [network, setNetwork] = useState(NETWORKS[0]);
  const [phone, setPhone] = useState('');
  const [plan, setPlan] = useState('');
  const [pay, setPay] = useState('wallet');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!/^01[0-9]{9}$/.test(phone.trim())) return setErr('اكتب رقم الموبايل (11 رقم يبدأ بـ 01)');
    setErr(''); setBusy(true);
    try {
      const payTitle = PAY_METHODS.find((m) => m.id === pay)?.title || pay;
      await sendRequest(visitorId, name, 'تجديد باقة',
        `الشبكة: ${network}\nالرقم: ${phone.trim()}\nالباقة: ${plan.trim() || 'الباقة الشهرية الحالية'}\nطريقة الدفع: ${payTitle}`);
      onDone();
    } catch (e) { setErr(e.arabic || 'حصل خطأ في الإرسال. اتأكد من النت وحاول تاني.'); }
    setBusy(false);
  };

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>تجديد باقة</h3></div>
      <div className="form">
        <div>
          <div className="flabel">الشبكة</div>
          <div className="chips" style={{ padding: 0 }}>
            {NETWORKS.map((n) => <button key={n} className={`chip ${network === n ? 'on' : ''}`} onClick={() => setNetwork(n)}>{n}</button>)}
          </div>
        </div>
        <div>
          <div className="flabel">رقم الموبايل</div>
          <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />
        </div>
        <div>
          <div className="flabel">الباقة <small>(اختياري — لو سيبته فاضي هنجدد باقتك الحالية)</small></div>
          <input className="finput" maxLength={80} placeholder="مثال: باقة 20 جيجا الشهرية" value={plan} onChange={(e) => setPlan(e.target.value)} />
        </div>
        <div>
          <div className="flabel">طريقة الدفع</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PAY_METHODS.map((m) => (
              <button key={m.id} className={`radio ${pay === m.id ? 'on' : ''}`} onClick={() => setPay(m.id)}>
                <span className="rdot" />
                <span><b>{m.title}</b><small>{m.desc}</small></span>
              </button>
            ))}
          </div>
        </div>
        {err && <div className="errmsg">{err}</div>}
      </div>
      <button className="btn big" disabled={busy} onClick={submit}>{busy ? 'بيتم الإرسال…' : 'ابعت طلب التجديد'}</button>
    </>
  );
}

/* ─── الأكواد الجاهزة ─── */
const CASH_NOTE = 'الرقم السري بتكتبه إنت في شاشة الاتصال، التطبيق مبيسألش عنه ومبيخزنه.';

function copyText(t) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(() => {});
  } catch (e) { /* تجاهل */ }
  try {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
  } catch (e) { /* تجاهل */ }
  return Promise.resolve();
}

// بطاقات المحافظ: اتجربت على موبايل حقيقي (فودافون كاش واتصالات كاش)
function CashCards({ network }) {
  const [recv, setRecv] = useState('');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { setRecv(''); setAmt(''); setNote(''); }, [network]);
  if (network !== 'فودافون' && network !== 'اتصالات') return null;
  const vf = network === 'فودافون';
  const phoneOk = /^01[0-9]{9}$/.test(recv);
  const amtOk = parseInt(amt, 10) > 0;

  const dial = (code, copy) => {
    const go = () => { window.location.href = telLink(code); };
    if (copy) copyText(copy).then(go); else go();
  };

  return (
    <div className="cashbox">
      <div className="cashhead"><b>{vf ? 'فودافون كاش' : 'اتصالات كاش'}</b><span>اتجرب على موبايل حقيقي</span></div>

      <div className="cashrow">
        <h5>تحويل فلوس</h5>
        <div className="cashfields">
          <input className="finput" inputMode="numeric" maxLength={11} placeholder="رقم المستلم 01xxxxxxxxx" value={recv} onChange={(e) => setRecv(cleanDigits(e.target.value, 11))} />
          {vf ? <input className="finput" inputMode="numeric" maxLength={6} placeholder="المبلغ بالجنيه" value={amt} onChange={(e) => setAmt(cleanDigits(e.target.value, 6))} /> : null}
        </div>
        <button className="cashbtn" disabled={!phoneOk || (vf && !amtOk)} onClick={() => {
          if (vf) dial(`*9*7*${recv}*${parseInt(amt, 10)}#`);
          else { setNote(`اتنسخ رقم المستلم. في الاتصال اكتب الرقم السري ثم المبلغ وعلامة # وبعدها الصق الرقم لما يطلبه.`); dial('*777*1*', recv); }
        }}>📞 {vf ? 'افتح التحويل' : 'انسخ الرقم وافتح الاتصال'}</button>
        <p className="cashhint">{vf ? 'هيظهرلك تأكيد بالمبلغ واسم المستلم، وبعدها يطلب الرقم السري بتاعك.' : 'بعد الاتصال بيطلب رقم المستلم، وإنت لسه ناسخه.'} {CASH_NOTE}</p>
        {note ? <p className="cashnote">{note}</p> : null}
      </div>

      <div className="cashrow">
        <h5>رصيد المحفظة</h5>
        <button className="cashbtn" onClick={() => dial(vf ? '*9*7*' : '*777*4*')}>📞 افتح الاتصال</button>
        <p className="cashhint">الكود هيتفتح كامل ماعدا الرقم السري: اكتبه وبعده علامة # واتصل. {CASH_NOTE}</p>
      </div>
    </div>
  );
}

// كود فيه أقواس (رقم كارت / رقم / مبلغ): العميل يكتبهم هنا وبعدين نفتح الاتصال
function ParamRow({ c }) {
  const keys = codeParams(c.code);
  const [open, setOpen] = useState(false);
  const [vals, setVals] = useState({});
  const L = { card: 'رقم الكارت', number: 'رقم الموبايل', amount: 'المبلغ' };
  const final = fillCode(c.code, vals);
  return (
    <div className="crow col">
      <div className="crow-top">
        <div className="ct">
          <b>{c.label}</b>
          <span className="code">{c.code.replace(/\{card\}/g, '…').replace(/\{number\}/g, '…').replace(/\{amount\}/g, '…')}</span>
        </div>
        <button className="callbtn" onClick={() => setOpen(!open)}>{open ? '✕' : '📞'}</button>
      </div>
      {open ? (
        <div className="pfields">
          {keys.map((k) => (
            <input key={k} className="finput" inputMode="numeric" maxLength={k === 'card' ? 20 : k === 'number' ? 11 : 6} placeholder={L[k] || k}
              value={vals[k] || ''} onChange={(e) => setVals({ ...vals, [k]: cleanDigits(e.target.value, k === 'card' ? 20 : k === 'number' ? 11 : 6) })} />
          ))}
          <a className={`cashbtn ${final ? '' : 'off'}`} href={final ? telLink(final) : undefined} onClick={(e) => { if (!final) e.preventDefault(); }}>📞 افتح الاتصال</a>
        </div>
      ) : null}
    </div>
  );
}

function Codes({ codesData, settings, onBack }) {
  // الشركات: اللي الأدمن كتبه في اللوحة، ولو مفيش نرجع للأربعة المكتوبين في الكود
  const networks = useMemo(() => networksFrom(codesData), [codesData]);
  const [networkId, setNetworkId] = useState(null);
  const cur = networks.find((n) => n.id === networkId) || networks[0];
  const [shopAmt, setShopAmt] = useState('');

  const list = useMemo(() => {
    const fromDb = codesData && codesData[cur.id];
    const raw = fromDb ? Object.entries(fromDb).map(([id, v]) => ({ id, ...v })) : (DEFAULT_CODES[cur.name] || []).map((v, i) => ({ id: String(i), ...v }));
    return fixDbCodes(cur.name, raw);
  }, [codesData, cur.id, cur.name]);

  // قالب التحويل: اللي الأدمن حفظه في اللوحة أولًا، وبعدين الافتراضي
  const dbTemplate = codesData && codesData.transferTemplates && codesData.transferTemplates[cur.id];
  const template = dbTemplate || TRANSFER_TEMPLATES[cur.name] || '';
  const wallet = (settings.walletNumber || '').trim();
  const shopBase = wallet && template ? template.replace('{wallet}', wallet) : '';
  const needsAmt = shopBase.endsWith('*');
  const shopAmtN = parseInt(shopAmt, 10);
  const shopCode = needsAmt ? (shopAmtN > 0 ? `${shopBase}${shopAmtN}#` : '') : shopBase;

  return (
    <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>أكواد جاهزة</h3></div>
      <div className="greeting" style={{ paddingBottom: 10 }}>
        <p>اضغط على أي كود، يفتح الاتصال بالكود جاهز على طول</p>
      </div>

      <div className="chips" style={{ paddingTop: 0 }}>
        {networks.map((n) => <button key={n.id} className={`chip ${cur.id === n.id ? 'on' : ''}`} onClick={() => setNetworkId(n.id)}>{n.name}</button>)}
      </div>

      <CashCards network={cur.name} />

      {shopBase ? (
        <div className="shopcard col">
          <div className="shoprow">
            <div className="cic">💳</div>
            <div style={{ flex: 1 }}>
              <h5>حوّل للمحل</h5>
              <p>{needsAmt ? 'اكتب المبلغ واضغط اتصال' : 'رقم المحل جاهز، كمّل المبلغ واضغط اتصال'}</p>
              <span className="code">{shopCode || shopBase}</span>
            </div>
            <a className={`callbtn ${shopCode ? '' : 'off'}`} href={shopCode ? telLink(shopCode) : undefined} onClick={(e) => { if (!shopCode) e.preventDefault(); }}>📞</a>
          </div>
          {needsAmt ? <input className="finput" inputMode="numeric" maxLength={6} placeholder="المبلغ بالجنيه" value={shopAmt} onChange={(e) => setShopAmt(cleanDigits(e.target.value, 6))} /> : null}
        </div>
      ) : null}

      <div className="codescard">
        {list.map((c) => (
          codeParams(c.code).length ? <ParamRow key={c.id} c={c} /> : (
            <div key={c.id} className="crow">
              <div className="ct">
                <b>{c.label}</b>
                <span className="code">{c.code}</span>
              </div>
              <a className="callbtn" href={telLink(c.code)}>📞</a>
            </div>
          )
        ))}
      </div>
      <div style={{ height: 12 }} />
    </>
  );
}

/* ─── صفحة خدماتي ─── */
export default function Services({ visitorId, name, settings, codesData, goTab }) {
  const [view, setView] = useState('menu');
  const [sent, setSent] = useState('');

  const done = (what) => { setSent(what); setView('menu'); };

  if (view === 'topup') return <TopUp visitorId={visitorId} name={name} settings={settings} onBack={() => setView('menu')} onDone={() => done('طلب الشحن وصل للمحل')} />;
  if (view === 'renew') return <Renew visitorId={visitorId} name={name} settings={settings} onBack={() => setView('menu')} onDone={() => done('طلب التجديد وصل للمحل')} />;
  if (view === 'codes') return <Codes codesData={codesData} settings={settings} onBack={() => setView('menu')} />;

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>خدماتي</h3>
      </div>
      <div className="greeting" style={{ paddingBottom: 10 }}>
        <p>اطلب الخدمة من التطبيق، والمحل ينفذها في الحال</p>
      </div>

      {sent && <div className="okmsg">{sent} ✓</div>}

      <div className="svclist">
        <button className="svc" onClick={() => setView('topup')}>
          <IconTile name="topup" color="#7C3AED" size={48} icon={26} />
          <div className="grow">
            <h5>شحن رصيد</h5>
            <p>اشحن لأي شبكة: فودافون، أورانج، اتصالات، وي</p>
          </div>
          <span className="svcgo">اطلب</span>
        </button>

        <button className="svc" onClick={() => setView('renew')}>
          <IconTile name="renew" color="#2563EB" size={48} icon={26} />
          <div className="grow">
            <h5>تجديد باقة</h5>
            <p>جدّد باقتك الشهرية (نت أو مكالمات) من غير ما تروح الفرع</p>
          </div>
          <span className="svcgo">اطلب</span>
        </button>

        <button className="svc" onClick={() => setView('codes')}>
          <IconTile name="codes" color="#0D9488" size={48} icon={26} />
          <div className="grow">
            <h5>أكواد جاهزة</h5>
            <p>استعلام عن الرصيد، رصيد المحفظة، وتحويل لكل الشبكات</p>
          </div>
          <span className="svcgo">افتح</span>
        </button>

        {goTab ? (
          <button className="svc" onClick={() => goTab('acc')}>
            <IconTile name="shield" color="#DB2777" size={48} icon={26} />
            <div className="grow">
              <h5>جراب أو اسكرينة</h5>
              <p>قولنا على موديل موبايلك وهنجهزلك اللي يعجبك</p>
            </div>
            <span className="svcgo">اسأل</span>
          </button>
        ) : null}
      </div>

      <div className="sect" style={{ paddingTop: 8 }}><h4>طريقة الدفع</h4></div>
      <div className="paycard">
        {PAY_METHODS.map((m) => (
          <div key={m.id} className="payrow">
            <div className="pic">{m.id === 'cash' ? '💵' : m.id === 'wallet' ? '👛' : '⚡'}</div>
            <div>
              <b>{m.title}</b>
              <span>{m.desc}</span>
            </div>
          </div>
        ))}
        {settings.walletNumber ? (
          <div className="payrow">
            <div className="pic">📞</div>
            <div><b>رقم محفظة المحل</b><span className="paynum">{settings.walletNumber}</span></div>
          </div>
        ) : null}
      </div>

      <div className="form" style={{ paddingTop: 12, paddingBottom: 130 }}>
        <div className="note">
          <span className="nic">!</span>
          بعد ما تحول الفلوس، اكتب في تفاصيل الطلب إنك حولت واسمك والرقم اللي حولت منه، وابعت صورة التحويل للمحل على واتساب، والمحل هينفذ طلبك على طول. مش محتاج تسجل.
        </div>
      </div>
    </>
  );
}
