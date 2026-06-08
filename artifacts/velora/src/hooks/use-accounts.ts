import { useState, useCallback } from "react";

export interface SavedAccount {
  username: string;
  email: string | null;
  id: number;
  savedAt: number;
}

const STORAGE_KEY = "velora_saved_accounts";

function loadAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedAccount[];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: SavedAccount[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
}

export function useAccounts() {
  const [accounts, setAccounts] = useState<SavedAccount[]>(() => loadAccounts());

  const addAccount = useCallback((account: SavedAccount) => {
    setAccounts((prev) => {
      const filtered = prev.filter((a) => a.id !== account.id);
      const updated = [{ ...account, savedAt: Date.now() }, ...filtered].slice(0, 5);
      saveAccounts(updated);
      return updated;
    });
  }, []);

  const removeAccount = useCallback((id: number) => {
    setAccounts((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      saveAccounts(updated);
      return updated;
    });
  }, []);

  const refreshAccounts = useCallback(() => {
    setAccounts(loadAccounts());
  }, []);

  return { accounts, addAccount, removeAccount, refreshAccounts };
}
