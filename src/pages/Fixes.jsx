import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNodeState } from '../hooks';
import LockBar from '../components/LockBar';
export default function Fixes() {
  const {
    value: raw,
    loading: fxLoading,
    loaded: fxLoaded,
    error: fxError,
    reload: fxReload
  } = useNodeState('fixes', null);
  const items = useMemo(() => Object.entries(raw || {}).map(([id, v]) => ({
    id,
    ...(v || {})
  })).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)), [raw]);
  const empty = {
    title: '',
    steps: '',
    warning: '',
    order: '',
    active: true
  };
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const save = async () => {
    const title = form.title.trim();
    const steps = form.steps.split('\n').map(s => s.trim()).filter(Boolean).join('\n');
    if (!title) {
      setErr('اكتب عنوان العطل.');
      return;
    }
    if (!steps) {
      setErr('اكتب خطوة واحدة على الأقل، كل خطوة في سطر.');
      return;
    }
    setErr('');
    setBusy(true);
    const data = {
      title,
      steps,
      warning: form.warning.trim(),
      order: Number(form.order) || 0,
      active: !!form.active,
      updatedAt: Date.now()
    };
    try {
      if (editId) await update(ref(db, `fixes/${editId}`), data);else {
        const k = push(ref(db, 'fixes')).key;
        await set(ref(db, `fixes/${k}`), {
          ...data,
          createdAt: Date.now()
        });
      }
      setForm(empty);
      setEditId(null);
      setMsg('اتحفظ ✓ وظهر في التطبيق');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setErr('الحفظ ما تمش.');
    }
    setBusy(false);
  };
  const edit = f => {
    setEditId(f.id);
    setForm({
      title: f.title || '',
      steps: f.steps || '',
      warning: f.warning || '',
      order: f.order ?? '',
      active: f.active !== false
    });
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };
  const toggle = async f => {
    try {
      await update(ref(db, `fixes/${f.id}`), {
        active: !(f.active !== false)
      });
    } catch (e) {
      setErr('التغيير ما تمش.');
    }
  };
  const del = async id => {
    if (!window.confirm('تمسح العطل ده؟')) return;
    try {
      await remove(ref(db, `fixes/${id}`));
    } catch (e) {
      setErr('المسح ما تمش.');
    }
  };
  return <>
      <LockBar open={unlocked} onOpen={() => setUnlocked(true)} onLock={() => {
      setUnlocked(false);
      setEditId(null);
      setForm(empty);
      setMsg('');
      setErr('');
    }} />

      {unlocked && <div className="formcard">
        <h3>{editId ? 'تعديل عطل' : 'إضافة عطل'}</h3>
        <div className="muted">الأعطال دي بتظهر للعميل في «حل مشكلة» جوه التطبيق، بخطوات يعملها بنفسه.</div>

        <div>
          <label className="flabel">عنوان العطل</label>
          <input className="finput" maxLength={80} placeholder="مثال: الموبايل مش بيشحن" value={form.title} onChange={e => setForm({
          ...form,
          title: e.target.value
        })} />
        </div>
        <div>
          <label className="flabel">الخطوات <small>(كل خطوة في سطر)</small></label>
          <textarea className="finput" rows={6} maxLength={2000} placeholder={'جرّب كابل وشاحن تاني\nشيل الجراب وشوف الشاحن داخل لآخره\nنضّف فتحة الشحن بفرشاة ناشفة'} value={form.steps} onChange={e => setForm({
          ...form,
          steps: e.target.value
        })} />
          <div className="fhint">العميل هيشوفها مرقّمة بالترتيب.</div>
        </div>
        <div>
          <label className="flabel">تحذير <small>(اختياري — بيظهر بلون تحذيري)</small></label>
          <input className="finput" maxLength={200} placeholder="مثال: لو فيه سخونة أو ريحة شياط، بطّل الشحن فورًا" value={form.warning} onChange={e => setForm({
          ...form,
          warning: e.target.value
        })} />
        </div>
        <div className="grid2">
          <div>
            <label className="flabel">الترتيب</label>
            <input className="finput" inputMode="numeric" placeholder="1" value={form.order} onChange={e => setForm({
            ...form,
            order: e.target.value.replace(/[^0-9]/g, '')
          })} />
          </div>
          <div>
            <label className="flabel">الحالة</label>
            <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 14,
            paddingTop: 8
          }}>
              <input type="checkbox" checked={form.active} onChange={e => setForm({
              ...form,
              active: e.target.checked
            })} />
              ظاهر للعملاء
            </label>
          </div>
        </div>

        {err && <div className="errmsg">{err}</div>}
        {msg && <div className="okmsg">{msg}</div>}
        <div className="row">
          <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : editId ? 'حفظ التعديل' : 'إضافة العطل'}</button>
          {editId && <button className="btn ghost" onClick={() => {
          setEditId(null);
          setForm(empty);
        }}>إلغاء</button>}
        </div>
      </div>}

      <div className="sectiontitle">الأعطال ({items.length})</div>
      {fxLoading && <div className="empty">بيحمّل…</div>}
      {fxError && <div className="errmsg" style={{
      margin: '0 0 8px'
    }}>
          <span className="grow">{fxError}</span>
          <button type="button" className="btn small ghost" onClick={fxReload}>حاول تاني</button>
        </div>}
      {fxLoaded && !fxError && items.length === 0 && <div className="empty">مفيش أعطال لسه — اضغط «إضافة العطل» عشان تضيف أول عطل.</div>}
      {items.map(f => <div key={f.id} className="card">
          <div className="row">
            <div className="grow">
              <h4>{f.title} {Number(f.order) ? <span className="catbadge">ترتيب {f.order}</span> : null}</h4>
              <div className="muted" style={{
            marginTop: 3
          }}>{String(f.steps || '').split('\n').filter(Boolean).length} خطوات{f.warning ? ' · فيه تحذير' : ''}</div>
            </div>
            <span className={`stchip ${f.active !== false ? 'done' : 'new'}`}>{f.active !== false ? 'ظاهر' : 'مخفي'}</span>
            {unlocked && <>
              <button className="btn small ghost" onClick={() => toggle(f)}>{f.active !== false ? 'إخفاء' : 'إظهار'}</button>
              <button className="btn small ghost" onClick={() => edit(f)}>تعديل</button>
              <button className="btn small danger" onClick={() => del(f.id)}>مسح</button>
            </>}
          </div>
        </div>)}
    </>;
}
