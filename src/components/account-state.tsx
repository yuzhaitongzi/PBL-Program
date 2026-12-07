"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ACCOUNT_PATH, PROGRESS_PATH, type AccountSnapshot, type AccountUser,
} from "@/lib/account-contract";

const LEGACY_PROGRESS_KEY = "et.completed.v1";
const empty: AccountSnapshot = { user: null, completedSections: [] };
type ProgressAction =
  | { action: "mark"; sectionId: string; completed: boolean }
  | { action: "reset" }
  | { action: "import"; sectionIds: string[] };

export async function accountRequest<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    cache: "no-store",
  } : { cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error ?? data?.message ?? "暂时无法连接账号服务，请重试。");
  }
  return data as T;
}

const AccountContext = createContext<{
  user: AccountUser | null;
  completedSections: string[];
  legacyCount: number;
  pending: boolean;
  error: string;
  changeProgress: (action: ProgressAction) => Promise<boolean>;
  importProgress: () => Promise<void>;
} | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState(empty);
  const [legacy, setLegacy] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  useEffect(() => {
    let current = true;
    accountRequest<AccountSnapshot>(ACCOUNT_PATH).then((data) => {
      if (!current) return;
      setSnapshot(data);
      try {
        const saved = JSON.parse(localStorage.getItem(LEGACY_PROGRESS_KEY) ?? "[]");
        if (Array.isArray(saved)) {
          setLegacy([...new Set(saved.filter((id): id is string => typeof id === "string" && /^s\d+\.\d+$/.test(id)))]);
        }
      } catch {
        // A browser without local storage can still use the account progress.
      }
    }).catch((err: Error) => {
      if (current) setError(err.message);
    });
    return () => { current = false; };
  }, []);

  async function changeProgress(action: ProgressAction) {
    if (!snapshot.user || busy.current) return false;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const result = await accountRequest<Pick<AccountSnapshot, "completedSections">>(PROGRESS_PATH, {
        ...action, userId: snapshot.user.id,
      });
      setSnapshot((previous) => ({ ...previous, completedSections: result.completedSections }));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存进度失败，请重试。");
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <AccountContext.Provider value={{
      ...snapshot,
      legacyCount: legacy.length,
      pending,
      error,
      changeProgress,
      importProgress: async () => {
        if (legacy.length && await changeProgress({ action: "import", sectionIds: legacy })) {
          try { localStorage.removeItem(LEGACY_PROGRESS_KEY); } catch { /* Already saved in D1. */ }
          setLegacy([]);
        }
      },
    }}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error("AccountProvider is missing");
  return account;
}
