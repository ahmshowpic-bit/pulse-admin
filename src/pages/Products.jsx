import React, { useMemo, useState } from 'react';
import { db, ref, push, set, update, remove } from '../firebase';
import { useNode } from '../hooks';
import { usePagedNode, bumpStat, tmo } from '../lib/feed';
import { safeImage } from '../lib/util';
import { CATEGORIES, DEVICE_TYPES, fmtPrice, catLabel } from '../defaults';
import AppProductPreview from '../appview/AppProductPreview';
import ImageUploader from '../components/ImageUploader';
import { deletePhotos } from '../lib/upload';

export default function Products() {
  const settings = useNode('settings', null);
  const { items: products, hasMore, loadMore, upsertLocal, removeLocal } = usePagedNode('products');

  const empty = { name: '', category: CATEGORIES[0], price: '', specs: '', image: '', imagePublicId: '', condition: '', deviceType: DEVICE_TYPES[0], storage: '', ram: '', screen: '', chipset: '', color: '', warranty: '', battery: '', details: '' };
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedPid, setSavedPid] = useState(''); // الصورة المحفوظة فعلًا للمنتج اللي بيتعدّل
  const [formOpen, setFormOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [previewId, setPreviewId] = useState(''); // معاينة منتج من القايمة

  const canUpload = settings && settings.cloudName && settings.uploadPreset;

  // لما صورة جديدة تترفع: لو فيه صورة مرفوعة قبلها ومش محفوظة نمسحها (مفيش صور يتيمة)
  const onUploaded = (up) => {
    setForm((f) => {
      if (f.imagePublicId && f.imagePublicId !== savedPid) deletePhotos([f.imagePublicId]);
      return { ...f, image: up.url, imagePublicId: up.publicId };
    });
    setMsg('اترفعت الصورة ✓');
  };
  const discardUnsaved = () => { if (form.imagePublicId && form.imagePublicId !== savedPid) deletePhotos([form.imagePublicId]); };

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
        if (savedPid && savedPid !== data.imagePublicId) deletePhotos([savedPid]);
        upsertLocal(editId, { ...data, createdAt: (products.find((x) => x.id === editId) || {}).createdAt || Date.now() });
      } else {
        const k = push(ref(db, 'products')).key;
        await tmo(set(ref(db, `products/${k}`), { ...data, createdAt: Date.now() }), 20000, 'save');
        upsertLocal(k, { ...data, createdAt: Date.now() });
        bumpStat('products', products.length + 1);
      }
      await set(ref(db, 'settings/versions/products'), Date.now());
      setForm(empty); setEditId(null); setSavedPid(''); setMsg('اتحفظ ✓');
      setTimeout(() => setMsg(''), 3000);
    } catch (ex) { setErr(/timeout/.test(String(ex && ex.message)) ? 'الاتصال بقاعدة البيانات بطيء أو متحجب. جرّب شبكة تانية وحاول.' : 'الحفظ ما تمش. حاول تاني.'); }
    setBusy(false);
  };

  const edit = (p) => {
    discardUnsaved();
    setEditId(p.id); setSavedPid(p.imagePublicId || '');
    setForm({ ...empty, ...Object.fromEntries(Object.keys(empty).map((k) => [k, p[k] == null ? empty[k] : p[k]])), category: p.category || CATEGORIES[0], condition: p.condition || '' });
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const del = async (p) => {
    if (!window.confirm('متأكد إنك عايز تمسح المنتج ده؟ الصورة كمان هتتمسح لو المسح التلقائي متفعّل.')) return;
    await remove(ref(db, `products/${p.id}`));
    await removeLocal(p.id);
    bumpStat('products', Math.max(0, products.length - 1));
    await set(ref(db, 'settings/versions/products'), Date.now());
    const r = await deletePhotos([p.imagePublicId]);
    setMsg(r && r.deleted ? 'اتمسح المنتج والصورة ✓' : !p.imagePublicId ? 'اتمسح المنتج ✓ (مفيش معرّف للصورة، امسحها من Cloudinary لو عايز)' : r && r.failed ? `اتمسح المنتج ✓ لكن مسح الصورة فشل${r.status ? ' (' + r.status + ')' : ''}` : 'اتمسح المنتج ✓ (الصورة فضلت: المسح التلقائي مش متفعّل)');
    setTimeout(() => setMsg(''), 5000);
  };

  // الأقسام: أقسام التطبيق الأربعة بالترتيب، وأي قسم تاني موجود في البيانات بيظهر في الآخر
  const sections = useMemo(() => {
    const keys = [...CATEGORIES];
    products.forEach((p) => { const c = p.category || ''; if (c && !keys.includes(c)) keys.push(c); });
    return keys.map((k) => ({
      key: k,
      label: catLabel(k),
      rows: products.filter((p) => (p.category || '') === k),
    }));
  }, [products]);
  const [folded, setFolded] = useState({});

  return (
    <>
      <div className="pagehead">
        <div>
          <h3>المنتجات ({products.length})</h3>
          <div className="muted">مقسّمة على أقسام التطبيق — كل قسم في كارت لوحده.</div>
        </div>
        <button className="btn" onClick={() => { setFormOpen((v) => !v); if (!editId) setForm(empty); }}>{formOpen ? 'قفل الفورم' : '+ منتج جديد'}</button>
      </div>

      {formOpen && (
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
          <div style={{ marginTop: 8 }}>
            <ImageUploader cloudName={settings && settings.cloudName} uploadPreset={settings && settings.uploadPreset} outW={1000} outH={1000} label="رفع صورة" onUploaded={onUploaded} onMessage={setErr} />
          </div>
          {!canUpload && <div className="hint" style={{ marginTop: 6 }}>عشان ترفع الصور من اللوحة: اعمل حساب مجاني على Cloudinary (cloudinary.com)، اعمل Unsigned Upload Preset من الإعدادات، وحط Cloud Name والـ Preset في صفحة الإعدادات هنا.</div>}
        </div>
        {err && <div className="errmsg">{err}</div>}
        {msg && <div className="okmsg">{msg}</div>}
        <div className="row">
          <button className="btn" onClick={save} disabled={busy}>{busy ? 'جاري الحفظ…' : editId ? 'حفظ التعديل' : 'إضافة المنتج'}</button>
          {editId && <button className="btn ghost" onClick={() => { discardUnsaved(); setEditId(null); setSavedPid(''); setForm(empty); }}>إلغاء</button>}
        </div>
      </div>
      <AppProductPreview form={form} settings={settings} />
      </div>
      )}

      {products.length === 0 && <div className="empty">مفيش منتجات لسه</div>}

      <div className="sections">
        {sections.map((sec) => (
          <section key={sec.key} className={`gcard ${folded[sec.key] ? 'folded' : ''}`}>
            <div className="ghead" role="button" onClick={() => setFolded((f) => ({ ...f, [sec.key]: !f[sec.key] }))}>
              <b>{sec.label}</b>
              <span className="gcount">{sec.rows.length}</span>
              <span className="gchev">{folded[sec.key] ? '▸' : '▾'}</span>
            </div>
            {!folded[sec.key] && (
              <div className="gbody">
                {sec.rows.length === 0 && <div className="gempty">مفيش منتجات في القسم ده</div>}
                {sec.rows.map((p) => (
                  <div key={p.id}>
                  <div className="pitem">
                    <div className="prodthumb" style={safeImage(p.image) ? { backgroundImage: `url(${safeImage(p.image)})` } : {}} />
                    <div className="grow">
                      <h4 dir="auto">{p.name}</h4>
                      {p.specs && <div className="muted" dir="auto">{p.specs}</div>}
                      <div className="row" style={{ marginTop: 4, gap: 8 }}>
                        <span className="price">{fmtPrice(p.price)} ج.م</span>
                      </div>
                    </div>
                    <div className="row">
                      <button className="btn small ghost" onClick={() => setPreviewId((v) => (v === p.id ? '' : p.id))}>{previewId === p.id ? 'قفل' : 'معاينة'}</button>
                      <button className="btn small ghost" onClick={() => edit(p)}>تعديل</button>
                      <button className="btn small danger" onClick={() => del(p)}>مسح</button>
                    </div>
                  </div>
                  {previewId === p.id && (
                    <div className="rowprev"><AppProductPreview form={p} settings={settings} compact /></div>
                  )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
      {hasMore && products.length > 0 && <button className="more" onClick={loadMore}>عرض المزيد <span>(١٠ كل مرة)</span></button>}
    </>
  );
}
