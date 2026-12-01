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

  useEffect(() => {
    if (raw && !loaded) {
      setForm({ ...DEFAULT_SETTINGS, ...raw });
      setLoaded(true);
    }
  }, [raw, loaded]);

  const save = async () => {
    setBusy(true);
    try {
      const patch = {}; FIELDS.forEach((f) => { patch[f.key] = form[f.key] === undefined ? '' : form[f.key]; });
      await update(ref(db, 'settings'), patch);
      setMsg('اتحفظت الإعدادات ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { /* ignore */ }
    setBusy(false);
  };

  return (
    <>
      <div className="formcard">
        <h3>إعدادات المتجر</h3>
        <div className="muted">رقم الواتساب وحالة المحل في قسم "التواصل"، وبانر الصيانة في قسم "الخدمات".</div>
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label className="flabel">{f.label}</label>
            <input className="finput" value={form[f.key] || ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            {f.hint && <div className="muted" style={{ marginTop: 3, fontSize: 12 }}>{f.hint}</div>}
          </div>
        ))}
        {msg && <div className="okmsg">{msg}</div>}
        <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ الإعدادات'}</button>
      </div>

      <div className="hint">
        خطوات Cloudinary المجاني (مرة واحدة بس): 1) اعمل حساب مجاني على cloudinary.com 2) من Dashboard هتلاقي Cloud Name 3) من Settings → Upload اعمل Upload Preset جديد وخليه Unsigned 4) حط الاتنين هنا واحفظ. بعدها تقدر ترفع صور المنتجات من صفحة المنتجات على طول.
      </div>
    </>
  );
}
