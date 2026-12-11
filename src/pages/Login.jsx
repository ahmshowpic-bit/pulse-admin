import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { auth, googleProvider, signInWithPopup, ADMIN_EMAIL } from '../firebase';
export default function Login() {
  const {
    user,
    isAdmin,
    loading
  } = useAuth();
  const [denied, setDenied] = useState('');
  const navigate = useNavigate();
  if (loading) return <div className="loading">جاري التحميل…</div>;
  if (user && isAdmin) {
    navigate('/requests', {
      replace: true
    });
    return null;
  }
  const login = async () => {
    setDenied('');
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user.email !== ADMIN_EMAIL) {
        setDenied('الحساب ده مش حساب الأدمن. سجل دخول بحسابك.');
      }
    } catch (e) {
      setDenied('تسجيل الدخول ما تمش. حاول تاني.');
    }
  };
  return <div className="loginbox">
      <div className="card">
        <h2>لوحة المتخصص Store</h2>
        <p className="muted">سجل دخول بحساب جوجل بتاعك</p>
        <button className="btn loginbtn" onClick={login}>دخول بحساب جوجل</button>
        {denied && <div className="denied">{denied}</div>}
      </div>
    </div>;
}
