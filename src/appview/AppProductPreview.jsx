import React from 'react';
import { ProductCard } from './components/Products';
import ProductDetails from './components/ProductDetails';
import { DEFAULT_SETTINGS } from './defaults';
import './appview.css';

/* معاينة المنتج بنفس مكوّنات التطبيق: الكارت + صفحة التفاصيل، بنفس الأنماط بالظبط.
   اللي بيتكتب في الفورم بيظهر هنا زي ما العميل هيشوفه. */
export default function AppProductPreview({ form, settings, compact }) {
  const p = {
    name: form.name || 'اسم المنتج',
    price: form.price || '0',
    specs: form.specs,
    condition: form.condition,
    category: form.category,
    image: form.image,
    storage: form.storage,
    ram: form.ram,
    screen: form.screen,
    chipset: form.chipset,
    color: form.color,
    warranty: form.warranty,
    battery: form.battery,
    details: form.details,
  };
  const st = settings || DEFAULT_SETTINGS;
  return (
    <div className={`pvapp${compact ? ' compact' : ''}`}>
      <div className="pvapp-title">كده هيظهر في التطبيق</div>
      <div className="pvapp-phone">
        <div className="appview">
          <div className="grid">
            <ProductCard p={p} onOrder={() => {}} onOpen={() => {}} />
          </div>
          <ProductDetails p={p} settings={st} onBack={() => {}} onOrder={() => {}} />
        </div>
      </div>
      <div className="pvapp-note">نفس كود التطبيق — مفيش رسمة لوحدها.</div>
    </div>
  );
}
