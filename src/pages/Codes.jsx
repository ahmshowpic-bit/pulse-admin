import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNode } from '../hooks';
import { NETWORKS, DEFAULT_CODES, TRANSFER_TEMPLATES } from '../defaults';

// أكواد الشبكات الجاهزة: إضافة/تعديل/مسح + استرجاع الأكواد الافتراضية
export default function Codes() {
  const raw = useNode('codes', null);
  const [net, setNet] = useState(NETWORKS[0]);
  const [form, setForm] = useState({ label: '', code: '' });
  const [editId, setEditId] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const list = useMemo(() => {
    if (!raw || !raw[net]) return [];
    return Object.entries(raw[net]).map(([id, v]) => ({ id, ...v }));
  }, [raw, net]);

  const template = (raw && raw.transferTemplates && raw.transferTemplates[net]) || TRANSFER_TEMPLATES[net] || '';

  const save = async () => {
    if (!form.label.trim() || !form.code.trim()) { setErr('اكتب الاسم والكود.'); return; }
    setErr('');
    try {
      const data = { label: form.label.trim(), code: form.code.trim() };
      if (editId) {
        await update(ref(db, `codes/${net}/${editId}`), data);
      } else {
        await set(push(ref(db, `codes/${net}`)), data);
      }
      await set(ref(db, 'settings/versions/codes'), Date.now());
      setForm({ label: '', code: '' }); setEditId(null); setMsg('اتحفظ ✓');
      setTimeout(() => setMsg(''), 2500);
    } catch (e) { setErr('الحفظ ما تمش.'); }
  };

  const edit = (c) => { setEditId(c.id); setForm({ label: c.label || '', code: c.code || '' }); };
  const del = async (id) => {
    if (!window.confirm('تمسح الكود ده؟')) return;
    await remove(ref(db, `codes/${net}/${id}`));
    await set(ref(db, 'settings/versions/codes'), Date.now());
  };

  const restoreDefaults = async () => {
    if (!window.confirm(`هيرجع أكواد ${net} الافتراضية (متحققة نوفمبر 2026). أي أكواد إضافتها إنت هتفضل زي ما هي؟ لأ، ده بيستبدل القائمة كلها. متأكد؟`)) return;
    const defaults = DEFAULT_CODES[net] || [];
    await set(ref(db, `codes/${net}`), null);
    for (const d of defaults) {
      await set(push(ref(db, `codes/${net}`)), d);
    }
    await set(ref(db, 'settings/versions/codes'), Date.now());
    setMsg('اترجعت الأكواد الافتراضية ✓');
    setTimeout(() => setMsg(''), 2500);
  };

  const saveTemplate = async (val) => {
    await set(ref(db, `codes/transferTemplates/${net}`), val);
    await set(ref(db, 'settings/versions/codes'), Date.now());
  };

  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
        {NETWORKS.map((n) => (
          <button key={n} className={`btn small ${net === n ? '' : 'ghost'}`} onClick={() => { setNet(n); setForm({ label: '', code: '' }); setEditId(null); }}>{n}</button>
        ))}
      </div>

      <div className="formcard">
        <h3>{editId ? 'تعديل كود' : `إضافة كود لـ ${net}`}</h3>
        <div className="grid2">
          <div>
            <label className="flabel">الاسم</label>
            <input className="finput" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="مثال: معرفة رصيدك" />
          </div>
          <div>
            <label className="flabel">الكود</label>
            <input className="finput" dir="ltr" style={{ textAlign: 'left' }} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="*868*1#" />
          </div>
        </div>
        {err && <div className="errmsg">{err}</div>}
        {msg && <div className="okmsg">{msg}</div>}
        <div className="row">
          <button className="btn" onClick={save}>{editId ? 'حفظ' : 'إضافة'}</button>
          {editId && <button className="btn ghost" onClick={() => { setEditId(null); setForm({ label: '', code: '' }); }}>إلغاء</button>}
          <button className="btn ghost" style={{ marginInlineStart: 'auto' }} onClick={restoreDefaults}>استرجاع الأكواد الافتراضية</button>
        </div>
      </div>

      <div className="formcard">
        <h3>قالب كود التحويل للمحل — {net}</h3>
        <div className="hint">القالب ده اللي بيملى خانة الكود في صفحة شحن الرصيد لما العميل يختار {net}. استخدم {'{wallet}'} مكان رقم المحفظة، والموقع بيحط الرقم اللي في الإعدادات. الكود الكامل (مع المبلغ) بيظهر للعميل يكمله هو.</div>
        <input className="finput" dir="ltr" style={{ textAlign: 'left' }} defaultValue={template} key={`${net}-${template}`} placeholder="مثال: *9*7*{wallet}*"
          onBlur={(e) => saveTemplate(e.target.value)} />
      </div>

      <div className="sectiontitle">أكواد {net} ({list.length})</div>
      {list.length === 0 && <div className="empty">مفيش أكواد محفوظة لـ {net} — دوس "استرجاع الأكواد الافتراضية"</div>}
      {list.map((c) => (
        <div key={c.id} className="codeitem">
          <div className="grow">{c.label}</div>
          <span className="code">{c.code}</span>
          <button className="btn small ghost" onClick={() => edit(c)}>تعديل</button>
          <button className="btn small danger" onClick={() => del(c.id)}>مسح</button>
        </div>
      ))}
    </>
  );
}
