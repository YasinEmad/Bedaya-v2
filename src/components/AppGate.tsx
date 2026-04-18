import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { setUnauthorizedHandler } from '../lib/api';
import { RealtimeSync } from '../RealtimeSync';
import { useDailyTokenRefresh } from '../hooks/useDailyTokenRefresh';
import App from '../App';
import { LoginPage } from './LoginPage';
import { useAuthSession } from "../lib/auth";

function AuthenticatedShell() {
  useDailyTokenRefresh();
  return (
    <>
      <RealtimeSync />
      <App />
    </>
  );
}

function AppGateInner() {
  const navigate = useNavigate();
  const { status, initializeAuth, logout } = useAuthSession();

  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout().then(() => {
        navigate('/login', { replace: true });
      });
    });
    return () => {
      setUnauthorizedHandler(() => undefined);
    };
  }, [logout, navigate]);

  if (status === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-green-600" />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={status === 'authenticated' ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/*"
        element={
          status === 'authenticated' ? (
            <AuthenticatedShell />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  );
}

export function AppGate() {
  return (
    <BrowserRouter>
      <AppGateInner />
    </BrowserRouter>
  );
}
