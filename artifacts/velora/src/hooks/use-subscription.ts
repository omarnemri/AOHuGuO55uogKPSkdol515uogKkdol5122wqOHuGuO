import { useEffect, useState, useCallback } from "react";

export type SubscriptionStatus = "loading" | "active" | "inactive";

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  expiresAt: string | null;
  isActive: boolean;
  isTrial: boolean;
  isPaidActive: boolean;
  refetch: () => void;
}

export function useSubscription(): SubscriptionInfo {
  const [status, setStatus] = useState<SubscriptionStatus>("loading");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [isTrial, setIsTrial] = useState(false);
  const [isPaidActive, setIsPaidActive] = useState(false);

  const fetchStatus = useCallback(() => {
    fetch("/api/subscriptions/status", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        setStatus(d.isActive ? "active" : "inactive");
        setExpiresAt(d.expiresAt ?? null);
        setIsTrial(d.isTrial ?? false);
        setIsPaidActive(d.isActive && !d.isTrial);
      })
      .catch(() => setStatus("inactive"));
  }, []);

  useEffect(() => {
    fetchStatus();
    const id = setInterval(fetchStatus, 60 * 1000);
    return () => clearInterval(id);
  }, [fetchStatus]);

  return {
    status,
    expiresAt,
    isActive: status === "active",
    isTrial,
    isPaidActive,
    refetch: fetchStatus,
  };
}
