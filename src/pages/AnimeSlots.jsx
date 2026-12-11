import React, { useEffect, useMemo, useState } from 'react';
import { db, ref, set } from '../firebase';
import { useNodeState } from '../hooks';
import { normalizeSlots, slotRange, MAX_SLOTS, MAX_SLOT_LABEL, pad2 } from '../anim-slots';
const HOURS = Array.from({
  length: 24
}, (_, i) => i);
const asObj = list => {
  const o = {};
  list.forEach(s => {
    o[s.id] = {
      label: s.label,
      from: s.from,
      to: s.to
    };
  });
  return o;
};
const gaps = list => {
  const hit = new Array(24).fill(false);
  list.forEach(s => {
    for (let h = 0; h < 24; h += 1) if (s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to) hit[h] = true;
  });
  return hit.map((v, h) => v ? null : h).filter(h => h != null);
};
export default function AnimeSlots() {
  const {
    value: raw,
    error,
    reload
  } = useNodeState('settings/animeSlots', null);
  const saved = useMemo(() => normalizeSlots(raw).slots, [raw]);
  const [list, setList] = useState(() => saved);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!dirty) setList(saved);
  }, [saved, dirty]);
  const up = (i, patch) => {
    setList(cur => cur.map((s, k) => k === i ? {
      ...s,
      ...patch
    } : s));
    setDirty(true);
    setMsg('');
  };
  const add = () => {
    if (list.length >= MAX_SLOTS) {
      setErr(`أقصى عدد أوقات ${MAX_SLOTS}`);
      return;
    }
    const used = new Set(list.map(s => s.id));
    let n = 1;
    while (used.has(`s${n}`)) n += 1;
    const last = list[list.length - 1];
    const from = last ? last.to : 0;
    const to = (from + 1) % 24 === from ? (from + 2) % 24 : (from + 1) % 24;
    setList(cur => [...cur, {
      id: `s${n}`,
      label: `وقت ${cur.length + 1}`,
      from,
      to
    }]);
    setDirty(true);
    setErr('');
    setMsg('');
  };
  const del = i => {
    if (list.length <= 1) {
      setErr('لازم وقت واحد على الأقل');
      return;
    }
    setList(cur => cur.filter((_, k) => k !== i));
    setDirty(true);
    setErr('');
    setMsg('');
  };
  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      const check = normalizeSlots(list);
      if (check.error) throw new Error(check.error);
      await set(ref(db, 'settings/animeSlots'), asObj(check.slots));
      await set(ref(db, 'settings/versions/animeSlots'), Date.now());
      setList(check.slots);
      setDirty(false);
      setMsg('الجدول اتحفظ ✓ التطبيق هياخده مع أول تحديث إعدادات');
    } catch (e) {
      setErr(`ما اتحفظش: ${e && e.message || 'خطأ'}`);
    }
    setBusy(false);
  };
  const reset = () => {
    setList(normalizeSlots(null).slots);
    setDirty(true);
    setMsg('');
    setErr('');
  };
  const missing = gaps(list);
  return <div className="card" style={{
    margin: '0 10px 10px',
    padding: 12
  }}>
      <div className="row" style={{
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap'
    }}>
        <div>
          <b>جدول أوقات اليوم</b>
          <div className="muted" style={{
          marginTop: 4
        }}>الشخصية بتتغير حسب ساعة الجهاز: الترحيب مرة واحدة لو فيه ترحيب للوقت ده، وبعده لفة الوقت. الحدود بساعات كاملة، والتطبيق بيبدّل لوحده لو الساعة عدّت الحد وهو مفتوح (فيد ٣٠٠ms).</div>
        </div>
        <div className="row" style={{
        gap: 8
      }}>
          <button className="btn ghost small" onClick={reset} disabled={busy}>رجّع الافتراضي</button>
          <button className="btn small" onClick={save} disabled={busy || !dirty}>{busy ? 'بيتحفظ…' : 'حفظ الجدول'}</button>
        </div>
      </div>

      {msg && <div className="an-note ok" style={{
      marginTop: 8
    }}>{msg}</div>}
      {err && <div className="an-note bad" style={{
      marginTop: 8
    }}>{err}</div>}
      {error && <div className="an-note bad" style={{
      marginTop: 8
    }}>ما قدرناش نقرا الجدول: {error} <button className="btn small ghost" onClick={reload}>حاول تاني</button></div>}

      <div className="an-slots" style={{
      marginTop: 10
    }}>
        {list.map((s, i) => <div className="an-slotrow" key={s.id}>
            <input className="finput" value={s.label} maxLength={MAX_SLOT_LABEL} placeholder="اسم الوقت" onChange={e => up(i, {
          label: e.target.value
        })} />
            <label className="an-sloth">من
              <select className="finput" value={s.from} onChange={e => up(i, {
            from: Number(e.target.value)
          })}>
                {HOURS.map(h => <option key={h} value={h}>{pad2(h)}:00</option>)}
              </select>
            </label>
            <label className="an-sloth">لـ
              <select className="finput" value={s.to} onChange={e => up(i, {
            to: Number(e.target.value)
          })}>
                {HOURS.map(h => <option key={h} value={h}>{pad2(h)}:00</option>)}
              </select>
            </label>
            <span className="muted" style={{
          fontSize: 12
        }}>{slotRange(s)}</span>
            <button className="btn small ghost" onClick={() => del(i)} disabled={list.length <= 1}>مسح</button>
          </div>)}
      </div>
      <div className="row" style={{
      gap: 8,
      marginTop: 8,
      flexWrap: 'wrap',
      alignItems: 'center'
    }}>
        <button className="btn ghost small" onClick={add} disabled={list.length >= MAX_SLOTS}>+ وقت جديد</button>
        {missing.length ? <span className="muted" style={{
        fontSize: 12
      }}>ساعات مش مغطاة: {missing.map(h => `${pad2(h)}:00`).join(' · ')} — الأنمي في الساعات دي هيبقى أقرب وقت متاح</span> : <span className="muted" style={{
        fontSize: 12
      }}>اليوم كله مغطى ✓</span>}
      </div>
    </div>;
}
