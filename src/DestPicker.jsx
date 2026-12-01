import React from 'react';
import { DESTS } from './defaults';

// اختيار الصفحة اللي يفتحها العميل لما يدوس على الإشعار أو العرض
export default function DestPicker({ value, onChange, label = 'لما العميل يدوس يروح فين؟' }) {
  return (
    <div>
      <label className="flabel">{label}</label>
      <select className="finput" value={value || ''} onChange={(e) => onChange(e.target.value)}>
        {DESTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </div>
  );
}
