import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNode } from '../hooks';
import DestPicker from '../DestPicker';

// صفحة الأخبار والعروض (بتظهر في الرئيسية كأخبار، وأول عرض نشط بيبقى الهيرو)
export default function Offers() {
  const raw = useNode('offers', null);
  const offers = useMemo(() => {
    if (!raw) return [];
    return Object.entries(raw).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [raw]);

  const empty = { title: '', text: '', hero: false, badge: '', btnLabel: '', dest: '' };
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const save = async () => {
    if (!form.title.trim() || !form.text.trim()) { setErr('اكتب العنوان والنص.'); return; }
    setErr(''); setBusy(true);
    try {
      const data = { title: form.title.trim(), text: form.text.trim(), active: true, hero: !!form.hero, badge: form.badge.trim(), btnLabel: form.btnLabel.trim(), dest: form.dest || '' };
      if (editId) {
        await update(ref(db, `offers/${editId}`), data);
      } else {
        await set(push(ref(db, 'offers')), { ...data, createdAt: Date.now() });
      }
      await set(ref(db, 'settings/versions/offers'), Date.now());
      setForm(empty); setEditId(null); setMsg('اتحفظ ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (ex) { setErr('الحفظ ما تمش.'); }
    setBusy(false);
  };

  const edit = (o) => {
    setEditId(o.id);
    setForm({ title: o.title || '', text: o.text || '', hero: !!o.hero, badge: o.badge || '', btnLabel: o.btnLabel || '', dest: o.dest || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggle = async (o) => { await update(ref(db, `offers/${o.id}`), { active: !(o.active !== false) }); await set(ref(db, 'settings/versions/offers'), Date.now()); };
  const del = async (id) => {
    if (!window.confirm('تمسح الخبر ده؟')) return;
    await remove(ref(db, `offers/${id}`));
    await set(ref(db, 'settings/versions/offers'), Date.now());
  };

  return (
    <>
      <div className="formcard">
        <h3>{editId ? 'تعديل خبر' : 'إضافة خبر أو عرض'}</h3>
        <div>
          <label className="flabel">العنوان</label>
          <input className="finput" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثال: خصم على الشاشات" />
        </div>
        <div>
          <label className="flabel">النص</label>
          <textarea className="finput" rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="خصم 20% على تغيير الشاشات طول الأسبوع" />
        </div>
        <div className="grid2">
          <div>
            <label className="flabel">الشارة الصغيرة (اختياري)</label>
            <input className="finput" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="مثال: عرض الأسبوع" />
          </div>
          <div>
            <label className="flabel">كلمة الزر (اختياري)</label>
            <input className="finput" value={form.btnLabel} onChange={(e) => setForm({ ...form, btnLabel: e.target.value })} placeholder="مثال: اطلب صيانة" />
          </div>
        </div>
        <DestPicker value={form.dest} onChange={(v) => setForm({ ...form, dest: v })} label="الزر يفتح إيه؟" />
        <label style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={form.hero} onChange={(e) => setForm({ ...form, hero: e.target.checked })} />
          يظهر في الشرايح الكبيرة في أول الصفحة (تقدر تعلّم أكتر من عرض والعميل يسحب بينهم)
        </label>
        {err && <div className="errmsg">{err}</div>}
        {msg && <div className="okmsg">{msg}</div>}
        <div className="row">
          <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : editId ? 'حفظ' : 'إضافة'}</button>
          {editId && <button className="btn ghost" onClick={() => { setEditId(null); setForm(empty); }}>إلغاء</button>}
        </div>
      </div>

      <div className="sectiontitle">الأخبار والعروض ({offers.length})</div>
      {offers.length === 0 && <div className="empty">مفيش أخبار لسه</div>}
      {offers.map((o) => (
        <div key={o.id} className="card">
          <div className="row">
            <div className="grow">
              <h4>{o.title} {o.hero && <span className="catbadge">هيرو</span>}</h4>
              <div className="muted" style={{ marginTop: 3 }}>{o.text}</div>
            </div>
            <span className={`stchip ${o.active !== false ? 'done' : 'new'}`}>{o.active !== false ? 'ظاهر' : 'مخفي'}</span>
            <button className="btn small ghost" onClick={() => toggle(o)}>{o.active !== false ? 'إخفاء' : 'إظهار'}</button>
            <button className="btn small ghost" onClick={() => edit(o)}>تعديل</button>
            <button className="btn small danger" onClick={() => del(o.id)}>مسح</button>
          </div>
        </div>
      ))}
    </>
  );
}
