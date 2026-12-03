import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { auth, signOut } from './firebase';
import { Icon } from './icons';
import Login from './pages/Login';
import Overview from './pages/Overview';
// تقسيم التحميل: كل صفحة بتتجاب لوحدها أول ما تفتحها (React.lazy)
const Products = React.lazy(() => import('./pages/Products'));
const Offers = React.lazy(() => import('./pages/Offers'));
const Requests = React.lazy(() => import('./pages/Requests'));
const Codes = React.lazy(() => import('./pages/Codes'));
const Settings = React.lazy(() => import('./pages/Settings'));
const Push = React.lazy(() => import('./pages/Push'));
const FixBanner = React.lazy(() => import('./pages/FixBanner'));
const Fixes = React.lazy(() => import('./pages/Fixes'));
const ContactSettings = React.lazy(() => import('./pages/ContactSettings'));
const AppPreview = React.lazy(() => import('./pages/AppPreview'));

// 6 مجموعات رئيسية، وتحت كل واحدة تبويبات فرعية
const GROUPS = [
  { key: 'today', label: 'اليوم', icon: 'home', to: '/today', subs: [] },
  { key: 'requests', label: 'الطلبات', icon: 'requests', to: '/requests', subs: [] },
  { key: 'store', label: 'المتجر', icon: 'cats', to: '/store/products', subs: [['/store/products', 'المنتجات'], ['/store/offers', 'العروض'], ['/store/preview', 'معاينة التطبيق']] },
  { key: 'services', label: 'الخدمات', icon: 'fix', to: '/services/fix', subs: [['/services/fix', 'بانر الصيانة'], ['/services/fixes', 'الأعطال'], ['/services/codes', 'أكواد الشبكات']] },
  { key: 'contact', label: 'التواصل', icon: 'contact', to: '/contact/status', subs: [['/contact/status', 'حالة المحل'], ['/contact/push', 'إشعارات العملاء']] },
  { key: 'settings', label: 'الإعدادات', icon: 'shield', to: '/settings', subs: [] },
];

// الصفحات اللي بتستفيد من عرض الشاشة الكبيرة (أقسام جنب بعض / معاينة جنب المحرر)
const WIDE = ['/requests', '/store/products', '/store/preview'];

function Layout({ children }) {
  const { pathname } = useLocation();
  const group = GROUPS.find((g) => pathname === g.to || pathname.startsWith(`/${g.key}`)) || GROUPS[0];
  const wide = WIDE.includes(pathname);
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
      <main className={`main ${wide ? 'wide' : ''}`}>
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
  return <Layout><React.Suspense fallback={<div className="loading">جاري فتح الصفحة…</div>}>{children}</React.Suspense></Layout>;
}

const P = (el) => <Protected>{el}</Protected>;

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* كل المسارات اللي تحت Suspense بتقسّم حزمة الجافاسكربت */}
          <Route path="/login" element={<Login />} />
          <Route path="/today" element={P(<Overview />)} />
          <Route path="/requests" element={P(<Requests />)} />
          <Route path="/store/products" element={P(<Products />)} />
          <Route path="/store/offers" element={P(<Offers />)} />
          <Route path="/store/preview" element={P(<AppPreview />)} />
          <Route path="/services/fix" element={P(<FixBanner />)} />
          <Route path="/services/fixes" element={P(<Fixes />)} />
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
