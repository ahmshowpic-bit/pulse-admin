import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNode } from '../hooks';
import { DEFAULT_CODES, TRANSFER_TEMPLATES, companiesFrom } from '../defaults';
import LockBar from '../components/LockBar';

// أكواد الشركات الجاهزة:
//  • codes/companies/{id} = { name, order, active, createdAt } — الشركات نفسها (إضافة/تسمية/ترتيب/إخفاء)
//  • codes/{companyId}/{codeId} = { label, code } — أكواد كل شركة
//  • codes/transferTemplates/{companyId} = "قالب كود التحويل"
// لو الشركات فاضية، التطبيق بيرجع للأربعة المكتوبين في الكود (فودافون/أورانج/اتصالات/وي).
export default function Codes() {
  const raw = useNode('codes', null);
  const companies = useMemo(() => companiesFrom(raw), [raw]);
  const [curId, setCurId] = useState(null);
  const cur = companies.find((c) => c.id === curId) || companies[0];

  const [unlocked, setUnlocked] = useState(false);
  const [form, setForm] = useState({ label: '', code: '' });
  const [editId, setEditId] = useState(null);
  const [co, setCo] = useState({ name: '', order: '', active: true });
  const [coEditId, setCoEditId] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const list = useMemo(() => {
    if (!raw || !cur || !raw[cur.id] || typeof raw[cur.id] !== 'object') return [];
    return Object.entries(raw[cur.id]).map(([id, v]) => ({ id, ...(v || {}) }));
  }, [raw, cur]);

  const template = (raw && raw.transferTemplates && raw.transferTemplates[cur && cur.id]) || TRANSFER_TEMPLATES[cur && cur.name] || '';

  const bump = () => set(ref(db, 'settings/versions/codes'), Date.now());
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 2500); };
  const resetCode = () => { setForm({ label: '', code: '' }); setEditId(null); };

  const save = async () => {
    if (!cur) return;
    if (!form.label.trim() || !form.code.trim()) { setErr('اكتب الاسم والكود.'); return; }
    setErr('');
    try {
      const data = { label: form.label.trim(), code: form.code.trim() };
      if (editId) await update(ref(db, `codes/${cur.id}/${editId}`), data);
      else await set(push(ref(db, `codes/${cur.id}`)), data);
      await bump();
      resetCode(); flash('اتحفظ ✓');
    } catch (e) { setErr('الحفظ ما تمش.'); }
  };

  const edit = (c) => { setEditId(c.id); setForm({ label: c.label || '', code: c.code || '' }); };
  const del = async (id) => {
    if (!window.confirm('تمسح الكود ده؟')) return;
    try { await remove(ref(db, `codes/${cur.id}/${id}`)); await bump(); } catch (e) { setErr('المسح ما تمش.'); }
  };

  const restoreDefaults = async () => {
    const defs = DEFAULT_CODES[cur.name] || [];
    if (!defs.length) { setErr(`مفيش أكواد افتراضية لـ ${cur.name}.`); return; }
    if (!window.confirm(`هيرجع أكواد ${cur.name} الافتراضية. أي أكواد إضافتها إنت هتتشال. متأكد؟`)) return;
    try {
      await set(ref(db, `codes/${cur.id}`), null);
      for (const d of defs) await set(push(ref(db, `codes/${cur.id}`)), d);
      await bump(); flash('اترجعت الأكواد الافتراضية ✓');
    } catch (e) { setErr('الاسترجاع ما تمش.'); }
  };

  const saveTemplate = async (val) => {
    try { await set(ref(db, `codes/transferTemplates/${cur.id}`), val); await bump(); } catch (e) { setErr('القالب ما اتحفظش.'); }
  };

  // ── الشركات ──
  const resetCo = () => { setCo({ name: '', order: '', active: true }); setCoEditId(null); };
  const saveCompany = async () => {
    const name = co.name.trim();
    if (!name) { setErr('اكتب اسم الشركة.'); return; }
    if (name.length > 40) { setErr('اسم الشركة طويل (40 حرف كتير).'); return; }
    if (/[<>]/.test(name)) { setErr('الاسم فيه رموز مش مسموحة (< >).'); return; }
    const dup = companies.find((c) => c.name === name && c.id !== coEditId);
    if (dup) { setErr('فيه شركة بنفس الاسم.'); return; }
    setErr('');
    try {
      const data = { name, order: Number(co.order) || companies.length + 1, active: !!co.active };
      if (coEditId) await update(ref(db, `codes/companies/${coEditId}`), data);
      else {
        const k = push(ref(db, 'codes/companies')).key;
        await set(ref(db, `codes/companies/${k}`), { ...data, createdAt: Date.now() });
        setCurId(k);
      }
      await bump(); resetCo(); flash('اتحفظت الشركة ✓');
    } catch (e) { setErr('حفظ الشركة ما تمش.'); }
  };
  const editCompany = (c) => { setCoEditId(c.id); setCo({ name: c.name, order: String(c.order || ''), active: c.active !== false }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const toggleCompany = async (c) => {
    try { await update(ref(db, `codes/companies/${c.id}`), { active: !(c.active !== false) }); await bump(); } catch (e) { setErr('التغيير ما تمش.'); }
  };
  const delCompany = async (c) => {
    if (!window.confirm(`تشيل شركة ${c.name} من القايمة؟ أكوادها هتفضل محفوظة ومش هتظهر للعملاء.`)) return;
    try { await remove(ref(db, `codes/companies/${c.id}`)); await bump(); if (curId === c.id) setCurId(null); } catch (e) { setErr('المسح ما تمش.'); }
  };

  if (!cur) return <div className="empty">بيحمّل…</div>;

  return (
    <>
      <LockBar
        open={unlocked}
        onOpen={() => setUnlocked(true)}
        onLock={() => { setUnlocked(false); resetCode(); resetCo(); setErr(''); setMsg(''); }}
      />

      <div className="chipsbar">
        {companies.map((c) => (
          <button key={c.id} className={`chipbtn ${cur.id === c.id ? 'on' : ''}`} onClick={() => { setCurId(c.id); resetCode(); }}>
            {c.name}{c.active === false ? ' (مخفي)' : ''}
          </button>
        ))}
      </div>

      {unlocked && (
        <div className="formcard">
          <h3>{coEditId ? 'تعديل شركة' : 'إضافة شركة'}</h3>
          <div className="muted">الشركات دي هي اللي بتظهر للعميل في «أكواد جاهزة». لو مفيش شركات محفوظة، التطبيق بيستخدم فودافون وأورانج واتصالات ووي.</div>
          <div className="grid2">
            <div>
              <label className="flabel">اسم الشركة</label>
              <input className="finput" maxLength={40} placeholder="مثال: إتصالات مصر" value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} />
            </div>
            <div>
              <label className="flabel">الترتيب</label>
              <input className="finput" inputMode="numeric" placeholder="1" value={co.order} onChange={(e) => setCo({ ...co, order: e.target.value.replace(/[^0-9]/g, '') })} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            <input type="checkbox" checked={co.active} onChange={(e) => setCo({ ...co, active: e.target.checked })} />
            ظاهرة للعملاء
          </label>
          <div className="row">
            <button className="btn" onClick={saveCompany}>{coEditId ? 'حفظ الشركة' : 'إضافة الشركة'}</button>
            {coEditId && <button className="btn ghost" onClick={resetCo}>إلغاء</button>}
          </div>
        </div>
      )}

      <div className="sectiontitle">الشركات ({companies.length})</div>
      {companies.map((c) => (
        <div key={c.id} className="card">
          <div className="row">
            <div className="grow">
              <h4>{c.name} {Number(c.order) ? <span className="catbadge">ترتيب {c.order}</span> : null}</h4>
              <div className="muted" style={{ marginTop: 3 }}>{Object.keys((raw && raw[c.id]) || {}).length} كود</div>
            </div>
            <span className={`stchip ${c.active !== false ? 'done' : 'new'}`}>{c.active !== false ? 'ظاهرة' : 'مخفية'}</span>
            {unlocked && (<>
              <button className="btn small ghost" onClick={() => toggleCompany(c)}>{c.active !== false ? 'إخفاء' : 'إظهار'}</button>
              <button className="btn small ghost" onClick={() => editCompany(c)}>تعديل</button>
              <button className="btn small danger" onClick={() => delCompany(c)}>مسح</button>
            </>)}
          </div>
        </div>
      ))}

      {unlocked && (
        <div className="formcard">
          <h3>{editId ? 'تعديل كود' : `إضافة كود لـ ${cur.name}`}</h3>
          <div className="grid2">
            <div>
              <label className="flabel">الاسم</label>
              <input className="finput" maxLength={60} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="مثال: معرفة رصيدك" />
            </div>
            <div>
              <label className="flabel">الكود</label>
              <input className="finput" dir="ltr" style={{ textAlign: 'left' }} maxLength={120} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="*868*1#" />
              <div className="fhint">لو الكود محتاج رقم من العميل حط مكانه {'{card}'} لكارت الشحن، {'{number}'} لرقم التحويل، {'{amount}'} للمبلغ.</div>
            </div>
          </div>
          <div className="row">
            <button className="btn" onClick={save}>{editId ? 'حفظ' : 'إضافة'}</button>
            {editId && <button className="btn ghost" onClick={resetCode}>إلغاء</button>}
            <button className="btn ghost" style={{ marginInlineStart: 'auto' }} onClick={restoreDefaults}>استرجاع الأكواد الافتراضية</button>
          </div>
        </div>
      )}

      {unlocked && (
        <div className="formcard">
          <h3>قالب كود التحويل للمحل — {cur.name}</h3>
          <div className="hint">القالب ده اللي بيملى خانة الكود في صفحة شحن الرصيد لما العميل يختار {cur.name}. استخدم {'{wallet}'} مكان رقم المحفظة، والموقع بيحط الرقم اللي في الإعدادات.</div>
          <input className="finput" dir="ltr" style={{ textAlign: 'left' }} defaultValue={template} key={`${cur.id}-${template}`} placeholder="مثال: *9*7*{wallet}*"
            onBlur={(e) => saveTemplate(e.target.value)} />
        </div>
      )}

      {err && <div className="errmsg">{err}</div>}
      {msg && <div className="okmsg">{msg}</div>}

      <div className="sectiontitle">أكواد {cur.name} ({list.length})</div>
      {list.length === 0 && <div className="empty">مفيش أكواد محفوظة لـ {cur.name}{unlocked ? ' — دوس "استرجاع الأكواد الافتراضية"' : ''}</div>}
      {list.map((c) => (
        <div key={c.id} className="codeitem">
          <div className="grow">{c.label}</div>
          <span className="code">{c.code}</span>
          {unlocked && (<>
            <button className="btn small ghost" onClick={() => edit(c)}>تعديل</button>
            <button className="btn small danger" onClick={() => del(c.id)}>مسح</button>
          </>)}
        </div>
      ))}
    </>
  );
}
