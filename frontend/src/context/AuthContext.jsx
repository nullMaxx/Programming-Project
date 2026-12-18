import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "../lib/api";

const AuthContext = createContext(null);

const DEFAULT_PUBLIC_SETTINGS = {
  library_name: "BiblioShelf — UITM Library",
  max_active_loans_per_user: 3,
  default_loan_days: 14,
  reservation_hold_days: 3,
  late_fee_per_day: 0.5,
  allow_self_registration: true,
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [publicSettings, setPublicSettings] = useState(DEFAULT_PUBLIC_SETTINGS);
  const [booting, setBooting] = useState(true);

  const refreshPublicSettings = useCallback(async () => {
    try {
      const settings = await api.getPublicSettings();
      setPublicSettings(settings);
    } catch {
      // Keep fallback settings if offline during boot
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      await refreshPublicSettings();
      const token = getStoredToken();
      if (token) {
        try {
          const me = await api.me();
          if (!cancelled) setUser(me);
        } catch {
          setStoredToken(null);
          if (!cancelled) setUser(null);
        }
      }
      if (!cancelled) setBooting(false);
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [refreshPublicSettings]);

  const login = useCallback(async (email, password) => {
    const res = await api.login({ email, password });
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.register(payload);
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await api.logout();
      }
    } catch {
      // Token may already be expired
    }
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        booting,
        publicSettings,
        login,
        register,
        logout,
        refreshPublicSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
