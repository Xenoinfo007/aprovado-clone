import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('aprovado_token');
    if (!token) {
      setLoadingAuth(false);
      return;
    }

    api
      .get('/auth/me')
      .then(({ data }) => setUser(data))
      .catch(() => {
        localStorage.removeItem('aprovado_token');
        setUser(null);
      })
      .finally(() => setLoadingAuth(false));
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('aprovado_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (name, email, password) => {
    const { data } = await api.post('/auth/register', { name, email, password });
    return data; // { requiresVerification, email, message }
  };

  const verifyEmail = async (email, code) => {
    const { data } = await api.post('/auth/verify-email', { email, code });
    localStorage.setItem('aprovado_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const resendCode = async (email) => {
    const { data } = await api.post('/auth/resend-code', { email });
    return data;
  };

  const logout = () => {
    localStorage.removeItem('aprovado_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loadingAuth, login, register, verifyEmail, resendCode, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
