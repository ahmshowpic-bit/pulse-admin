import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNode } from '../hooks';
import { CATEGORIES, fmtPrice } from '../defaults';

// رفع صورة على Cloudinary بالـ unsigned preset المحفوظ في الإعدادات
export async function uploadToCloudinary(file, cloudName, uploadPreset) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok || !data.secure_url) throw new Error(data.error?.message || 'upload failed');
  return data.secure_url;
}

export default function Products() {
  const raw = useNode('products', null);
  const settings = useNode('settings', null);

  const products = useMemo(() => {
    if (!raw) return [];
    return Object.entries(raw).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [raw]);

  const empty = { name: '', category: CATEGORIES[0], price: '', specs: '', image: '', condition: '' };
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const canUpload = settings && settings.cloudName && settings.uploadPreset;

  const pickFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!canUpload) { setErr('لازم تحط Cloud Name و Upload Preset في الإعدادات الأول عشان ترفع صور.'); return; }
    setErr(''); setUploading(true);
    try {
      const url = await uploadToCloudinary(file, settings.cloudName, settings.uploadPreset);
      setForm((f) => ({ ...f, image: url }));
      setMsg('اترفعت الصورة ✓');
    } catch (ex) {
      setErr('رفع الصورة ما تمش. اتأكد من الـ Preset إنه Unsigned.');
    }
    setUploading(false);
    e.target.value = '';
  };

  const save = async () => {
    if (!form.name.trim() || !String(form.price).trim()) { setErr('اكتب اسم المنتج وسعره على الأقل.'); return; }
    setErr(''); setBusy(true);
    try {
      const data = {
        name: form.name.trim(),
        category: form.category,
        price: String(form.price).trim(),
        specs: form.specs.trim(),
        image: form.image.trim(),
        condition: form.condition.trim(),
      };
      if (editId) {
        await update(ref(db, `products/${editId}`), data);
      } else {
        await set(push(ref(db, 'products')), { ...data, createdAt: Date.now() });
      }
      await set(ref(db, 'settings/versions/products'), Date.now());
      setForm(empty); setEditId(null); setMsg('اتحفظ ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (ex) { setErr('الحفظ ما تمش. حاول تاني.'); }
    setBusy(false);
  };

  const edit = (p) => {
    setEditId(p.id);
    setForm({ name: p.name || '', category: p.category || CATEGORIES[0], price: p.price || '', specs: p.specs || '', image: p.image || '', condition: p.condition || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const del = async (id) => {
    if (!window.confirm('متأكد إنك عايز تمسح المنتج ده؟')) return;
    await remove(ref(db, `products/${id}`));
      await set(ref(db, 'settings/versions/products'), Date.now());
  };

  return (
    <>
      <div className="formcard">
        <h3>{editId ? 'تعديل منتج' : 'إضافة منتج جديد'}</h3>
        <div className="grid2">
          <div>
            <label className="flabel">اسم المنتج *</label>
            <input className="finput" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: iPhone 12" />
          </div>
          <div>
            <label className="flabel">السعر (ج.م) *</label>
            <input className="finput" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="مثال: 22000" />
          </div>
        </div>
        <div className="grid2">
          <div>
            <label className="flabel">القسم</label>
            <select className="finput" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="flabel">الحالة (اختياري)</label>
            <input className="finput" value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} placeholder="جديد / مستعمل بحالة ممتازة…" />
          </div>
        </div>
        <div>
          <label className="flabel">مواصفات مختصرة</label>
          <input className="finput" value={form.specs} onChange={(e) => setForm({ ...form, specs: e.target.value })} placeholder="128GB • بطارية 89%" />
        </div>
        <div>
          <label className="flabel">الصورة</label>
          <div className="row">
            <input className="finput grow" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="رابط صورة أو ارفع من جهازك ←" />
            <label className="btn small ghost" style={{ whiteSpace: 'nowrap', cursor: 'pointer' }}>
              {uploading ? 'بيترفع…' : 'رفع صورة'}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={pickFile} disabled={uploading} />
            </label>
          </div>
          {!canUpload && <div className="hint" style={{ marginTop: 6 }}>عشان ترفع الصور من اللوحة: اعمل حساب مجاني على Cloudinary (cloudinary.com)، اعمل Unsigned Upload Preset من الإعدادات، وحط Cloud Name والـ Preset في صفحة الإعدادات هنا.</div>}
        </div>
        {err && <div className="errmsg">{err}</div>}
        {msg && <div className="okmsg">{msg}</div>}
        <div className="row">
          <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : editId ? 'حفظ التعديل' : 'إضافة المنتج'}</button>
          {editId && <button className="btn ghost" onClick={() => { setEditId(null); setForm(empty); }}>إلغاء</button>}
        </div>
      </div>

      <div className="sectiontitle">المنتجات ({products.length})</div>
      {products.length === 0 && <div className="empty">مفيش منتجات لسه</div>}
      {products.map((p) => (
        <div key={p.id} className="card">
          <div className="prodrow">
            <div className="prodthumb" style={p.image ? { backgroundImage: `url(${p.image})` } : {}} />
            <div className="grow">
              <h4 dir="auto">{p.name}</h4>
              {p.specs && <div className="muted" dir="auto">{p.specs}</div>}
              <div className="row" style={{ marginTop: 4, gap: 8 }}>
                <span className="price">{fmtPrice(p.price)} ج.م</span>
                <span className="catbadge">{p.category}</span>
                {p.condition && <span className="muted">({p.condition})</span>}
              </div>
            </div>
            <div className="row">
              <button className="btn small ghost" onClick={() => edit(p)}>تعديل</button>
              <button className="btn small danger" onClick={() => del(p.id)}>مسح</button>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
