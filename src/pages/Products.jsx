import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove, auth } from '../firebase';
import { useNode } from '../hooks';
import { usePagedNode, bumpStat, tmo } from '../lib/feed';
import { safeImage } from '../lib/util';
import { CATEGORIES, DEVICE_TYPES, fmtPrice } from '../defaults';
import { ProductPreview } from '../Preview';

// رفع صورة على Cloudinary بالـ unsigned preset المحفوظ في الإعدادات
export async function uploadToCloudinary(file, cloudName, uploadPreset) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok || !data.secure_url) throw new Error(data.error?.message || 'upload failed');
  return { url: data.secure_url, publicId: data.public_id || '' };
}

// مسح الصور من Cloudinary عن طريق فانكشن السيرفر. لو سر Cloudinary مش متظبط على Vercel بترجع skipped ومفيش خطأ.
async function deletePhotos(publicIds) {
  const ids = (publicIds || []).filter(Boolean);
  if (!ids.length) return { skipped: true };
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch('/api/delete-photos', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ publicIds: ids }) });
    return await res.json().catch(() => ({ skipped: true }));
  } catch (e) { return { skipped: true }; }
}

export default function Products() {
  const settings = useNode('settings', null);
  const { items: products, hasMore, loadMore, upsertLocal, removeLocal } = usePagedNode('products');

  const empty = { name: '', category: CATEGORIES[0], price: '', specs: '', image: '', imagePublicId: '', condition: '', deviceType: DEVICE_TYPES[0], storage: '', ram: '', screen: '', chipset: '', color: '', warranty: '', battery: '', details: '' };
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
      const up = await uploadToCloudinary(file, settings.cloudName, settings.uploadPreset);
      setForm((f) => ({ ...f, image: up.url, imagePublicId: up.publicId }));
      setMsg('اترفعت الصورة ✓');
    } catch (ex) {
      setErr('رفع الصورة ما تمش. اتأكد من الـ Preset إنه Unsigned.');
    }
    setUploading(false);
    e.target.value = '';
  };

  const used = form.category === 'موبايلات مستعملة';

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
        imagePublicId: form.image.trim() ? form.imagePublicId : '',
        condition: used ? 'مستعمل' : 'جديد',
        deviceType: form.deviceType,
        storage: form.storage.trim(), ram: form.ram.trim(), screen: form.screen.trim(), chipset: form.chipset.trim(),
        color: form.color.trim(), warranty: form.warranty.trim(), details: form.details.trim(),
        battery: used ? String(form.battery).replace(/[^0-9]/g, '') : '',
      };
      if (editId) {
        await tmo(update(ref(db, `products/${editId}`), data), 20000, 'save');
        upsertLocal(editId, { ...data, createdAt: (products.find((x) => x.id === editId) || {}).createdAt || Date.now() });
      } else {
        const k = push(ref(db, 'products')).key;
        await tmo(set(ref(db, `products/${k}`), { ...data, createdAt: Date.now() }), 20000, 'save');
        upsertLocal(k, { ...data, createdAt: Date.now() });
        bumpStat('products', products.length + 1);
      }
      await set(ref(db, 'settings/versions/products'), Date.now());
      setForm(empty); setEditId(null); setMsg('اتحفظ ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (ex) { setErr(/timeout/.test(String(ex && ex.message)) ? 'الاتصال بقاعدة البيانات بطيء أو متحجب. جرّب شبكة تانية وحاول.' : 'الحفظ ما تمش. حاول تاني.'); }
    setBusy(false);
  };

  const edit = (p) => {
    setEditId(p.id);
    setForm({ ...empty, ...Object.fromEntries(Object.keys(empty).map((k) => [k, p[k] == null ? empty[k] : p[k]])), category: p.category || CATEGORIES[0], condition: p.condition || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const del = async (p) => {
    if (!window.confirm('متأكد إنك عايز تمسح المنتج ده؟ الصورة كمان هتتمسح لو المسح التلقائي متفعّل.')) return;
    await remove(ref(db, `products/${p.id}`));
    await removeLocal(p.id);
    bumpStat('products', Math.max(0, products.length - 1));
    await set(ref(db, 'settings/versions/products'), Date.now());
    const r = await deletePhotos([p.imagePublicId]);
    setMsg(r && r.deleted ? 'اتمسح المنتج والصورة ✓' : p.imagePublicId && r && r.skipped ? 'اتمسح المنتج ✓ (الصورة فضلت على Cloudinary: المسح التلقائي مش متفعّل لسه)' : 'اتمسح المنتج ✓');
    setTimeout(() => setMsg(''), 5000);
  };

  return (
    <>
      <div className="pvwrap">
      <div className="formcard">
        <h3>{editId ? 'تعديل منتج' : 'إضافة منتج جديد'}</h3>
        <div className="muted">كل خانة هنا بتظهر للعميل في التطبيق، والمعاينة جنبك بتتحدث وانت بتكتب.</div>
        <div className="grid2">
          <div>
            <label className="flabel">اسم المنتج *</label>
            <input className="finput" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: iPhone 12" />
            <div className="fhint">الاسم اللي العميل بيقراه في الكارت.</div>
          </div>
          <div>
            <label className="flabel">السعر (ج.م) *</label>
            <input className="finput" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="مثال: 22000" />
            <div className="fhint">السعر بالجنيه، من غير كلمة ج.م.</div>
          </div>
        </div>
        <div className="grid2">
          <div>
            <label className="flabel">القسم</label>
            <select className="finput" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="fhint">القسم اللي المنتج بيتحسب فيه في التطبيق.</div>
          </div>
          <div>
            <label className="flabel">نوع الجهاز</label>
            <select className="finput" value={form.deviceType} onChange={(e) => setForm({ ...form, deviceType: e.target.value })}>
              {DEVICE_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="fhint">نوع الجهاز، بيظهر في تفاصيل المنتج.</div>
          </div>
        </div>
        <div className="grid2">
          <div><label className="flabel">التخزين</label><input className="finput" value={form.storage} onChange={(e) => setForm({ ...form, storage: e.target.value })} placeholder="128 جيجا" /></div>
          <div><label className="flabel">الرام</label><input className="finput" value={form.ram} onChange={(e) => setForm({ ...form, ram: e.target.value })} placeholder="6 جيجا" /></div>
          <div><label className="flabel">الشاشة</label><input className="finput" value={form.screen} onChange={(e) => setForm({ ...form, screen: e.target.value })} placeholder="6.1 بوصة OLED" /></div>
          <div><label className="flabel">المعالج</label><input className="finput" value={form.chipset} onChange={(e) => setForm({ ...form, chipset: e.target.value })} placeholder="A15 Bionic" /></div>
          <div><label className="flabel">اللون</label><input className="finput" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} placeholder="أسود" /></div>
          <div><label className="flabel">{used ? 'الضمان (اختياري)' : 'الضمان'}</label><input className="finput" value={form.warranty} onChange={(e) => setForm({ ...form, warranty: e.target.value })} placeholder={used ? 'ضمان المحل 3 شهور' : 'سنة من الوكيل'} /></div>
          {used && <div><label className="flabel">صحة البطارية (%)</label><input className="finput" inputMode="numeric" value={form.battery} onChange={(e) => setForm({ ...form, battery: e.target.value })} placeholder="89" /></div>}
        </div>
        <div>
          <label className="flabel">تفاصيل إضافية (اختياري)</label>
          <textarea className="finput" rows={3} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder={used ? 'حالة الجهاز، الخدوش، الملحقات اللي معاه…' : 'ملحقات، عرض، أي حاجة تهم العميل'} />
          <div className="fhint">بيظهر في صفحة تفاصيل المنتج تحت المواصفات.</div>
        </div>
        <div>
          <label className="flabel">مواصفات مختصرة</label>
          <input className="finput" value={form.specs} onChange={(e) => setForm({ ...form, specs: e.target.value })} placeholder="128 جيجا • بطارية 89%" />
          <div className="fhint">سطر قصير تحت اسم المنتج في الكارت (مثال: 128 جيجا • رام 6).</div>
        </div>
        <div>
          <label className="flabel">الصورة</label>
          <div className="row">
            <input className="finput grow" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="رابط صورة أو ارفع من جهازك ←" />
          </div>
          <div className="fhint">صورة المنتج. لو سبتها فاضية بيظهر مكان فاضي مكانها.</div>
          <div className="row" style={{ marginTop: 8 }}>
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
      <ProductPreview form={form} />
      </div>

      <div className="sectiontitle">المنتجات ({products.length})</div>
      {products.length === 0 && <div className="empty">مفيش منتجات لسه</div>}
      {products.map((p) => (
        <div key={p.id} className="card">
          <div className="prodrow">
            <div className="prodthumb" style={safeImage(p.image) ? { backgroundImage: `url(${safeImage(p.image)})` } : {}} />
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
              <button className="btn small danger" onClick={() => del(p)}>مسح</button>
            </div>
          </div>
        </div>
      ))}
      {hasMore && products.length > 0 && <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>}
    </>
  );
}
