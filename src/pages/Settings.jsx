import React, { useEffect, useState } from 'react';
import { db, ref, update } from '../firebase';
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
  { key: 'uploadPreset', label: 'Cloudinary — Unsigned Upload Preset', hint: 'من Settings → Upload → Upload presets (نوعه لازم Unsigned)' },
  { key: 'vapidKey', label: 'إشعارات العروض — VAPID Key', hint: 'من كونسول Firebase: Project settings ← Cloud Messaging ← Web Push certificates ← Key pair. من غيره التطبيق مش هيعرف يسجل الإشعارات. الخطوات في ملف PUSH-SETUP.md' },
];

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
    const sensitive = snapshot && (snapshot.cloudName !== form.cloudName || snapshot.uploadPreset !== form.uploadPreset);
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

      <div className="hint">
        خطوات Cloudinary المجاني (مرة واحدة بس): 1) اعمل حساب مجاني على cloudinary.com 2) من Dashboard هتلاقي Cloud Name 3) من Settings → Upload اعمل Upload Preset جديد وخليه Unsigned 4) حط الاتنين هنا واحفظ. بعدها تقدر ترفع صور المنتجات من صفحة المنتجات على طول.
      </div>
    </>
  );
}
