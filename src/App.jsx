import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { auth, signOut } from './firebase';
import Login from './pages/Login';
import Products from './pages/Products';
import Offers from './pages/Offers';
import Requests from './pages/Requests';
import Codes from './pages/Codes';
import Settings from './pages/Settings';
import Push from './pages/Push';

function Layout({ children }) {
  return (
    <div className="wrap">
      <div className="topbar">
        <h1>لوحة <span>المتخصص Store</span></h1>
        <button className="logoutbtn" onClick={() => signOut(auth)}>تسجيل الخروج</button>
      </div>
      <div className="nav">
        <NavLink to="/requests">الطلبات</NavLink>
        <NavLink to="/products">المنتجات</NavLink>
        <NavLink to="/offers">العروض</NavLink>
        <NavLink to="/codes">أكواد الشبكات</NavLink>
        <NavLink to="/push">الإشعارات</NavLink>
        <NavLink to="/settings">الإعدادات</NavLink>
      </div>
      {children}
    </div>
  );
}

function Protected({ children }) {
  const { user, isAdmin, loading } = useAuth();
  if (loading) return <div className="loading">جاري التحميل…</div>;
  if (!user || !isAdmin) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/requests" element={<Protected><Requests /></Protected>} />
          <Route path="/products" element={<Protected><Products /></Protected>} />
          <Route path="/offers" element={<Protected><Offers /></Protected>} />
          <Route path="/codes" element={<Protected><Codes /></Protected>} />
          <Route path="/settings" element={<Protected><Settings /></Protected>} />
          <Route path="/push" element={<Protected><Push /></Protected>} />
          <Route path="*" element={<Navigate to="/requests" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
