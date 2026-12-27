"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { UserRole } from "@/lib/auth-crypto";

export interface WorkspaceMembership {
  id: string;
  name: string;
  organization: string;
  role: UserRole;
}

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
  samlConfigured?: boolean;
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
  workspaces: WorkspaceMembership[];
  providers: ProviderStatus | null;
  refreshAuth: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceMembership[]>([]);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: AuthUser | null;
        workspaces?: WorkspaceMembership[];
        providers?: ProviderStatus | null;
      };
      setUser(data.authenticated && data.user ? data.user : null);
      setWorkspaces(
        data.authenticated && Array.isArray(data.workspaces) ? data.workspaces : []
      );
      if (data.providers) setProviders(data.providers);
    } catch {
      setUser(null);
      setWorkspaces([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const loadSessionWithWakeup = async (attempt: number) => {
      if (attempt === 0) {
        fetch("/api/health", { cache: "no-store" }).catch(() => {});
      }
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: AuthUser | null;
          workspaces?: WorkspaceMembership[];
          providers?: ProviderStatus | null;
        };
        if (!active) return;
        setUser(data.authenticated && data.user ? data.user : null);
        setWorkspaces(
          data.authenticated && Array.isArray(data.workspaces)
            ? data.workspaces
            : []
        );
        if (data.providers) setProviders(data.providers);
        setLoading(false);
      } catch {
        if (!active) return;
        if (attempt < 12) {
          retryTimer = setTimeout(() => loadSessionWithWakeup(attempt + 1), 4000);
        } else {
          setUser(null);
          setWorkspaces([]);
          setLoading(false);
        }
      }
    };

    loadSessionWithWakeup(0);

    const keepAlive = setInterval(() => {
      fetch("/api/health", { cache: "no-store" }).catch(() => {});
    }, 8 * 60 * 1000);

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(keepAlive);
    };
  }, []);

  const switchWorkspace = useCallback(async (workspaceId: string) => {
    try {
      const res = await fetch("/api/auth/switch-workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as {
        ok?: boolean;
        user?: AuthUser;
        workspaces?: WorkspaceMembership[];
      };
      if (data.ok && data.user) {
        setUser(data.user);
        if (Array.isArray(data.workspaces)) {
          setWorkspaces(data.workspaces);
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWorkspaces([]);
    const loginUrl = new URL("/login", window.location.origin);
    window.location.assign(loginUrl.toString());
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        workspaces,
        providers,
        refreshAuth,
        switchWorkspace,
        logout,
      }}
    >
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
