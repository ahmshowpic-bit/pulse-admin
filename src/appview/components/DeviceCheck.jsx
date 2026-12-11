import React, { useCallback, useEffect, useRef, useState } from 'react';
import { waLink } from '../defaults';
import { cleanText } from '../sanitize';
import { dcInfo, dcUsage, dcUsageAccess, dcOpenUsageAccess, dcOpenAppSettings, speedTest, fmtBytes, gb1, analyze, buildReport, HEALTH } from '../deviceCheck';
const COLORS = ['#D64F0A', '#2563EB', '#0D9488', '#7C3AED', '#DB2777', '#B45309', '#0F766E', '#4F46E5'];
const colorOf = s => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i) >>> 0;
  return COLORS[h % COLORS.length];
};
const reduced = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
};
function useCount(target, ms = 1100, run = true) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return undefined;
    if (reduced()) {
      setV(target);
      return undefined;
    }
    let raf;
    const t0 = performance.now();
    const tick = t => {
      const k = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, run]);
  return v;
}
function Ring({
  pct,
  size = 120,
  stroke = 10,
  color = '#D64F0A',
  track = 'rgba(0,0,0,.08)',
  children
}) {
  const r = (size - stroke) / 2;
  const L = 2 * Math.PI * r;
  return <div className="dcring2" style={{
    width: size,
    height: size
  }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - Math.max(0, Math.min(1, pct)))} style={{
          transition: 'stroke-dashoffset .5s ease-out'
        }} />
        </g>
      </svg>
      <div className="dcring2c">{children}</div>
    </div>;
}
function AppIcon({
  r
}) {
  if (r.icon) return <img className="dcai" alt="" src={`data:image/png;base64,${r.icon}`} />;
  return <span className="dcai let" style={{
    background: colorOf(r.pkg || r.label)
  }}>{(r.label || '?').slice(0, 1)}</span>;
}
function ScanScreen({
  pct,
  label,
  steps
}) {
  return <div className="dcfull">
      <div className="dcglow" />
      <div className="dcfull-in">
        <h2>بنفحص موبايلك</h2>
        <p className="dcsub">{label}</p>
        <div className="radar">
          <i className="rg r1" /><i className="rg r2" /><i className="rg r3" /><i className="rg r4" />
          <i className="rl h" /><i className="rl v" />
          <i className="wave w1" /><i className="wave w2" /><i className="wave w3" />
          <div className="sweep" />
          <i className="blip b1" /><i className="blip b2" /><i className="blip b3" /><i className="blip b4" /><i className="blip b5" />
          <div className="rcenter"><b>{Math.round(pct * 100)}%</b><span>اكتمل الفحص</span></div>
        </div>
        <div className="dcsteps">
          {steps.map(s => <div key={s.t} className={`dcstep ${s.done ? 'done' : ''}`}><span className="tick">{s.done ? '✓' : ''}</span>{s.t}</div>)}
        </div>
      </div>
    </div>;
}
function ProcessScreen({
  prog
}) {
  const steps = ['ترتيب التطبيقات حسب الاستهلاك', 'رصد التشغيل في الخلفية', 'تجهيز النصايح والتقرير'];
  const p = (a, b) => Math.max(0, Math.min(1, (prog - a) / (b - a)));
  return <div className="dcfull">
      <div className="dcglow" />
      <div className="dcfull-in">
        <h2>بنجهز التقرير</h2>
        <p className="dcsub">بنرتب التطبيقات حسب استهلاك النت</p>
        <div className="prings">
          <svg viewBox="-110 -110 220 220" width="250" height="250">
            <g transform="rotate(-90)">
              {[[96, '#F2781E', p(0.0, 0.9)], [74, '#FFC857', p(0.1, 0.8)], [52, '#ffffff', p(0.2, 0.7)]].map(([r, c, v]) => {
              const L = 2 * Math.PI * r;
              return <g key={r}><circle r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="14" /><circle r={r} fill="none" stroke={c} strokeWidth="14" strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - v)} /></g>;
            })}
            </g>
          </svg>
          <div className="pct"><b>{Math.round(p(0, 0.9) * 100)}%</b></div>
        </div>
        <div className="pglass">
          {steps.map((s, i) => <div key={s} className="glassrow" style={{
          opacity: prog > i * 0.25 ? 1 : 0.35,
          transform: `translateX(${prog > i * 0.25 ? 0 : 24}px)`
        }}>
              <span>{s}</span><span className={`gtick ${prog > 0.35 + i * 0.22 ? 'on' : ''}`}>✓</span>
            </div>)}
        </div>
      </div>
    </div>;
}
export default function DeviceCheck({
  settings,
  name,
  onBack
}) {
  const [stage, setStage] = useState('intro');
  const [info, setInfo] = useState(null);
  const [usage, setUsage] = useState(null);
  const [speed, setSpeed] = useState(null);
  const [access, setAccess] = useState(null);
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState({
    info: false,
    speed: false,
    usage: false
  });
  const [prog, setProg] = useState(0);
  const [tab, setTab] = useState('mobile');
  const [msg, setMsg] = useState('');
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
  }, []);
  const checkAccess = useCallback(() => {
    dcUsageAccess().then(r => alive.current && setAccess(!!r.granted)).catch(() => alive.current && setAccess(false));
  }, []);
  useEffect(() => {
    checkAccess();
    dcInfo().then(i => alive.current && setInfo(i)).catch(() => {});
    const onVis = () => {
      if (document.visibilityState === 'visible') checkAccess();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [checkAccess]);
  const start = async () => {
    setStage('scan');
    setPct(0);
    setDone({
      info: false,
      speed: false,
      usage: false
    });
    const t0 = Date.now();
    const finished = {
      info: false,
      speed: false,
      usage: false
    };
    const mark = k => {
      finished[k] = true;
      setDone({
        ...finished
      });
    };
    const net = info && info.network && info.network.type;
    const bytes = net === 'wifi' ? 4000000 : 1500000;
    const pI = dcInfo().then(i => {
      if (alive.current) setInfo(i);
    }).catch(() => {}).then(() => mark('info'));
    const pU = dcUsage(7).then(u => {
      if (alive.current) setUsage(u);
    }).catch(() => {
      if (alive.current) setUsage({
        granted: false
      });
    }).then(() => mark('usage'));
    const pS = speedTest(bytes).then(s => {
      if (alive.current) setSpeed(s);
    }).then(() => mark('speed'));
    const timer = setInterval(() => {
      if (!alive.current) {
        clearInterval(timer);
        return;
      }
      const t = (Date.now() - t0) / 4500;
      const doneFrac = (Number(finished.info) + Number(finished.usage) + Number(finished.speed)) / 3;
      setPct(Math.min(1, t, 0.15 + doneFrac * 0.85));
    }, 90);
    await Promise.all([pI, pU, pS]);
    await new Promise(r => setTimeout(r, Math.max(0, 4500 - (Date.now() - t0))));
    clearInterval(timer);
    if (!alive.current) return;
    setPct(1);
    setStage('process');
    setProg(0);
    const p0 = Date.now();
    await new Promise(res => {
      const iv = setInterval(() => {
        if (!alive.current) {
          clearInterval(iv);
          res();
          return;
        }
        const k = Math.min(1, (Date.now() - p0) / 2400);
        setProg(k);
        if (k >= 1) {
          clearInterval(iv);
          res();
        }
      }, 60);
    });
    if (!alive.current) return;
    setStage('result');
  };
  if (stage === 'scan') {
    const label = !done.info ? 'بنقرا البطارية والرام والتخزين...' : !done.speed ? 'بنقيس سرعة النت...' : 'بنجمع استهلاك التطبيقات...';
    return <ScanScreen pct={pct} label={label} steps={[{
      t: 'البطارية والرام والتخزين',
      done: done.info
    }, {
      t: 'سرعة النت',
      done: done.speed
    }, {
      t: 'استهلاك التطبيقات',
      done: done.usage
    }]} />;
  }
  if (stage === 'process') return <ProcessScreen prog={prog} />;
  if (stage === 'result') {
    return <Result {...{
      info,
      usage,
      speed,
      tab,
      setTab,
      settings,
      name,
      onBack,
      again: () => setStage('intro'),
      msg,
      setMsg
    }} />;
  }
  const net = info && info.network && info.network.type;
  return <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>فحص جهازك</h3></div>
      <div className="dchero">
        <i className="c1" /><i className="c2" />
        <h3>افحص موبايلك بنفسك</h3>
        <p>اعرف أنهي تطبيقات بتاكل النت (آخر 7 أيام) وأيهم بيستهلك وهو مقفول، مع حالة البطارية والرام والتخزين وسرعة النت.</p>
        <button className="dcstart" onClick={start} disabled={access === null}>ابدأ الفحص</button>
      </div>
      {access === false ? <div className="dcnote">
          <b>محتاجين إذن واحد مرة واحدة</b>
          <p>عشان نعرض استهلاك النت لكل تطبيق، أندرويد بيطلب تفعيل "الوصول لبيانات الاستخدام" للتطبيق. هيفتحلك صفحة الإعدادات: دوس على "المتخصص" وفعّل الزر، وارجع هنا. التطبيق بيقرأ أرقام الاستهلاك بس، ومبيشوفش محتوى أي حاجة.</p>
          <button className="dcperm" onClick={() => dcOpenUsageAccess().catch(() => {})}>افتح إعدادات الإذن</button>
        </div> : null}
      {net === 'mobile' ? <div className="dcnote soft"><p>إنت على بيانات الموبايل: قياس السرعة بيستهلك حوالي 1.5 ميجا.</p></div> : null}
      <div className="dcfeat">
        {[['📊', 'ترتيب التطبيقات حسب استهلاك النت'], ['🌙', 'تنبيه للتطبيقات اللي بتستهلك في الخلفية'], ['🔋', 'البطارية والرام والتخزين'], ['⚡', 'سرعة النت'], ['📤', 'تقرير تبعته للمحل بضغطة']].map(([i, t]) => <div className="dcf" key={t}><span>{i}</span>{t}</div>)}
      </div>
      <div style={{
      height: 20
    }} />
    </>;
}
function Result({
  info,
  usage,
  speed,
  tab,
  setTab,
  settings,
  name,
  onBack,
  again,
  msg,
  setMsg
}) {
  const granted = usage && usage.granted;
  const rows = granted && usage[tab] || [];
  const sumRows = list => (list || []).reduce((t, r) => t + (Number(r.total) || 0), 0);
  const rawTotal = tab === 'wifi' ? usage.totalWifi : usage.totalMobile;
  const total = granted ? Number.isFinite(rawTotal) ? rawTotal : sumRows(rows) : 0;
  const a = analyze(info, usage, speed, tab);
  const bat = info && info.battery || {};
  const ram = info && info.ram || {};
  const sto = info && info.storage || {};
  const net = info && info.network || {};
  const totalGb = useCount(total / 1073741824, 1200);
  const score = useCount(a.score, 1100);
  const maxRow = rows.length ? rows[0].total : 1;
  const hh = HEALTH[bat.health] || HEALTH[1];
  const ramUsed = ram.total ? 1 - ram.avail / ram.total : 0;
  const stoUsed = sto.total ? 1 - sto.free / sto.total : 0;
  const shopName = settings.storeName || 'المتخصص Store';
  const reportText = () => buildReport({
    name: cleanText(name, 40),
    info,
    usage: granted ? usage : null,
    speed,
    tab,
    shopName
  });
  const toShop = waLink(settings, reportText());
  const share = async () => {
    const text = reportText();
    try {
      if (navigator.share) {
        await navigator.share({
          text
        });
        return;
      }
    } catch (e) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setMsg('اتنسخ التقرير');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {}
  };
  const tipFor = h => {
    const nm = h.label;
    if (h.bgHeavy) return `${nm} استهلك ${fmtBytes(h.bg)} وهو مقفول. من إعدادات التطبيق قفّل "بيانات الخلفية" توفر نت.`;
    return `${nm} أكتر تطبيقات استهلاكًا (${fmtBytes(h.total)}). لو مش بتحتاجه طول الوقت قلل استخدامه أو قفّل بياناته في الخلفية.`;
  };
  return <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>نتيجة الفحص</h3></div>

      <div className="dcsum">
        <Ring pct={score / 100} size={104} stroke={9} color={a.score >= 80 ? '#1FA855' : a.score >= 60 ? '#D97706' : '#DC2626'}>
          <b>{Math.round(score)}</b><small>من 100</small>
        </Ring>
        <div className="dcsumt">
          <b>{a.label}</b>
          {a.issues.length ? <span>{a.issues.slice(0, 3).join(' · ')}</span> : <span>مفيش ملاحظات</span>}
        </div>
      </div>

      <div className="sect"><h4>استهلاك النت (آخر 7 أيام)</h4></div>
      {granted ? <>
          <div className="dctabs">
            <button className={tab === 'mobile' ? 'on' : ''} onClick={() => setTab('mobile')}>بيانات الموبايل</button>
            <button className={tab === 'wifi' ? 'on' : ''} onClick={() => setTab('wifi')}>واي فاي</button>
          </div>
          <div className="dctotal"><b>{totalGb.toFixed(1)}</b><span>جيجا</span><small>الإجمالي في {usage.days || 7} أيام</small></div>
          <div className="dcrows">
            {rows.length === 0 ? <div className="dcempty">مفيش استهلاك مسجل هنا.</div> : null}
            {rows.slice(0, 8).map((r, i) => {
          const bgBig = r.hasSplit && r.bg >= 20 * 1048576 && r.bg / (r.total || 1) >= 0.15;
          return <div className="dcrow" key={r.pkg} style={{
            animationDelay: `${i * 70}ms`
          }}>
                  <AppIcon r={r} />
                  <div className="dcrm">
                    <div className="dcrt"><b>{r.label}</b><span>{fmtBytes(r.total)}</span></div>
                    <div className="dcbar"><i style={{
                  width: `${Math.max(3, r.total / maxRow * 100)}%`
                }} /></div>
                    {bgBig ? <em className="dcbg">يستهلك في الخلفية {fmtBytes(r.bg)}</em> : null}
                  </div>
                </div>;
        })}
          </div>
          {a.heavy.slice(0, 3).map(h => <div className="dctip" key={h.pkg}>
              <div className="dctip-h">نصيحة · {h.label}</div>
              <p>{tipFor(h)}</p>
              <button onClick={() => dcOpenAppSettings(h.pkg).catch(() => {})}>افتح إعدادات التطبيق</button>
            </div>)}
        </> : <div className="dcnote">
          <b>استهلاك التطبيقات محتاج إذن</b>
          <p>فعّل "الوصول لبيانات الاستخدام" للتطبيق من إعدادات أندرويد (مرة واحدة)، وبعدها ابدأ الفحص تاني.</p>
          <button className="dcperm" onClick={() => dcOpenUsageAccess().catch(() => {})}>افتح إعدادات الإذن</button>
        </div>}

      <div className="sect"><h4>حالة الجهاز</h4></div>
      <div className="dcgrid">
        <div className="dccard">
          <span className="dct">البطارية</span>
          <b>{bat.level >= 0 ? `${bat.level}%` : '-'}</b>
          <small>{bat.tempC > 0 ? `${Math.round(bat.tempC)}° · ` : ''}<em className={`hv ${hh[1]}`}>{hh[0]}</em>{bat.plugged ? ' · بتشحن' : ''}</small>
        </div>
        <div className="dccard">
          <span className="dct">الشبكة</span>
          <b>{net.type === 'wifi' ? 'واي فاي' : net.type === 'mobile' ? 'موبايل' : net.type === 'ethernet' ? 'كابل' : 'مفيش نت'}</b>
          <small>{speed && speed.ok ? `${speed.mbps} ميجابت · ${speed.ping} مللي` : 'تعذر قياس السرعة'}</small>
        </div>
        <div className="dccard wide">
          <span className="dct">الرام</span>
          <div className="dcbar"><i style={{
            width: `${ramUsed * 100}%`
          }} /></div>
          <small>{ram.total ? `${gb1(ram.total - ram.avail)} من ${gb1(ram.total)} جيجا مستخدمة` : '-'}</small>
        </div>
        <div className="dccard wide">
          <span className="dct">التخزين</span>
          <div className="dcbar"><i style={{
            width: `${stoUsed * 100}%`
          }} /></div>
          <small>{sto.total ? `${gb1(sto.total - sto.free)} من ${gb1(sto.total)} جيجا مستخدمة` : '-'}</small>
        </div>
      </div>

      <div className="dcacts">
        {toShop ? <a className="dcsend" href={toShop} target="_blank" rel="noopener noreferrer">ابعت التقرير للمحل على واتساب</a> : null}
        <div className="dcacts2">
          <button className="dcsec" onClick={share}>مشاركة التقرير</button>
          <button className="dcsec" onClick={again}>افحص تاني</button>
        </div>
        {msg ? <div className="okmsg" style={{
        marginTop: 8
      }}>{msg}</div> : null}
        <p className="dcfoot">الأرقام مأخوذة من أندرويد نفسه. التقرير بيتبعت للمحل بس لما تدوس على الزر.</p>
      </div>
      <div style={{
      height: 20
    }} />
    </>;
}
