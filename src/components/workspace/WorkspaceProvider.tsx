"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { CORE_DIVISION_IDS } from "@/lib/divisions";
import { useAuth } from "@/components/auth/AuthContext";

export interface WorkspaceConfig {
  workspaceName: string;
  organization: string;
  role: string;
  userName: string;
  userEmail: string;
  connectedSources: string[];
  activeDivisions: string[];
  onboarded: boolean;
}

const STORAGE_KEY = "nexora-workspace-config";
const CONFIG_EVENT = "nexora-workspace-change";

const DEFAULT_CONFIG: WorkspaceConfig = {
  workspaceName: "NEXORA Workspace",
  organization: "Primary Organization",
  role: "Owner",
  userName: "Workspace User",
  userEmail: "",
  connectedSources: [],
  activeDivisions: [
    ...CORE_DIVISION_IDS,
    "twin",
    "security",
    "data",
    "operations",
    "platform",
  ],
  onboarded: false,
};

const DEFAULT_RAW = JSON.stringify(DEFAULT_CONFIG);

function subscribeConfig(callback: () => void) {
  window.addEventListener(CONFIG_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CONFIG_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getConfigSnapshot(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? DEFAULT_RAW;
  } catch {
    return DEFAULT_RAW;
  }
}

function getConfigServerSnapshot(): string {
  return DEFAULT_RAW;
}

interface WorkspaceContextValue {
  config: WorkspaceConfig;
  updateConfig: (patch: Partial<WorkspaceConfig>) => void;
  commandOpen: boolean;
  setCommandOpen: React.Dispatch<React.SetStateAction<boolean>>;
  manualOpen: boolean;
  setManualOpen: React.Dispatch<React.SetStateAction<boolean>>;
  askPrompt: string;
  setAskPrompt: (prompt: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const rawConfig = useSyncExternalStore(
    subscribeConfig,
    getConfigSnapshot,
    getConfigServerSnapshot
  );

  const config = useMemo<WorkspaceConfig>(() => {
    try {
      const parsed = JSON.parse(rawConfig) as Partial<WorkspaceConfig>;
      const merged = { ...DEFAULT_CONFIG, ...parsed };
      if (merged.workspaceName === "Acme Cloud Engineering") {
        merged.workspaceName = DEFAULT_CONFIG.workspaceName;
      }
      if (merged.organization === "Acme Systems") {
        merged.organization = DEFAULT_CONFIG.organization;
      }
      if (merged.userName === "Arjun Menon") {
        merged.userName = DEFAULT_CONFIG.userName;
      }
      if (merged.userEmail === "arjun.menon@nexora.example") {
        merged.userEmail = "";
      }
      if (!merged.onboarded) {
        merged.connectedSources = merged.connectedSources.filter(
          (src) =>
            src !== "github.com/acme-cloud/auth-gateway" &&
            src !== "docs/architecture-adr-bundle.pdf" &&
            src !== "openapi/billing-v3.yaml"
        );
      }
      if (user) {
        if (
          merged.userEmail &&
          merged.userEmail.toLowerCase() !== user.email.toLowerCase()
        ) {
          merged.workspaceName = DEFAULT_CONFIG.workspaceName;
          merged.organization = DEFAULT_CONFIG.organization;
          merged.connectedSources = DEFAULT_CONFIG.connectedSources;
          merged.activeDivisions = DEFAULT_CONFIG.activeDivisions;
          merged.onboarded = DEFAULT_CONFIG.onboarded;
        }
        merged.userName = user.name;
        merged.userEmail = user.email;
        merged.role = user.role.toUpperCase();
      }
      return merged;
    } catch {
      return DEFAULT_CONFIG;
    }
  }, [rawConfig, user]);

  const [commandOpen, setCommandOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [askPrompt, setAskPrompt] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const updateConfig = useCallback((patch: Partial<WorkspaceConfig>) => {
    try {
      const currentRaw = localStorage.getItem(STORAGE_KEY);
      const current = currentRaw
        ? ({ ...DEFAULT_CONFIG, ...JSON.parse(currentRaw) } as WorkspaceConfig)
        : DEFAULT_CONFIG;
      const next = { ...current, ...patch };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(CONFIG_EVENT));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  useEffect(() => {
    if (!user?.userId) return;
    let active = true;
    const activeWsKey = "nexora-active-workspace-id";
    try {
      const prevWsId = localStorage.getItem(activeWsKey);
      if (user.workspaceId && prevWsId && prevWsId !== user.workspaceId) {
        updateConfig({
          workspaceName: DEFAULT_CONFIG.workspaceName,
          organization: DEFAULT_CONFIG.organization,
          userName: user.name,
          userEmail: user.email,
          role: user.role.toUpperCase(),
          connectedSources: DEFAULT_CONFIG.connectedSources,
          activeDivisions: DEFAULT_CONFIG.activeDivisions,
        });
      }
      if (user.workspaceId) {
        localStorage.setItem(activeWsKey, user.workspaceId);
      }
    } catch {
      // Ignore storage errors
    }

    fetch("/api/workspace", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            workspace?: {
              id?: string;
              name?: string;
              organization?: string;
              connectedSources?: string[];
              activeDivisions?: string[];
            };
          } | null
        ) => {
          if (!active || !data?.workspace) return;
          const ws = data.workspace;
          try {
            const currentRaw = localStorage.getItem(STORAGE_KEY);
            const current = currentRaw
              ? ({ ...DEFAULT_CONFIG, ...JSON.parse(currentRaw) } as WorkspaceConfig)
              : DEFAULT_CONFIG;
            const changed =
              (ws.name && current.workspaceName !== ws.name) ||
              (ws.organization && current.organization !== ws.organization) ||
              current.userEmail !== user.email ||
              current.userName !== user.name ||
              current.role !== user.role.toUpperCase();
            if (!changed) return;
            updateConfig({
              workspaceName: ws.name || current.workspaceName,
              organization: ws.organization || current.organization,
              userName: user.name,
              userEmail: user.email,
              role: user.role.toUpperCase(),
              connectedSources: Array.isArray(ws.connectedSources)
                ? ws.connectedSources
                : current.connectedSources,
              activeDivisions: Array.isArray(ws.activeDivisions)
                ? ws.activeDivisions
                : current.activeDivisions,
            });
          } catch {
            // Ignore sync errors
          }
        }
      )
      .catch(() => {
        // Ignore network errors during background workspace hydration
      });
    return () => {
      active = false;
    };
  }, [user?.userId, user?.workspaceId, user?.email, user?.name, user?.role, updateConfig]);

  return (
    <WorkspaceContext.Provider
      value={{
        config,
        updateConfig,
        commandOpen,
        setCommandOpen,
        manualOpen,
        setManualOpen,
        askPrompt,
        setAskPrompt,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return ctx;
}
