import React, { useEffect, useState } from 'react';
import { db, ref, update, set, remove } from '../firebase';
import { getSign } from '../lib/upload';
import { useNode } from '../hooks';
import { DEFAULT_SETTINGS } from '../defaults';

const FIELDS = [
  { key: 'storeName', label: 'اسم المتجر', hint: 'بيظهر في التطبيق كله' },
  { key: 'welcome', label: 'رسالة الترحيب', hint: 'سطر الترحيب تحت اسم العميل في الرئيسية' },
  { key: 'heroBadge', label: 'شارة العرض الكبير', hint: 'الكلمة الصغيرة فوق العرض في أول الصفحة (لو مفيش عرض هيرو من صفحة العروض)' },
  { key: 'heroTitle', label: 'عنوان العرض الكبير', hint: '' },
  { key: 'heroText', label: 'نص العرض الكبير', hint: '' },
  { key: 'walletNumber', label: 'رقم محفظة المحل', hint: 'بيتستخدم في كود التحويل في صفحة شحن الرصيد وصفحة الأكواد' },
  { key: 'cloudName', label: 'Cloudinary — Cloud Name', hint: 'من حسابك المجاني على cloudinary.com' },
  { key: 'vapidKey', label: 'إشعارات العروض — VAPID Key', hint: 'من كونسول Firebase: Project settings ← Cloud Messaging ← Web Push certificates ← Key pair. من غيره التطبيق مش هيعرف يسجل الإشعارات. الخطوات في ملف PUSH-SETUP.md' },
];


// ── أرقام الدفع ────────────────────────────────────────────────
// أرقام المحل اللي بتظهر في آخر «خدماتي» في التطبيق: الشركة + الرقم + تشغيل/إيقاف + الترتيب.
// التطبيق بيقرا settings/payNumbers كل مرة الشاشة تتفتح، فأي تعديل هنا يظهر على طول.
const PAY_BRANDS = [
  { id: 'vodafone', label: 'فودافون كاش' },
  { id: 'etisalat', label: 'اتصالات كاش' },
  { id: 'orange', label: 'أورنج كاش' },
  { id: 'instapay', label: 'إنستاباي' },
];

function PayNumbersCard() {
  const raw = useNode('settings/payNumbers', null);
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (loaded) return;
    const list = Object.entries(raw || {}).map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    setRows(list);
    if (raw !== null || loaded === false) setLoaded(true);
  }, [raw, loaded]);

  const patch = (id, p) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    const t = next[i]; next[i] = next[j]; next[j] = t;
    setRows(next.map((r, k) => ({ ...r, order: k + 1 })));
  };
  const add = () => setRows((rs) => [...rs, { id: `n${Date.now().toString(36)}`, company: 'vodafone', number: '', on: true, order: rs.length + 1 }]);
  const del = (id) => setRows((rs) => rs.filter((r) => r.id !== id).map((r, k) => ({ ...r, order: k + 1 })));

  const save = async () => {
    setBusy(true);
    try {
      const out = {};
      rows.forEach((r, i) => {
        const num = String(r.number || '').replace(/[^0-9]/g, '');
        if (!num) return;
        out[r.id] = { company: r.company || 'vodafone', number: num, on: r.on !== false, order: i + 1 };
      });
      await set(ref(db, 'settings/payNumbers'), out);
      setMsg('اتحفظت أرقام الدفع ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setMsg('الحفظ ما تمش. حاول تاني.'); }
    setBusy(false);
  };

  return (
    <div className="formcard" style={{ marginTop: 14 }}>
      <div className="sethead"><h3>أرقام الدفع</h3><button className="btn small ghost" onClick={add}>إضافة رقم</button></div>
      <div className="muted">بتظهر في آخر «خدماتي» في التطبيق. الرقم بيتنسخ بزرار، و«حوّل» بيفتح كود الشبكة بالرقم بس — مفيش مبالغ جاهزة.</div>
      {rows.length === 0 ? <div className="muted">مفيش أرقام لسه.</div> : rows.map((r, i) => (
        <div key={r.id} className="payrowedit">
          <select className="finput" value={r.company || 'vodafone'} onChange={(e) => patch(r.id, { company: e.target.value })}>
            {PAY_BRANDS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
          <input className="finput" dir="ltr" inputMode="numeric" placeholder="01xxxxxxxxx" value={r.number || ''} onChange={(e) => patch(r.id, { number: e.target.value.replace(/[^0-9]/g, '') })} />
          <label className="paytoggle"><input type="checkbox" checked={r.on !== false} onChange={(e) => patch(r.id, { on: e.target.checked })} /> مفعّل</label>
          <button className="btn small ghost" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
          <button className="btn small ghost" onClick={() => move(i, 1)} disabled={i === rows.length - 1}>↓</button>
          <button className="btn small danger" onClick={() => del(r.id)}>مسح</button>
        </div>
      ))}
      {msg && <div className="okmsg">{msg}</div>}
      <div className="row"><button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ أرقام الدفع'}</button></div>
    </div>
  );
}


// ── حالة رفع الصور (Cloudinary) ─────────────────────────────────
// الرفع بقى موقّع من السيرفر (/api/cloudinary-sign). الكارت ده بيقول إذا كان التوقيع شغال،
// وبيدي زر لمسح الـUnsigned Preset القديم من الإعدادات بعد ما نتأكد إن الرفع الموقّع شغال.
function SignStatusCard() {
  const legacyPreset = useNode('settings/uploadPreset', null);
  const [state, setState] = useState({ busy: true, ok: false, note: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getSign(true)
      .then((s) => { if (alive) setState({ busy: false, ok: true, note: s.cloudName || '' }); })
      .catch((e) => { if (alive) setState({ busy: false, ok: false, note: (e && e.message) || 'خطأ' }); });
    return () => { alive = false; };
  }, []);

  const clearPreset = async () => {
    setBusy(true);
    try {
      await remove(ref(db, 'settings/uploadPreset'));
      setMsg('اتمسح الـpreset القديم من الإعدادات ✓');
    } catch (e) { setMsg('المسح ما تمش. حاول تاني.'); }
    setBusy(false);
    setTimeout(() => setMsg(''), 4000);
  };

  return (
    <div className="formcard">
      <div className="sethead"><h3>رفع الصور — Cloudinary</h3></div>
      <div className="muted">الرفع بقى موقّع من السيرفر بعد تسجيل دخولك، ومفيش Upload Preset مكشوف في الإعدادات.</div>
      <div style={{ marginTop: 8 }}>
        {state.busy ? 'بيفحص…' : (state.ok
          ? <span style={{ color: '#127a3b', fontWeight: 700 }}>الرفع الموقّع: جاهز ✓</span>
          : <span style={{ color: '#b42318', fontWeight: 700 }}>الرفع الموقّع: مش متظبط — {state.note}</span>)}
      </div>
      {legacyPreset ? (
        <div style={{ marginTop: 10 }}>
          <div className="muted" style={{ marginBottom: 6 }}>فيه Upload Preset قديم متسجل في الإعدادات (مكشوف للقراءة). امسحه بعد ما تتأكد إن الرفع شغال.</div>
          <button className="btn small ghost" onClick={clearPreset} disabled={busy || !state.ok}>{busy ? 'جاري المسح…' : 'امسح الـpreset القديم من الإعدادات'}</button>
        </div>
      ) : null}
      {msg && <div className="okmsg">{msg}</div>}
    </div>
  );
}

export default function Settings() {
  const raw = useNode('settings', null);
  const [form, setForm] = useState(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [snapshot, setSnapshot] = useState(null);

  useEffect(() => {
    if (raw && !loaded) {
      setForm({ ...DEFAULT_SETTINGS, ...raw });
      setLoaded(true);
    }
  }, [raw, loaded]);

  const startEdit = () => { setSnapshot(form); setEditing(true); setMsg(''); };
  const cancel = () => { if (snapshot) setForm(snapshot); setEditing(false); };

  const save = async () => {
    const sensitive = snapshot && snapshot.cloudName !== form.cloudName;
    if (sensitive && !window.confirm('غيّرت إعدادات Cloudinary. لو غلط هيوقف رفع الصور. متأكد؟')) return;
    setBusy(true);
    try {
      const patch = {}; FIELDS.forEach((f) => { patch[f.key] = form[f.key] === undefined ? '' : form[f.key]; });
      await update(ref(db, 'settings'), patch);
      setMsg('اتحفظت الإعدادات ✓');
      setEditing(false);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setMsg('الحفظ ما تمش. حاول تاني.'); }
    setBusy(false);
  };

  // تحذير لو سايب الصفحة وفيها تعديل مش محفوظ
  useEffect(() => {
    if (!editing) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [editing]);

  return (
    <>
      <div className="formcard">
        <div className="sethead">
          <h3>إعدادات المتجر</h3>
          {!editing && <button className="btn small ghost" onClick={startEdit}>تعديل</button>}
          {editing && <span className="editing">وضع التعديل</span>}
        </div>
        <div className="muted">رقم الواتساب وحالة المحل في قسم "التواصل"، وبانر الصيانة في قسم "الخدمات".</div>
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label className="flabel">{f.label}</label>
            <input className="finput" disabled={!editing} readOnly={!editing} value={form[f.key] || ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            {f.hint && <div className="muted" style={{ marginTop: 3, fontSize: 12 }}>{f.hint}</div>}
          </div>
        ))}
        {msg && <div className="okmsg">{msg}</div>}
        {editing && (
          <div className="row">
            <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ'}</button>
            <button className="btn ghost" onClick={cancel} disabled={busy}>إلغاء</button>
          </div>
        )}
      </div>

      <PayNumbersCard />

      <SignStatusCard />

      <div className="hint">
        Cloudinary: محتاج بس الـCloud Name هنا. الرفع نفسه بيتم بتوقيع من السيرفر (api/cloudinary-sign) بعد تسجيل دخولك — مفيش Upload Preset مستخدم ولا مكشوف. لو التوقيع مش شغال، الكارت فوق هيقولك السبب.
      </div>
    </>
  );
}
