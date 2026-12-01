import React from 'react';

// أيقونات خطية موحدة (SVG) بدل الإيموجي
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const P = {
  home: <><path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></>,
  cats: <><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></>,
  services: <><path d="M20 7.5H6a2.5 2.5 0 010-5h12.5v5" /><rect x="3" y="7.5" width="18" height="12.5" rx="2.5" /><circle cx="16.5" cy="13.7" r="1.1" fill="currentColor" stroke="none" /></>,
  fix: <path d="M14.7 6.3a4 4 0 005 5L21 12.6 12.6 21a2.1 2.1 0 01-3-3L18 9.6 16.7 8.3zM9 5l-2 2 3 3 2-2z" />,
  requests: <><rect x="5" y="4" width="14" height="17" rx="2.5" /><path d="M9 4.5V3h6v1.5" /><path d="M9 10h6M9 14h6M9 18h3.5" /></>,
  contact: <path d="M21 11.5a8.5 8.5 0 01-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1121 11.5z" />,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 8l9 6 9-6" /></>,
  topup: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M12 17v-6M9.5 13.5L12 11l2.5 2.5" /></>,
  renew: <path d="M20 11a8 8 0 00-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0014 4.5L20 15M20 20v-5h-5" />,
  codes: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" /></>,
  shield: <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z" />,
  wallet: <><path d="M20 7.5H6a2.5 2.5 0 010-5h12.5v5" /><rect x="3" y="7.5" width="18" height="12.5" rx="2.5" /></>,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
  cash: <><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /></>,
  battery: <><rect x="2.5" y="7" width="17" height="10" rx="2.5" /><path d="M22 10.5v3" /></>,
  chip: <><rect x="6" y="6" width="12" height="12" rx="2" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  back: <path d="M9 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" /></>,
  phoneNew: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.8" /><path d="M10.5 18.5h3" /></>,
  recycle: <><path d="M7 19l-3-5 3-5M17 5l3 5-3 5" /><path d="M10 5h4M10 19h4" /></>,
  ask: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 17h.01" /></>,
};

export function Icon({ name, size = 22, style }) {
  return <svg {...base} width={size} height={size} style={style}>{P[name]}</svg>;
}

// مربع أيقونة ملوّن
export function IconTile({ name, color, size = 52, icon = 26 }) {
  return (
    <div className="itile" style={{ width: size, height: size, background: `${color}1F`, color }}>
      <Icon name={name} size={icon} />
    </div>
  );
}
