import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth, ADMIN_EMAIL, onAuthStateChanged } from './firebase';
const AuthContext = createContext({
  user: null,
  isAdmin: false,
  loading: true
});
export function AuthProvider({
  children
}) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);
  const isAdmin = !!user && user.email === ADMIN_EMAIL;
  return <AuthContext.Provider value={{
    user,
    isAdmin,
    loading
  }}>
      {children}
    </AuthContext.Provider>;
}
export function useAuth() {
  return useContext(AuthContext);
}
