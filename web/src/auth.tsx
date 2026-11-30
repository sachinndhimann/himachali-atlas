import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export interface User { id: string; email: string; name: string | null; picture: string | null; reviewer: boolean }
export interface SavedItem { kind: "entity" | "claim" | "place" | "source"; ref: string; note: string; updated_at: string }

interface Auth {
  /** false when this deployment has no accounts service (static preview, local dev) */
  enabled: boolean;
  clientId: string | null;
  user: User | null;
  saved: SavedItem[];
  signIn: (credential: string) => Promise<void>;
  signOut: () => Promise<void>;
  isSaved: (kind: SavedItem["kind"], ref: string) => SavedItem | undefined;
  save: (kind: SavedItem["kind"], ref: string, note?: string) => Promise<void>;
  unsave: (kind: SavedItem["kind"], ref: string) => Promise<void>;
}

const Ctx = createContext<Auth | null>(null);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api${path}`, { credentials: "same-origin", ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [saved, setSaved] = useState<SavedItem[]>([]);

  const loadSaved = useCallback(async () => {
    try { setSaved((await api<{ items: SavedItem[] }>("/saved")).items); } catch { setSaved([]); }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await api<{ auth: boolean; google_client_id: string | null }>("/config");
        setEnabled(cfg.auth); setClientId(cfg.google_client_id);
        if (!cfg.auth) return;
        const { user } = await api<{ user: User | null }>("/me");
        setUser(user);
        if (user) await loadSaved();
      } catch { setEnabled(false); } // no accounts service here: the atlas still works, signed out
    })();
  }, [loadSaved]);

  const value: Auth = {
    enabled, clientId, user, saved,
    signIn: async (credential) => {
      const { user } = await api<{ user: User }>("/auth/google", { method: "POST", body: JSON.stringify({ credential }) });
      setUser(user); await loadSaved();
    },
    signOut: async () => { await api("/auth/logout", { method: "POST" }); setUser(null); setSaved([]); },
    isSaved: (kind, ref) => saved.find((s) => s.kind === kind && s.ref === ref),
    save: async (kind, ref, note = "") => { await api("/saved", { method: "PUT", body: JSON.stringify({ kind, ref, note }) }); await loadSaved(); },
    unsave: async (kind, ref) => { await api(`/saved/${kind}/${encodeURIComponent(ref)}`, { method: "DELETE" }); await loadSaved(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
