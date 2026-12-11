import React, { useMemo, useState } from 'react';
import { useNodeReady } from '../hooks';
import { submitRequest } from '../requests';
const stepLines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const card = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: 'calc(100% - 40px)',
  margin: '0 20px 10px',
  background: '#fff',
  border: '1px solid #E7E3DC',
  borderRadius: 14,
  padding: '13px 14px',
  textAlign: 'right',
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer'
};
export default function Troubleshoot({
  name,
  visitorId,
  onBack
}) {
  const [fixesRaw, fixesReady] = useNodeReady('fixes', null);
  const [view, setView] = useState('list');
  const [q, setQ] = useState('');
  const [cur, setCur] = useState(null);
  const [desc, setDesc] = useState('');
  const [phone, setPhone] = useState('');
  const [nm, setNm] = useState(name || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [kind, setKind] = useState('');
  const list = useMemo(() => {
    const all = Object.entries(fixesRaw || {}).map(([id, v]) => ({
      id,
      ...(v || {})
    })).filter(f => f && f.active !== false && f.title);
    all.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    const s = q.trim();
    return s ? all.filter(f => String(f.title).includes(s) || String(f.steps || '').includes(s)) : all;
  }, [fixesRaw, q]);
  const send = async () => {
    setErr('');
    if (String(desc).trim().length < 5) {
      setErr('اكتب المشكلة بكلامك الأول.');
      return;
    }
    if (String(nm).trim().length < 2) {
      setErr('اكتب اسمك.');
      return;
    }
    setBusy(true);
    try {
      const details = (cur ? cur.title + '\n' : '') + String(desc).trim();
      await submitRequest(visitorId, {
        type: 'حل مشكلة',
        name: nm,
        details,
        phone
      });
      setDone(cur ? cur.title : '');
      setKind('sent');
      setView('done');
      setDesc('');
    } catch (e) {
      setErr(e.arabic || 'حصل خطأ في الإرسال. حاول تاني.');
    }
    setBusy(false);
  };
  if (view === 'steps' && cur) {
    const steps = stepLines(cur.steps);
    return <>
        <div className="phead"><button className="backbtn" onClick={() => {
          setCur(null);
          setView('list');
        }}>→</button><h3>{cur.title}</h3></div>
        <div style={{
        padding: '4px 20px 0'
      }}>
          {steps.map((s, i) => <div key={i} style={{
          ...card,
          cursor: 'default',
          margin: '0 0 8px',
          width: '100%'
        }}>
              <span className="snum">{i + 1}</span>
              <span style={{
            fontSize: 14,
            lineHeight: 1.7
          }}>{s}</span>
            </div>)}
          {cur.warning ? <div className="note"><span className="nic">!</span>{cur.warning}</div> : null}
        </div>
        <div style={{
        display: 'flex',
        gap: 10,
        padding: '16px 20px 0'
      }}>
          <button className="btn" style={{
          flex: 1
        }} onClick={() => {
          setDone(cur.title);
          setKind('solved');
          setView('done');
        }}>اتحلت ✓</button>
          <button className="btn" style={{
          flex: 1,
          background: '#0F1419'
        }} onClick={() => {
          setDesc('');
          setErr('');
          setView('write');
        }}>لسه موجودة</button>
        </div>
        <div style={{
        height: 20
      }} />
      </>;
  }
  if (view === 'write') {
    return <>
        <div className="phead"><button className="backbtn" onClick={() => {
          setErr('');
          setView(cur ? 'steps' : 'list');
        }}>→</button><h3>اكتب العطل</h3></div>
        <div className="form">
          {cur ? <div>
              <div className="flabel">العطل اللي اخترته</div>
              <div className="finput" style={{
            background: '#F6F5F2'
          }}>{cur.title}</div>
            </div> : null}
          <div>
            <div className="flabel">وصف المشكلة</div>
            <textarea className="finput" rows={4} maxLength={600} placeholder="احكي المشكلة بكلامك: امتى بدأت، وحصل إيه…" value={desc} onChange={e => setDesc(e.target.value)} />
          </div>
          <div>
            <div className="flabel">الاسم</div>
            <input className="finput" maxLength={40} value={nm} onChange={e => setNm(e.target.value)} placeholder="اسمك" />
          </div>
          <div>
            <div className="flabel">رقم الواتساب <small>(اختياري)</small></div>
            <input className="finput" inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))} />
          </div>
          {err && <div className="errmsg">{err}</div>}
          <button className="btn" disabled={busy} onClick={send}>{busy ? 'بيتبعت…' : 'ابعت الطلب'}</button>
          <div className="note"><span className="nic">!</span>هنراجع الطلب وهنكلمك على الرقم اللي كتبته.</div>
        </div>
        <div style={{
        height: 20
      }} />
      </>;
  }
  if (view === 'done') {
    return <>
        <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>تم</h3></div>
        <div style={{
        textAlign: 'center',
        padding: '30px 24px'
      }}>
          <div style={{
          width: 68,
          height: 68,
          borderRadius: '50%',
          background: '#E6F4EC',
          color: '#0F7A45',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 30,
          margin: '0 auto 14px'
        }}>✓</div>
          <div style={{
          fontSize: 18,
          fontWeight: 700
        }}>{kind === 'solved' ? 'تمام' : 'تم إرسال العطل'}</div>
          <div style={{
          fontSize: 13,
          color: '#6B6F75',
          marginTop: 8,
          lineHeight: 1.8
        }}>
            {kind === 'solved' ? 'لو رجعت تاني، جرّب الخطوات من الأول.' : 'هنراجع الطلب وهنكلمك على الرقم اللي كتبته. تقدر تتابع الطلب من «حسابي».'}
          </div>
        </div>
        <button className="btn big" onClick={() => {
        setView('list');
        setCur(null);
        setDone('');
      }}>رجوع للصيانة</button>
        <div style={{
        height: 20
      }} />
      </>;
  }
  return <>
      <div className="phead"><button className="backbtn" onClick={onBack}>→</button><h3>حل مشكلة</h3></div>
      <div className="form" style={{
      paddingBottom: 4
    }}>
        <input className="finput" placeholder="دوّر على العطل (شحن، شاشة، صوت…)" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn" style={{
        margin: 0
      }} onClick={() => {
        setCur(null);
        setDesc('');
        setErr('');
        setView('write');
      }}>اكتب العطل بنفسك</button>
      </div>
      <div style={{
      padding: '12px 20px 4px',
      fontSize: 12.5,
      fontWeight: 700,
      color: '#6B6F75'
    }}>أعطال شائعة</div>
      {list.map(f => <button key={f.id} style={card} onClick={() => {
      setCur(f);
      setView('steps');
    }}>
          <span style={{
        flex: 1
      }}>
            <b style={{
          display: 'block',
          fontSize: 14.5
        }}>{f.title}</b>
            <small style={{
          color: '#6B6F75',
          fontSize: 11.5
        }}>{stepLines(f.steps).length} خطوات</small>
          </span>
          <span style={{
        color: '#9A9DA3'
      }}>‹</span>
        </button>)}
      {list.length === 0 ? <div style={{
      padding: '10px 20px',
      color: '#6B6F75',
      fontSize: 13
    }}>
          {fixesReady ? 'مفيش أعطال في القايمة دلوقتي — اكتب عطلك وهنبعتلك.' : 'بنحمّل الأعطال…'}
        </div> : null}
      <div style={{
      height: 20
    }} />
    </>;
}
