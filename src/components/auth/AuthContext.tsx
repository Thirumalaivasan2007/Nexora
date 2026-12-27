"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { UserRole } from "@/lib/auth-crypto";

export interface AuthUser {
  userId: string;
  workspaceId?: string;
  email: string;
  name: string;
  role: UserRole;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  provider: string;
}

export interface ProviderStatus {
  password: boolean;
  emailOtp: boolean;
  totpMfa: boolean;
  smtpConfigured: boolean;
  oauth: {
    google: boolean;
    github: boolean;
    microsoft: boolean;
    oidc: boolean;
    oidcName: string;
  };
  samlConnections: Array<{
    id: string;
    name: string;
    domain: string;
    defaultRole: UserRole;
  }>;
}

interface AuthContextValue {
  loading: boolean;
  user: AuthUser | null;
  providers: ProviderStatus | null;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: AuthUser | null;
        providers?: ProviderStatus | null;
      };
      setUser(data.authenticated && data.user ? data.user : null);
      if (data.providers) setProviders(data.providers);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then(
        (data: {
          authenticated?: boolean;
          user?: AuthUser | null;
          providers?: ProviderStatus | null;
        }) => {
          if (!active) return;
          setUser(data.authenticated && data.user ? data.user : null);
          if (data.providers) setProviders(data.providers);
        }
      )
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    const loginUrl = new URL("/login", window.location.origin);
    window.location.assign(loginUrl.toString());
  }, []);

  return (
    <AuthContext.Provider value={{ loading, user, providers, refreshAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
