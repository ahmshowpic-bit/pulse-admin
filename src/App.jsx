import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { auth, signOut } from './firebase';
import { Icon } from './icons';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Products from './pages/Products';
import Offers from './pages/Offers';
import Requests from './pages/Requests';
import Codes from './pages/Codes';
import Settings from './pages/Settings';
import Push from './pages/Push';
import FixBanner from './pages/FixBanner';
import ContactSettings from './pages/ContactSettings';

// 6 مجموعات رئيسية، وتحت كل واحدة تبويبات فرعية
const GROUPS = [
  { key: 'today', label: 'اليوم', icon: 'home', to: '/today', subs: [] },
  { key: 'requests', label: 'الطلبات', icon: 'requests', to: '/requests', subs: [] },
  { key: 'store', label: 'المتجر', icon: 'cats', to: '/store/products', subs: [['/store/products', 'المنتجات'], ['/store/offers', 'العروض']] },
  { key: 'services', label: 'الخدمات', icon: 'fix', to: '/services/fix', subs: [['/services/fix', 'بانر الصيانة'], ['/services/codes', 'أكواد الشبكات']] },
  { key: 'contact', label: 'التواصل', icon: 'contact', to: '/contact/status', subs: [['/contact/status', 'حالة المحل'], ['/contact/push', 'إشعارات العملاء']] },
  { key: 'settings', label: 'الإعدادات', icon: 'shield', to: '/settings', subs: [] },
];

function Layout({ children }) {
  const { pathname } = useLocation();
  const group = GROUPS.find((g) => pathname === g.to || pathname.startsWith(`/${g.key}`)) || GROUPS[0];
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">المتخصص <span>Store</span></div>
        {GROUPS.map((g) => (
          <NavLink key={g.key} to={g.to} className={`gitem ${group.key === g.key ? 'on' : ''}`}>
            <span className="gic"><Icon name={g.icon} size={20} /></span><span>{g.label}</span>
          </NavLink>
        ))}
        <button className="logoutbtn side-out" onClick={() => signOut(auth)}>تسجيل الخروج</button>
      </aside>
      <main className="main">
        <div className="mhead">
          <h2>{group.label}</h2>
          <button className="logoutbtn top-out" onClick={() => signOut(auth)}>خروج</button>
        </div>
        {group.subs.length > 0 && (
          <div className="subnav">
            {group.subs.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'on' : '')}>{label}</NavLink>)}
          </div>
        )}
        {children}
      </main>
      <nav className="tabbar">
        {GROUPS.map((g) => (
          <NavLink key={g.key} to={g.to} className={group.key === g.key ? 'on' : ''}>
            <span className="gic"><Icon name={g.icon} size={20} /></span><span>{g.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Protected({ children }) {
  const { user, isAdmin, loading } = useAuth();
  if (loading) return <div className="loading">جاري التحميل…</div>;
  if (!user || !isAdmin) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

const P = (el) => <Protected>{el}</Protected>;

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/today" element={P(<Overview />)} />
          <Route path="/requests" element={P(<Requests />)} />
          <Route path="/store/products" element={P(<Products />)} />
          <Route path="/store/offers" element={P(<Offers />)} />
          <Route path="/services/fix" element={P(<FixBanner />)} />
          <Route path="/services/codes" element={P(<Codes />)} />
          <Route path="/contact/status" element={P(<ContactSettings />)} />
          <Route path="/contact/push" element={P(<Push />)} />
          <Route path="/settings" element={P(<Settings />)} />
          <Route path="/products" element={<Navigate to="/store/products" replace />} />
          <Route path="/offers" element={<Navigate to="/store/offers" replace />} />
          <Route path="/codes" element={<Navigate to="/services/codes" replace />} />
          <Route path="/push" element={<Navigate to="/contact/push" replace />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
