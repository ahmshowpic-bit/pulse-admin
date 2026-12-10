import React, { useEffect } from 'react';
import { useOrphanSweep } from './lib/assets';
import { db, ref, get } from './firebase';
import { rebuildProductsIndex } from './lib/index-cache';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { auth, signOut } from './firebase';
import { Icon } from './icons';
import Login from './pages/Login';
import ErrorBoundary from './components/ErrorBoundary';
import Overview from './pages/Overview';
// تقسيم التحميل: كل صفحة بتتجاب لوحدها أول ما تفتحها (React.lazy)
const Products = React.lazy(() => import('./pages/Products'));
const Offers = React.lazy(() => import('./pages/Offers'));
const Requests = React.lazy(() => import('./pages/Requests'));
const Settings = React.lazy(() => import('./pages/Settings'));
const Push = React.lazy(() => import('./pages/Push'));
const FixBanner = React.lazy(() => import('./pages/FixBanner'));
const Fixes = React.lazy(() => import('./pages/Fixes'));
const ContactSettings = React.lazy(() => import('./pages/ContactSettings'));
const Anime = React.lazy(() => import('./pages/Anime'));
const AnimeEditor = React.lazy(() => import('./pages/AnimeEditor'));

// 6 مجموعات رئيسية، وتحت كل واحدة تبويبات فرعية
const GROUPS = [
  { key: 'today', label: 'اليوم', icon: 'home', to: '/today', subs: [] },
  { key: 'requests', label: 'الطلبات', icon: 'requests', to: '/requests', subs: [] },
  { key: 'store', label: 'المتجر', icon: 'cats', to: '/store/products', subs: [['/store/products', 'المنتجات'], ['/store/offers', 'العروض']] },
  { key: 'anime', label: 'الإعلان', icon: 'bolt', to: '/anime', subs: [] },
  { key: 'services', label: 'الخدمات', icon: 'fix', to: '/services/fix', subs: [['/services/fix', 'بانر الصيانة'], ['/services/fixes', 'الأعطال']] },
  { key: 'contact', label: 'التواصل', icon: 'contact', to: '/contact/status', subs: [['/contact/status', 'حالة المحل'], ['/contact/push', 'إشعارات العملاء']] },
  { key: 'settings', label: 'الإعدادات', icon: 'shield', to: '/settings', subs: [] },
];

// الصفحات اللي بتستفيد من عرض الشاشة الكبيرة (أقسام جنب بعض / معاينة جنب المحرر)
const WIDE = ['/requests', '/store/products', '/anime'];

// مرة واحدة في الجلسة: لو فهرس المنتجات الخفيف مش موجود، بنعمله.
// التطبيق بيقرا الفهرس ده مع الإعدادات بدل جدول المنتجات كامل.
let indexChecked = false;
function useProductsIndexOnce() {
  useEffect(() => {
    if (indexChecked) return;
    indexChecked = true;
    (async () => {
      try {
        const snap = await get(ref(db, 'settings/productsIndex'));
        if (snap.exists()) return;
        const n = await rebuildProductsIndex();
        console.log('[index] built', n);
      } catch (e) {
        console.warn('[index] build failed', (e && e.message) || e);
      }
    })();
  }, []);
}

function Layout({ children }) {
  useProductsIndexOnce();
  const { pathname } = useLocation();
  const group = GROUPS.find((g) => pathname === g.to || pathname.startsWith(`/${g.key}`)) || GROUPS[0];
  const wide = WIDE.some((p) => pathname === p || pathname.startsWith(p + '/'));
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
  const { pathname } = useLocation();
  useOrphanSweep(); // تنظيف أصول Cloudinary اليتيمة: مرة واحدة بعد الدخول
  if (loading) return <div className="loading">جاري التحميل…</div>;
  if (!user || !isAdmin) return <Navigate to="/login" replace />;
  return (
    <Layout>
      <ErrorBoundary key={pathname}>
        <React.Suspense fallback={<div className="loading">جاري فتح الصفحة…</div>}>{children}</React.Suspense>
      </ErrorBoundary>
    </Layout>
  );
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
          <Route path="/anime" element={P(<Anime />)} />
          <Route path="/anime/:id" element={P(<AnimeEditor />)} />
          <Route path="/animations" element={<Navigate to="/anime" replace />} />
          <Route path="/services/fix" element={P(<FixBanner />)} />
          <Route path="/services/fixes" element={P(<Fixes />)} />
          <Route path="/contact/status" element={P(<ContactSettings />)} />
          <Route path="/contact/push" element={P(<Push />)} />
          <Route path="/settings" element={P(<Settings />)} />
          <Route path="/products" element={<Navigate to="/store/products" replace />} />
          <Route path="/offers" element={<Navigate to="/store/offers" replace />} />
          <Route path="/push" element={<Navigate to="/contact/push" replace />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
