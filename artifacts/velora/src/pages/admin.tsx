import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { useColors } from "@/hooks/use-colors";

type Thread = {
  id: number; userId: number; username: string; subject: string;
  status: string; createdAt: string; updatedAt: string; unreadCount: number;
};

type SupportMessage = {
  id: number; threadId: number; senderType: "user" | "admin";
  content: string; createdAt: string;
};

type AdminUser = {
  id: number; username: string; email: string | null; role: string;
  adminRole: string | null;
  level: string; subscriptionStatus: string; subscriptionExpiresAt: string | null;
  trialExpiresAt: string | null; activationKeyUsed: string | null;
  bannedAt: string | null; createdAt: string;
  phoneNumber: string | null; phoneVerified: boolean;
  isActive: boolean; isTrial: boolean; isPaid: boolean; isBanned: boolean;
};

const ADMIN_ROLE_OPTIONS = [
  { key: "owner", label: "Owner", color: "#c0392b" },
  { key: "support", label: "Support", color: "#1c7c35" },
  { key: "moderator", label: "Moderator", color: "#b06000" },
  { key: "finance", label: "Finance", color: "#2c5fa5" },
  { key: "analyst", label: "Analyst", color: "#6c3691" },
] as const;

function adminRoleColor(adminRole: string | null): string {
  if (!adminRole) return "#8e8e93";
  return ADMIN_ROLE_OPTIONS.find(r => r.key === adminRole)?.color ?? "#8e8e93";
}

type SubscriptionCode = {
  id: number; code: string; durationDays: number; isUsed: boolean;
  usedBy: number | null; usedAt: string | null; createdAt: string;
};

type Offer = {
  id: number; title: string; discountPercent: number;
  startDate: string; endDate: string; isActive: boolean;
  createdBy: number; createdAt: string;
};

type AdminMessage = {
  id: number; senderId: number; senderName: string;
  content: string; createdAt: string;
};

type Tab = "support" | "users" | "keys" | "offers" | "chat" | "roles" | "revenue" | "broadcast" | "iplogs" | "instagram" | "keylookup";

type PaymentRequest = {
  id: number; userId: number; username: string | null; email: string | null;
  planId: string; durationDays: number; amount: string;
  paymentMethod: string; paymentReference: string | null; notes: string | null;
  proofImage: string | null; userPhone: string | null;
  status: string; reviewedAt: string | null; createdAt: string;
};

type Analytics = {
  totalUsers: number; activeCount: number; trialCount: number;
  inactiveCount: number; expiredCount: number;
  revenueEstimate: number; totalCodeRevenue: number; totalCodesUsed: number;
  newUsersThisMonth: number; pendingPaymentRequests: number;
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function StatusBadge({ active, trial, paid, banned }: { active: boolean; trial: boolean; paid: boolean; banned?: boolean }) {
  if (banned) return <span className="px-2 py-0.5 rounded-full text-[9px] font-bold" style={{ background: "rgba(255,59,48,0.12)", color: "#ff3b30" }}>Banned</span>;
  const label = paid ? "Active" : trial ? "Trial" : "Inactive";
  const bg = paid ? "rgba(28,124,53,0.10)" : trial ? "rgba(255,159,10,0.12)" : "rgba(142,142,147,0.10)";
  const color = paid ? "#1c7c35" : trial ? "#b06000" : "#8e8e93";
  return <span className="px-2 py-0.5 rounded-full text-[9px] font-bold" style={{ background: bg, color }}>{label}</span>;
}

function isImageContent(c: string) { return c.startsWith("data:image/"); }
function isPurchaseRequest(c: string) { return c.startsWith("🛒 BUY_REQUEST:"); }

function renderPurchaseRequest(content: string) {
  try {
    const json = content.replace("🛒 BUY_REQUEST:", "").trim();
    const p = JSON.parse(json);
    return `Purchase Request:\n• Payment: ${p.method}\n• Duration: ${p.durationLabel}\n• Notes: ${p.notes || "—"}`;
  } catch { return content; }
}

export default function Admin() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const c = useColors();
  const [tab, setTab] = useState<Tab>("support");
  const [unauthorized, setUnauthorized] = useState(false);
  const [assignRoleUserId, setAssignRoleUserId] = useState<number | null>(null);
  const [assignRoleLoading, setAssignRoleLoading] = useState<number | null>(null);

  const cardStyle: React.CSSProperties = {
    background: c.card,
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: `1px solid ${c.cardBorder}`,
    boxShadow: c.cardShadow,
  };

  const inputStyle: React.CSSProperties = {
    background: c.inputBg,
    border: `1px solid ${c.inputBorder}`,
    color: c.text,
  };

  // Support
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selectedThread, setSelectedThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingSupport, setLoadingSupport] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [deletingThread, setDeletingThread] = useState<number | null>(null);

  // Users
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [usersFetched, setUsersFetched] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editEmailUserId, setEditEmailUserId] = useState<number | null>(null);
  const [editEmailValue, setEditEmailValue] = useState("");
  const [activateSubUserId, setActivateSubUserId] = useState<number | null>(null);
  const [activateDays, setActivateDays] = useState("30");
  const [activityLogUserId, setActivityLogUserId] = useState<number | null>(null);
  const [activityLogs, setActivityLogs] = useState<Record<number, any[]>>({});
  const [loadingActivityLog, setLoadingActivityLog] = useState(false);
  const [emergencyUserId, setEmergencyUserId] = useState<number | null>(null);
  const [extendUserId, setExtendUserId] = useState<number | null>(null);
  const [extendMode, setExtendMode] = useState<"days" | "date">("days");
  const [extendDays, setExtendDays] = useState("30");
  const [extendDate, setExtendDate] = useState(() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 10); });
  const [emergencyLoading, setEmergencyLoading] = useState<string | null>(null);
  const [activateAllLoading, setActivateAllLoading] = useState(false);
  const [activateAllDays, setActivateAllDays] = useState("30");
  const [activateAllResult, setActivateAllResult] = useState<string | null>(null);
  const [supportUserFilter, setSupportUserFilter] = useState<string | null>(null);

  // Keys
  const [codes, setCodes] = useState<SubscriptionCode[]>([]);
  const [loadingCodes, setLoadingCodes] = useState(false);
  const [codesFetched, setCodesFetched] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genCount, setGenCount] = useState("5");
  const [genDays, setGenDays] = useState("30");
  const [newCodes, setNewCodes] = useState<SubscriptionCode[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  // Offers
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [offersFetched, setOffersFetched] = useState(false);
  const [newOfferTitle, setNewOfferTitle] = useState("");
  const [newOfferDiscount, setNewOfferDiscount] = useState("20");
  const [newOfferStart, setNewOfferStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [newOfferEnd, setNewOfferEnd] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 7); return d.toISOString().slice(0, 10);
  });
  const [creatingOffer, setCreatingOffer] = useState(false);

  // Revenue / Payments
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [loadingRevenue, setLoadingRevenue] = useState(false);
  const [revenueFetched, setRevenueFetched] = useState(false);
  const [prActionLoading, setPrActionLoading] = useState<number | null>(null);
  const [proofImageModal, setProofImageModal] = useState<string | null>(null);

  // Broadcast
  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{ sent: number; total: number } | null>(null);

  // IP / Activity Logs (admin panel tab)
  const [adminActivityLogs, setAdminActivityLogs] = useState<any[]>([]);
  const [loadingAdminLogs, setLoadingAdminLogs] = useState(false);
  const [adminLogsFetched, setAdminLogsFetched] = useState(false);

  // Instagram API
  const [igToken, setIgToken] = useState(() => { try { return localStorage.getItem("velora_ig_token") ?? ""; } catch { return ""; } });
  const [igPageId, setIgPageId] = useState(() => { try { return localStorage.getItem("velora_ig_page_id") ?? ""; } catch { return ""; } });
  const [igSaving, setIgSaving] = useState(false);
  const [igSaved, setIgSaved] = useState(false);
  const igConnected = !!(igToken.trim() && igPageId.trim());

  // Key Lookup
  const [keyLookupInput, setKeyLookupInput] = useState("");
  const [keyLookupLoading, setKeyLookupLoading] = useState(false);
  const [keyLookupResult, setKeyLookupResult] = useState<any[] | null>(null);

  // Admin Chat
  const [adminMsgs, setAdminMsgs] = useState<AdminMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatFetched, setChatFetched] = useState(false);
  const adminChatEndRef = useRef<HTMLDivElement>(null);
  const chatPollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scroll = () => setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  const scrollChat = () => setTimeout(() => adminChatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);

  const fetchThreads = useCallback(async () => {
    const r = await fetch("/api/admin/support/threads", { credentials: "include" });
    if (r.status === 403) { setUnauthorized(true); return; }
    if (r.ok) setThreads(await r.json());
    setLoadingSupport(false);
  }, []);

  const fetchMessages = useCallback(async (threadId: number) => {
    const r = await fetch(`/api/admin/support/threads/${threadId}/messages`, { credentials: "include" });
    if (r.ok) {
      setMessages(await r.json());
      scroll();
      setThreads(prev => prev.map(t => t.id === threadId ? { ...t, unreadCount: 0 } : t));
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const r = await fetch("/api/admin/users", { credentials: "include" });
      if (r.status === 403) { setUnauthorized(true); return; }
      if (r.ok) { setUsers(await r.json()); setUsersFetched(true); }
    } finally { setLoadingUsers(false); }
  }, []);

  const handleActivateAll = async () => {
    const days = parseInt(activateAllDays, 10);
    if (isNaN(days) || days < 1) return;
    setActivateAllLoading(true);
    setActivateAllResult(null);
    try {
      const r = await fetch("/api/admin/users/activate-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ days }),
      });
      if (r.ok) {
        const data = await r.json();
        setActivateAllResult(`Activated ${data.activated} users for ${days} days`);
        fetchUsers();
      }
    } finally { setActivateAllLoading(false); }
  };

  const fetchCodes = useCallback(async () => {
    setLoadingCodes(true);
    try {
      const r = await fetch("/api/admin/subscription-codes", { credentials: "include" });
      if (r.status === 403) { setUnauthorized(true); return; }
      if (r.ok) { setCodes(await r.json()); setCodesFetched(true); }
    } finally { setLoadingCodes(false); }
  }, []);

  const fetchOffers = useCallback(async () => {
    setLoadingOffers(true);
    try {
      const r = await fetch("/api/admin/offers", { credentials: "include" });
      if (r.status === 403) { setUnauthorized(true); return; }
      if (r.ok) { setOffers(await r.json()); setOffersFetched(true); }
    } finally { setLoadingOffers(false); }
  }, []);

  const fetchRevenue = useCallback(async () => {
    setLoadingRevenue(true);
    try {
      const [aR, prR] = await Promise.all([
        fetch("/api/admin/analytics", { credentials: "include" }),
        fetch("/api/admin/payment-requests", { credentials: "include" }),
      ]);
      if (aR.status === 403 || prR.status === 403) { setUnauthorized(true); return; }
      if (aR.ok) setAnalytics(await aR.json());
      if (prR.ok) setPaymentRequests(await prR.json());
      setRevenueFetched(true);
    } finally { setLoadingRevenue(false); }
  }, []);

  const handleApprovePayment = async (id: number, userId: number) => {
    setPrActionLoading(id);
    try {
      const r = await fetch(`/api/admin/payment-requests/${id}/approve`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ userId }),
      });
      if (r.ok) {
        setPaymentRequests(prev => prev.map(p => p.id === id ? { ...p, status: "approved" } : p));
        setAnalytics(prev => prev ? { ...prev, pendingPaymentRequests: Math.max(0, prev.pendingPaymentRequests - 1) } : prev);
      }
    } finally { setPrActionLoading(null); }
  };

  const handleRejectPayment = async (id: number) => {
    setPrActionLoading(id);
    try {
      const r = await fetch(`/api/admin/payment-requests/${id}/reject`, {
        method: "POST", credentials: "include",
      });
      if (r.ok) {
        setPaymentRequests(prev => prev.map(p => p.id === id ? { ...p, status: "rejected" } : p));
        setAnalytics(prev => prev ? { ...prev, pendingPaymentRequests: Math.max(0, prev.pendingPaymentRequests - 1) } : prev);
      }
    } finally { setPrActionLoading(null); }
  };

  const fetchAdminChat = useCallback(async (silent = false) => {
    if (!silent) setLoadingChat(true);
    try {
      const r = await fetch("/api/admin/chat", { credentials: "include" });
      if (r.ok) {
        const msgs = await r.json();
        setAdminMsgs(msgs);
        setChatFetched(true);
        scrollChat();
      }
    } finally { if (!silent) setLoadingChat(false); }
  }, []);

  useEffect(() => {
    fetchThreads();
    pollingRef.current = setInterval(fetchThreads, 6000);
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [fetchThreads]);

  useEffect(() => {
    if (!selectedThread) return;
    fetchMessages(selectedThread.id);
    const id = setInterval(() => fetchMessages(selectedThread.id), 4000);
    return () => clearInterval(id);
  }, [selectedThread, fetchMessages]);

  const fetchActivityLogs = useCallback(async () => {
    setLoadingAdminLogs(true);
    try {
      const r = await fetch("/api/admin/activity-logs", { credentials: "include" });
      if (r.ok) { setAdminActivityLogs(await r.json()); setAdminLogsFetched(true); }
    } finally { setLoadingAdminLogs(false); }
  }, []);

  const handleBroadcast = async () => {
    if (!broadcastSubject.trim() || !broadcastMessage.trim() || broadcastSending) return;
    setBroadcastSending(true);
    setBroadcastResult(null);
    try {
      const r = await fetch("/api/admin/broadcast", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ subject: broadcastSubject.trim(), message: broadcastMessage.trim() }),
      });
      if (r.ok) { const data = await r.json(); setBroadcastResult(data); }
    } finally { setBroadcastSending(false); }
  };

  const handleSaveInstagram = () => {
    setIgSaving(true);
    setTimeout(() => {
      try {
        localStorage.setItem("velora_ig_token", igToken.trim());
        localStorage.setItem("velora_ig_page_id", igPageId.trim());
      } catch {}
      setIgSaving(false); setIgSaved(true);
      setTimeout(() => setIgSaved(false), 2500);
    }, 600);
  };

  const handleKeyLookup = async () => {
    if (!keyLookupInput.trim() || keyLookupLoading) return;
    setKeyLookupLoading(true);
    setKeyLookupResult(null);
    try {
      const r = await fetch(`/api/admin/subscription-codes/lookup?code=${encodeURIComponent(keyLookupInput.trim())}`, { credentials: "include" });
      if (r.ok) setKeyLookupResult(await r.json());
    } finally { setKeyLookupLoading(false); }
  };

  useEffect(() => {
    if (tab === "users" && !usersFetched) fetchUsers();
    if (tab === "keys" && !codesFetched) fetchCodes();
    if (tab === "offers" && !offersFetched) fetchOffers();
    if (tab === "chat" && !chatFetched) fetchAdminChat();
    if (tab === "revenue" && !revenueFetched) fetchRevenue();
    if (tab === "iplogs" && !adminLogsFetched) fetchActivityLogs();
  }, [tab]);

  useEffect(() => {
    if (tab === "chat") {
      chatPollingRef.current = setInterval(() => fetchAdminChat(true), 4000);
    } else {
      if (chatPollingRef.current) clearInterval(chatPollingRef.current);
    }
    return () => { if (chatPollingRef.current) clearInterval(chatPollingRef.current); };
  }, [tab, fetchAdminChat]);

  const handleSelect = (thread: Thread) => { setSelectedThread(thread); setMessages([]); };

  const handleSend = async () => {
    if (!input.trim() || !selectedThread || sending) return;
    setSending(true);
    const content = input.trim();
    setInput("");
    try {
      const r = await fetch(`/api/admin/support/threads/${selectedThread.id}/messages`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (r.ok) { const msg = await r.json(); setMessages(prev => [...prev, msg]); scroll(); }
    } finally { setSending(false); }
  };

  const handleToggleStatus = async (thread: Thread) => {
    const newStatus = thread.status === "open" ? "closed" : "open";
    await fetch(`/api/admin/support/threads/${thread.id}/status`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ status: newStatus }),
    });
    setThreads(prev => prev.map(t => t.id === thread.id ? { ...t, status: newStatus } : t));
    if (selectedThread?.id === thread.id) setSelectedThread(prev => prev ? { ...prev, status: newStatus } : prev);
  };

  const handleDeleteThread = async (threadId: number) => {
    if (deletingThread === threadId) {
      setDeletingThread(null);
      const r = await fetch(`/api/admin/support/threads/${threadId}`, { method: "DELETE", credentials: "include" });
      if (r.ok) {
        setThreads(prev => prev.filter(t => t.id !== threadId));
        if (selectedThread?.id === threadId) { setSelectedThread(null); setMessages([]); }
      }
    } else {
      setDeletingThread(threadId);
      setTimeout(() => setDeletingThread(null), 3000);
    }
  };

  const handleBanUser = async (u: AdminUser) => {
    const key = `ban-${u.id}`;
    setActionLoading(key);
    try {
      const r = await fetch(`/api/admin/users/${u.id}/ban`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ banned: !u.isBanned }),
      });
      if (r.ok) {
        const data = await r.json();
        setUsers(prev => prev.map(x => x.id === u.id ? { ...x, isBanned: data.isBanned, bannedAt: data.isBanned ? new Date().toISOString() : null } : x));
      }
    } finally { setActionLoading(null); }
  };

  const handleEditEmail = async (userId: number) => {
    if (!editEmailValue.includes("@")) return;
    setActionLoading(`email-${userId}`);
    try {
      const r = await fetch(`/api/admin/users/${userId}/email`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ email: editEmailValue }),
      });
      if (r.ok) {
        const data = await r.json();
        setUsers(prev => prev.map(x => x.id === userId ? { ...x, email: data.email } : x));
        setEditEmailUserId(null); setEditEmailValue("");
      }
    } finally { setActionLoading(null); }
  };

  const handleActivateSub = async (userId: number) => {
    const days = parseInt(activateDays) || 30;
    setActionLoading(`sub-${userId}`);
    try {
      const r = await fetch(`/api/admin/users/${userId}/activate-subscription`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ durationDays: days }),
      });
      if (r.ok) {
        const data = await r.json();
        setUsers(prev => prev.map(x => x.id === userId ? { ...x, subscriptionStatus: "active", subscriptionExpiresAt: data.expiresAt, isActive: true, isPaid: true } : x));
        setActivateSubUserId(null);
      }
    } finally { setActionLoading(null); }
  };

  const handleRoleToggle = async (u: AdminUser) => {
    const newRole = u.role === "admin" ? "user" : "admin";
    setActionLoading(`role-${u.id}`);
    try {
      const r = await fetch(`/api/admin/users/${u.id}/role`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ role: newRole, adminRole: newRole === "admin" ? "support" : null }),
      });
      if (r.ok) {
        const data = await r.json();
        setUsers(prev => prev.map(x => x.id === u.id ? { ...x, role: data.user.role, adminRole: data.user.adminRole } : x));
      }
    } finally { setActionLoading(null); }
  };

  const handleResetPhone = async (userId: number) => {
    setActionLoading(`phone-${userId}`);
    try {
      await fetch(`/api/phone/admin/user/${userId}`, { method: "DELETE", credentials: "include" });
      setUsers(prev => prev.map(x => x.id === userId ? { ...x, phoneNumber: null, phoneVerified: false } : x));
    } finally { setActionLoading(null); }
  };

  const handleAssignAdminRole = async (userId: number, adminRole: string | null) => {
    setAssignRoleLoading(userId);
    try {
      const r = await fetch(`/api/admin/users/${userId}/admin-role`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ adminRole }),
      });
      if (r.ok) {
        const data = await r.json();
        setUsers(prev => prev.map(x => x.id === userId ? { ...x, adminRole: data.user.adminRole } : x));
        setAssignRoleUserId(null);
      }
    } finally { setAssignRoleLoading(null); }
  };

  const handleGenerateCodes = async () => {
    if (generating) return;
    setGenerating(true); setNewCodes([]);
    try {
      const r = await fetch("/api/admin/subscription-codes/generate", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ count: parseInt(genCount) || 5, durationDays: parseInt(genDays) || 30 }),
      });
      if (r.ok) { const data = await r.json(); setNewCodes(data.codes ?? []); fetchCodes(); }
    } finally { setGenerating(false); }
  };

  const handleCopy = (code: string) => { navigator.clipboard.writeText(code).catch(() => {}); setCopied(code); setTimeout(() => setCopied(null), 1500); };
  const handleCopyAll = () => { const all = newCodes.map(c => c.code).join("\n"); navigator.clipboard.writeText(all).catch(() => {}); setCopied("__all__"); setTimeout(() => setCopied(null), 1500); };

  const handleViewActivity = async (userId: number) => {
    if (activityLogUserId === userId) { setActivityLogUserId(null); return; }
    setActivityLogUserId(userId);
    if (activityLogs[userId]) return;
    setLoadingActivityLog(true);
    try {
      const r = await fetch(`/api/admin/users/${userId}/activity`, { credentials: "include" });
      if (r.ok) { const data = await r.json(); setActivityLogs(prev => ({ ...prev, [userId]: data })); }
    } finally { setLoadingActivityLog(false); }
  };

  const handleCreateOffer = async () => {
    if (!newOfferTitle || creatingOffer) return;
    setCreatingOffer(true);
    try {
      const r = await fetch("/api/admin/offers", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({
          title: newOfferTitle,
          discountPercent: parseInt(newOfferDiscount) || 20,
          startDate: new Date(newOfferStart).toISOString(),
          endDate: new Date(newOfferEnd + "T23:59:59").toISOString(),
        }),
      });
      if (r.ok) {
        const offer = await r.json();
        setOffers(prev => [offer, ...prev]);
        setNewOfferTitle("");
      }
    } finally { setCreatingOffer(false); }
  };

  const handleToggleOffer = async (offer: Offer) => {
    const r = await fetch(`/api/admin/offers/${offer.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ isActive: !offer.isActive }),
    });
    if (r.ok) {
      const updated = await r.json();
      setOffers(prev => prev.map(o => o.id === offer.id ? updated : o));
    }
  };

  const handleDeleteOffer = async (offerId: number) => {
    const r = await fetch(`/api/admin/offers/${offerId}`, { method: "DELETE", credentials: "include" });
    if (r.ok) setOffers(prev => prev.filter(o => o.id !== offerId));
  };

  const handleSendAdminChat = async () => {
    if (!chatInput.trim() || chatSending) return;
    const content = chatInput.trim();
    setChatInput("");
    setChatSending(true);
    try {
      const r = await fetch("/api/admin/chat", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (r.ok) {
        const msg = await r.json();
        setAdminMsgs(prev => [...prev, msg]);
        scrollChat();
      }
    } finally { setChatSending(false); }
  };

  function activityLabel(action: string): string {
    const map: Record<string, string> = {
      register: "Registered", login_success: "Login success", login_failed: "Login failed",
      logout: "Logout", password_change: "Password changed", email_change: "Email changed",
      subscription_activated: "Subscription activated", key_used: "Key used",
    };
    return map[action] ?? action;
  }

  const filteredUsers = users.filter(u => {
    if (!userSearch.trim()) return true;
    const s = userSearch.toLowerCase().trim();
    return (
      u.username.toLowerCase().includes(s) ||
      (u.email ?? "").toLowerCase().includes(s) ||
      String(u.id).includes(s)
    );
  });

  const handleEmergencyReset = async (userId: number) => {
    setEmergencyLoading(`reset-${userId}`);
    try {
      const r = await fetch(`/api/admin/users/${userId}/reset-account`, {
        method: "POST", credentials: "include",
      });
      if (r.ok) {
        setUsers(prev => prev.map(x => x.id === userId ? { ...x, subscriptionStatus: "inactive", subscriptionExpiresAt: null, isPaid: false, isTrial: true, isActive: true } : x));
        setEmergencyUserId(null);
      }
    } finally { setEmergencyLoading(null); }
  };

  const handleClearSupport = async (userId: number) => {
    setEmergencyLoading(`clear-${userId}`);
    try {
      await fetch(`/api/admin/users/${userId}/clear-support`, { method: "DELETE", credentials: "include" });
      setEmergencyUserId(null);
    } finally { setEmergencyLoading(null); }
  };

  const handleExtendSub = async (userId: number) => {
    setEmergencyLoading(`extend-${userId}`);
    try {
      const body = extendMode === "days"
        ? { days: parseInt(extendDays) || 30 }
        : { expiryDate: extendDate };
      const r = await fetch(`/api/admin/users/${userId}/extend-subscription`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(body),
      });
      if (r.ok) {
        const data = await r.json();
        setUsers(prev => prev.map(x => x.id === userId ? { ...x, subscriptionStatus: "active", subscriptionExpiresAt: data.subscriptionExpiresAt, isActive: true, isPaid: true } : x));
        setExtendUserId(null);
      }
    } finally { setEmergencyLoading(null); }
  };

  if (unauthorized) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center flex-col gap-4" style={{ background: c.bg }}>
        <p className="text-2xl font-bold" style={{ color: c.text }}>Admin Only</p>
        <p className="text-base font-semibold" style={{ color: c.textSub }}>Access denied</p>
        <button onClick={() => setLocation("/")} className="px-6 py-2.5 rounded-2xl text-sm font-bold"
          style={{ background: c.btn, color: c.btnText }}>Go Home</button>
      </div>
    );
  }

  const pendingPrCount = paymentRequests.filter(p => p.status === "pending").length;

  const tabList: { id: Tab; label: string; badge?: number }[] = [
    { id: "support", label: "Support", badge: threads.filter(t => t.unreadCount > 0).length || undefined },
    { id: "users", label: "Users" },
    { id: "keys", label: "Keys" },
    { id: "keylookup", label: "Lookup" },
    { id: "offers", label: "Offers" },
    { id: "broadcast", label: "Broadcast" },
    { id: "instagram", label: "Instagram" },
    { id: "iplogs", label: "Logs" },
    { id: "revenue", label: "Revenue", badge: pendingPrCount || undefined },
    { id: "chat", label: "Admins" },
    { id: "roles", label: "Roles" },
  ];

  const spinner = (
    <div className="flex justify-center py-12">
      <div className="w-5 h-5 rounded-full border-2 animate-spin"
        style={{ borderColor: c.isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)", borderTopColor: c.text }} />
    </div>
  );

  return (
    <div className="min-h-[100dvh] w-full flex justify-center" style={{ background: c.bg }}>
      <div className="w-full max-w-[430px] flex flex-col">
        <header className="sticky top-0 z-50 px-5 py-4 flex items-center justify-between"
          style={{ background: c.header, backdropFilter: "blur(32px)", WebkitBackdropFilter: "blur(32px)", borderBottom: `1px solid ${c.headerBorder}` }}>
          <div>
            <h1 className="text-base font-bold" style={{ color: c.text }}>Velora Admin</h1>
            <p className="text-xs mt-0.5" style={{ color: c.textSub }}>Hi, {user?.username}</p>
          </div>
          <button onClick={() => setLocation("/")} className="px-3 py-1.5 rounded-2xl text-xs font-bold"
            style={{ background: c.btnMuted, color: c.textMuted }}>← App</button>
        </header>

        <div className="sticky top-[65px] z-40 px-4 pt-3 pb-2 flex gap-1.5"
          style={{ background: c.header, backdropFilter: "blur(24px)" }}>
          {tabList.map(({ id, label, badge }) => (
            <motion.button key={id} onClick={() => setTab(id)} whileTap={{ scale: 0.93 }}
              className="flex-1 py-2 rounded-2xl text-[10px] font-bold relative"
              style={{ background: tab === id ? c.btn : c.btnMuted, color: tab === id ? c.btnText : c.textMuted }}>
              {label}
              {badge ? (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center"
                  style={{ background: "#ff3b30", color: "white" }}>{badge}</span>
              ) : null}
            </motion.button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 pb-20 no-scrollbar">
          <AnimatePresence mode="wait">

            {/* ─── SUPPORT TAB ─── */}
            {tab === "support" && (
              <motion.div key="support" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {selectedThread ? (
                  <div className="flex flex-col gap-0">
                    <div className="flex items-center gap-3 mb-3">
                      <motion.button onClick={() => setSelectedThread(null)} whileTap={{ scale: 0.92 }}
                        className="w-8 h-8 rounded-2xl flex items-center justify-center text-sm font-bold"
                        style={{ background: c.btnMuted, color: c.text }}>‹</motion.button>
                      <div className="flex-1">
                        <p className="text-sm font-bold" style={{ color: c.text }}>{selectedThread.username}</p>
                        <p className="text-xs" style={{ color: c.textSub }}>Thread #{selectedThread.id}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <motion.button onClick={() => handleToggleStatus(selectedThread)} whileTap={{ scale: 0.93 }}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-bold"
                          style={{ background: selectedThread.status === "open" ? "rgba(142,142,147,0.15)" : "rgba(28,124,53,0.12)", color: selectedThread.status === "open" ? "#8e8e93" : "#1c7c35" }}>
                          {selectedThread.status === "open" ? "Close" : "Open"}
                        </motion.button>
                        <motion.button onClick={() => handleDeleteThread(selectedThread.id)} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all"
                          style={{ background: deletingThread === selectedThread.id ? "rgba(255,59,48,0.15)" : c.btnMuted, color: deletingThread === selectedThread.id ? "#ff3b30" : c.textSub }}>
                          {deletingThread === selectedThread.id ? "Confirm?" : "Delete"}
                        </motion.button>
                      </div>
                    </div>

                    <div className="rounded-3xl overflow-hidden mb-3 min-h-[300px] flex flex-col" style={cardStyle}>
                      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 max-h-[380px]">
                        {messages.length === 0 && (
                          <div className="flex items-center justify-center h-20">
                            <p className="text-xs" style={{ color: c.textSub }}>No messages yet</p>
                          </div>
                        )}
                        {messages.map((msg) => {
                          const isAdmin = msg.senderType === "admin";
                          const isImg = isImageContent(msg.content);
                          const isBuy = isPurchaseRequest(msg.content);
                          return (
                            <div key={msg.id} className={`flex flex-col gap-0.5 ${isAdmin ? "items-end" : "items-start"}`}>
                              <div className="max-w-[85%]"
                                style={isAdmin
                                  ? { background: c.isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.88)", color: c.isDark ? c.text : "white", borderRadius: "12px 12px 4px 12px", padding: isImg ? 4 : "10px 14px", fontSize: "13px" }
                                  : { background: c.isDark ? "rgba(255,255,255,0.07)" : "#f2f2f7", color: c.text, borderRadius: "12px 12px 12px 4px", padding: isImg ? 4 : "10px 14px", fontSize: "13px" }}>
                                {isImg
                                  ? <img src={msg.content} alt="img" className="rounded-xl max-w-[200px] max-h-[200px] object-cover block" />
                                  : isBuy
                                    ? <span className="whitespace-pre-line">{renderPurchaseRequest(msg.content)}</span>
                                    : <span>{msg.content}</span>
                                }
                              </div>
                              <p className="text-[9px] px-1" style={{ color: c.textSub }}>
                                {isAdmin ? "Admin" : selectedThread.username} · {new Date(msg.createdAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                              </p>
                            </div>
                          );
                        })}
                        <div ref={messagesEndRef} />
                      </div>

                      <div className="px-4 py-3 border-t flex items-center gap-2" style={{ borderColor: c.cardBorder }}>
                        <input type="text" value={input} onChange={(e) => setInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSend()}
                          placeholder="Reply as admin..." className="flex-1 bg-transparent text-sm outline-none" style={{ color: c.text }}
                          disabled={selectedThread.status !== "open"} />
                        <motion.button onClick={handleSend} disabled={!input.trim() || sending || selectedThread.status !== "open"} whileTap={{ scale: 0.88 }}
                          className="px-4 py-2 rounded-xl text-xs font-bold"
                          style={{ background: input.trim() && selectedThread.status === "open" ? c.btn : c.btnMuted, color: input.trim() && selectedThread.status === "open" ? c.btnText : c.textSub }}>
                          {sending ? "..." : "Send"}
                        </motion.button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between mb-1">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                          {supportUserFilter ? `Threads: ${supportUserFilter}` : `All Threads (${threads.length})`}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        {supportUserFilter && (
                          <button onClick={() => setSupportUserFilter(null)} className="text-[11px] font-bold px-3 py-1 rounded-lg"
                            style={{ background: "rgba(255,59,48,0.10)", color: "#ff3b30" }}>Clear</button>
                        )}
                        <button onClick={fetchThreads} className="text-[11px] font-bold px-3 py-1 rounded-lg"
                          style={{ background: c.btnMuted, color: c.textMuted }}>Refresh</button>
                      </div>
                    </div>
                    {loadingSupport ? spinner : threads.filter(t => !supportUserFilter || t.username === supportUserFilter).length === 0 ? (
                      <div className="text-center py-16"><p className="text-sm" style={{ color: c.textSub }}>No support threads yet</p></div>
                    ) : (
                      threads.filter(t => !supportUserFilter || t.username === supportUserFilter).map((thread) => (
                        <motion.div key={thread.id} className="flex items-center gap-3 px-4 py-3.5 rounded-3xl cursor-pointer"
                          style={cardStyle} whileTap={{ scale: 0.98 }}>
                          <div className="flex-1 min-w-0" onClick={() => handleSelect(thread)}>
                            <div className="flex items-center gap-2 mb-0.5">
                              <p className="text-sm font-bold truncate" style={{ color: c.text }}>{thread.username}</p>
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                                style={{ background: thread.status === "open" ? "rgba(28,124,53,0.10)" : "rgba(142,142,147,0.10)", color: thread.status === "open" ? "#1c7c35" : "#8e8e93" }}>
                                {thread.status}
                              </span>
                              {thread.unreadCount > 0 && (
                                <span className="w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0"
                                  style={{ background: "#ff3b30", color: "white" }}>{thread.unreadCount}</span>
                              )}
                            </div>
                            <p className="text-xs truncate" style={{ color: c.textSub }}>{timeAgo(thread.updatedAt)}</p>
                          </div>
                          <motion.button onClick={() => handleDeleteThread(thread.id)} whileTap={{ scale: 0.88 }}
                            className="px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0"
                            style={{ background: deletingThread === thread.id ? "rgba(255,59,48,0.15)" : c.btnMuted, color: deletingThread === thread.id ? "#ff3b30" : c.textSub }}>
                            {deletingThread === thread.id ? "Confirm?" : "Delete"}
                          </motion.button>
                        </motion.div>
                      ))
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {/* ─── USERS TAB ─── */}
            {tab === "users" && (
              <motion.div key="users" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <input type="text" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search users or email..."
                    className="flex-1 px-4 py-2.5 rounded-2xl text-sm outline-none" style={inputStyle} />
                  <button onClick={fetchUsers} className="px-3 py-2.5 rounded-2xl text-xs font-bold shrink-0"
                    style={{ background: c.btnMuted, color: c.textMuted }}>↻</button>
                </div>

                <div className="rounded-2xl px-4 py-3" style={{ background: "rgba(28,124,53,0.06)", border: "1px solid rgba(28,124,53,0.18)" }}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "#1c7c35" }}>Activate ALL Users</p>
                  <div className="flex items-center gap-2">
                    <input type="number" value={activateAllDays} onChange={(e) => setActivateAllDays(e.target.value)} min="1" max="3650"
                      className="w-20 px-3 py-2 rounded-xl text-sm font-bold text-center outline-none" style={inputStyle} />
                    <p className="text-xs" style={{ color: c.textSub }}>days</p>
                    <motion.button onClick={handleActivateAll} disabled={activateAllLoading} whileTap={{ scale: 0.92 }}
                      className="flex-1 py-2 rounded-xl text-xs font-bold"
                      style={{ background: "rgba(28,124,53,0.88)", color: "white" }}>
                      {activateAllLoading ? "..." : "Activate All"}
                    </motion.button>
                  </div>
                  {activateAllResult && (
                    <p className="text-[10px] mt-2 font-semibold" style={{ color: "#1c7c35" }}>{activateAllResult}</p>
                  )}
                </div>

                {loadingUsers ? spinner : (
                  filteredUsers.map((u) => (
                    <div key={u.id} className="rounded-3xl overflow-hidden" style={cardStyle}>
                      <div className="px-4 py-3.5 flex items-start gap-3">
                        <div className="w-9 h-9 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0"
                          style={{ background: u.isBanned ? "rgba(255,59,48,0.10)" : c.btnMuted, color: u.isBanned ? "#ff3b30" : c.text }}>
                          {u.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold" style={{ color: c.textSub }}>#{u.id}</span>
                            <p className="text-sm font-bold truncate" style={{ color: u.isBanned ? c.textSub : c.text }}>{u.username}</p>
                            <StatusBadge active={u.isActive} trial={u.isTrial} paid={u.isPaid} banned={u.isBanned} />
                            {u.role === "admin" && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold" style={{ background: `${adminRoleColor(u.adminRole)}15`, color: adminRoleColor(u.adminRole) }}>
                                {u.adminRole ? u.adminRole.charAt(0).toUpperCase() + u.adminRole.slice(1) : "Admin"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs mt-0.5 truncate" style={{ color: c.textSub }}>{u.email ?? "—"}</p>
                          {u.phoneNumber && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <p className="text-[10px] truncate" style={{ color: c.textSub }}>{u.phoneNumber}</p>
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                                style={{ background: u.phoneVerified ? "rgba(28,124,53,0.10)" : "rgba(255,159,10,0.12)", color: u.phoneVerified ? "#1c7c35" : "#b06000" }}>
                                {u.phoneVerified ? "Verified" : "Unverified"}
                              </span>
                            </div>
                          )}
                          {u.subscriptionExpiresAt && (
                            <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>
                              Expires: {new Date(u.subscriptionExpiresAt).toLocaleDateString()}
                            </p>
                          )}
                          <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>Joined {timeAgo(u.createdAt)}</p>
                        </div>
                      </div>

                      <div className="flex gap-2 px-4 pb-3.5 flex-wrap">
                        <motion.button onClick={() => handleBanUser(u)} disabled={actionLoading === `ban-${u.id}` || u.id === (user as any)?.id} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: u.isBanned ? "rgba(28,124,53,0.10)" : "rgba(255,59,48,0.10)", color: u.isBanned ? "#1c7c35" : "#ff3b30" }}>
                          {actionLoading === `ban-${u.id}` ? "..." : u.isBanned ? "Unban" : "Ban"}
                        </motion.button>

                        <motion.button onClick={() => { setActivateSubUserId(activateSubUserId === u.id ? null : u.id); }} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: "rgba(28,124,53,0.10)", color: "#1c7c35" }}>
                          Activate Sub
                        </motion.button>

                        <motion.button onClick={() => handleViewActivity(u.id)} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: c.btnMuted, color: c.textSub }}>
                          {activityLogUserId === u.id ? "Hide" : "History"}
                        </motion.button>

                        <motion.button onClick={() => { setEditEmailUserId(editEmailUserId === u.id ? null : u.id); setEditEmailValue(u.email ?? ""); }} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: c.btnMuted, color: c.textMuted }}>
                          Edit Email
                        </motion.button>

                        <motion.button onClick={() => handleRoleToggle(u)} disabled={actionLoading === `role-${u.id}` || u.id === (user as any)?.id} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: c.btnMuted, color: c.textSub }}>
                          {actionLoading === `role-${u.id}` ? "..." : u.role === "admin" ? "→ User" : "→ Admin"}
                        </motion.button>

                        {u.role === "admin" && (
                          <motion.button onClick={() => setAssignRoleUserId(assignRoleUserId === u.id ? null : u.id)} whileTap={{ scale: 0.90 }}
                            className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                            style={{ background: `${adminRoleColor(u.adminRole)}15`, color: adminRoleColor(u.adminRole) }}>
                            Role
                          </motion.button>
                        )}

                        <motion.button onClick={() => { setExtendUserId(extendUserId === u.id ? null : u.id); setEmergencyUserId(null); }} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: "rgba(28,124,53,0.08)", color: "#1c7c35" }}>
                          Extend
                        </motion.button>

                        <motion.button onClick={() => { setEmergencyUserId(emergencyUserId === u.id ? null : u.id); setExtendUserId(null); }} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: "rgba(255,59,48,0.08)", color: "#ff3b30" }}>
                          Emergency
                        </motion.button>

                        {u.phoneNumber && (
                          <motion.button onClick={() => handleResetPhone(u.id)} disabled={actionLoading === `phone-${u.id}`} whileTap={{ scale: 0.90 }}
                            className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                            style={{ background: "rgba(255,59,48,0.08)", color: "#ff3b30" }}>
                            {actionLoading === `phone-${u.id}` ? "..." : "Reset Phone"}
                          </motion.button>
                        )}

                        <motion.button onClick={() => {
                          setSupportUserFilter(u.username);
                          setTab("support");
                          fetchThreads();
                        }} whileTap={{ scale: 0.90 }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                          style={{ background: c.btnMuted, color: c.textSub }}>
                          Support
                        </motion.button>
                      </div>

                      <AnimatePresence>
                        {assignRoleUserId === u.id && u.role === "admin" && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                            className="px-4 pb-4 pt-0 border-t" style={{ borderColor: c.cardBorder, overflow: "hidden" }}>
                            <p className="text-[10px] font-bold uppercase tracking-widest mt-3 mb-2.5" style={{ color: c.textSub }}>Assign Admin Role</p>
                            <div className="flex flex-wrap gap-1.5">
                              {ADMIN_ROLE_OPTIONS.map(opt => (
                                <motion.button key={opt.key} whileTap={{ scale: 0.90 }}
                                  onClick={() => handleAssignAdminRole(u.id, opt.key)}
                                  disabled={assignRoleLoading === u.id}
                                  className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                                  style={{ background: u.adminRole === opt.key ? `${opt.color}20` : c.section, color: u.adminRole === opt.key ? opt.color : c.textSub, border: `1px solid ${u.adminRole === opt.key ? opt.color + "40" : c.sectionBorder}` }}>
                                  {assignRoleLoading === u.id ? "..." : opt.label}
                                </motion.button>
                              ))}
                              <motion.button whileTap={{ scale: 0.90 }}
                                onClick={() => handleAssignAdminRole(u.id, null)}
                                disabled={assignRoleLoading === u.id}
                                className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                                style={{ background: !u.adminRole ? "rgba(142,142,147,0.18)" : c.section, color: c.textSub }}>
                                Full Access
                              </motion.button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {activateSubUserId === u.id && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                            className="px-4 pb-4 pt-0 border-t" style={{ borderColor: c.cardBorder, overflow: "hidden" }}>
                            <div className="flex items-center gap-2 mt-3">
                              <input type="number" value={activateDays} onChange={(e) => setActivateDays(e.target.value)} min="1" max="365"
                                className="w-20 px-3 py-2 rounded-xl text-sm font-bold text-center outline-none" style={inputStyle} />
                              <p className="text-xs" style={{ color: c.textSub }}>days</p>
                              <motion.button onClick={() => handleActivateSub(u.id)} disabled={actionLoading === `sub-${u.id}`} whileTap={{ scale: 0.93 }}
                                className="flex-1 py-2 rounded-xl text-xs font-bold"
                                style={{ background: c.btn, color: c.btnText }}>
                                {actionLoading === `sub-${u.id}` ? "..." : "Activate"}
                              </motion.button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {editEmailUserId === u.id && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                            className="px-4 pb-4 pt-0 border-t" style={{ borderColor: c.cardBorder, overflow: "hidden" }}>
                            <div className="flex items-center gap-2 mt-3">
                              <input type="email" value={editEmailValue} onChange={(e) => setEditEmailValue(e.target.value)} placeholder="new@email.com"
                                className="flex-1 px-3 py-2 rounded-xl text-sm outline-none" style={inputStyle} />
                              <motion.button onClick={() => handleEditEmail(u.id)} disabled={!editEmailValue.includes("@") || actionLoading === `email-${u.id}`} whileTap={{ scale: 0.93 }}
                                className="px-4 py-2 rounded-xl text-xs font-bold"
                                style={{ background: editEmailValue.includes("@") ? c.btn : c.btnMuted, color: editEmailValue.includes("@") ? c.btnText : c.textSub }}>
                                {actionLoading === `email-${u.id}` ? "..." : "Save"}
                              </motion.button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {activityLogUserId === u.id && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                            className="border-t" style={{ borderColor: c.cardBorder, overflow: "hidden" }}>
                            <div className="px-4 py-3">
                              <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: c.textSub }}>Activity History</p>
                              {loadingActivityLog && !activityLogs[u.id] ? spinner : (activityLogs[u.id] ?? []).length === 0 ? (
                                <p className="text-xs text-center py-3" style={{ color: c.textSub }}>No activity recorded</p>
                              ) : (
                                <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
                                  {(activityLogs[u.id] ?? []).map((log: any) => (
                                    <div key={log.id} className="flex items-start justify-between gap-2 px-3 py-2 rounded-xl"
                                      style={{ background: c.isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)", border: `1px solid ${c.cardBorder}` }}>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[11px] font-semibold" style={{ color: c.text }}>{activityLabel(log.action)}</p>
                                        {log.ip && <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>IP: {log.ip}</p>}
                                      </div>
                                      <p className="text-[10px] shrink-0 mt-0.5" style={{ color: c.textSub }}>{timeAgo(log.createdAt)}</p>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      <AnimatePresence>
                        {extendUserId === u.id && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                            className="border-t" style={{ borderColor: c.cardBorder, overflow: "hidden" }}>
                            <div className="px-4 py-3">
                              <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: "#1c7c35" }}>Extend Subscription</p>
                              <div className="flex gap-2 mb-2.5">
                                <motion.button onClick={() => setExtendMode("days")} whileTap={{ scale: 0.93 }}
                                  className="flex-1 py-1.5 rounded-xl text-[11px] font-bold"
                                  style={{ background: extendMode === "days" ? "rgba(28,124,53,0.12)" : c.btnMuted, color: extendMode === "days" ? "#1c7c35" : c.textSub }}>
                                  Add Days
                                </motion.button>
                                <motion.button onClick={() => setExtendMode("date")} whileTap={{ scale: 0.93 }}
                                  className="flex-1 py-1.5 rounded-xl text-[11px] font-bold"
                                  style={{ background: extendMode === "date" ? "rgba(28,124,53,0.12)" : c.btnMuted, color: extendMode === "date" ? "#1c7c35" : c.textSub }}>
                                  Set Date
                                </motion.button>
                              </div>
                              <div className="flex items-center gap-2">
                                {extendMode === "days" ? (
                                  <>
                                    <input type="number" value={extendDays} onChange={(e) => setExtendDays(e.target.value)} min="1" max="3650"
                                      className="w-24 px-3 py-2 rounded-xl text-sm font-bold text-center outline-none" style={inputStyle} />
                                    <p className="text-xs" style={{ color: c.textSub }}>days from now</p>
                                  </>
                                ) : (
                                  <input type="date" value={extendDate} onChange={(e) => setExtendDate(e.target.value)}
                                    className="flex-1 px-3 py-2 rounded-xl text-sm outline-none" style={inputStyle} />
                                )}
                                <motion.button onClick={() => handleExtendSub(u.id)} disabled={emergencyLoading === `extend-${u.id}`} whileTap={{ scale: 0.93 }}
                                  className="px-4 py-2 rounded-xl text-xs font-bold"
                                  style={{ background: "rgba(28,124,53,0.90)", color: "white" }}>
                                  {emergencyLoading === `extend-${u.id}` ? "..." : "Extend"}
                                </motion.button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {emergencyUserId === u.id && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                            className="border-t" style={{ borderColor: c.cardBorder, overflow: "hidden" }}>
                            <div className="px-4 py-3">
                              <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: "#ff3b30" }}>Emergency Tools</p>
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl"
                                  style={{ background: "rgba(255,59,48,0.05)", border: "1px solid rgba(255,59,48,0.15)" }}>
                                  <div>
                                    <p className="text-[11px] font-bold" style={{ color: c.text }}>Reset Account</p>
                                    <p className="text-[10px]" style={{ color: c.textSub }}>Clears sub, resets to 3-day trial, level → beginner</p>
                                  </div>
                                  <motion.button onClick={() => handleEmergencyReset(u.id)} disabled={emergencyLoading === `reset-${u.id}`} whileTap={{ scale: 0.90 }}
                                    className="px-3 py-1.5 rounded-xl text-[10px] font-bold ml-2 shrink-0"
                                    style={{ background: "rgba(255,59,48,0.12)", color: "#ff3b30" }}>
                                    {emergencyLoading === `reset-${u.id}` ? "..." : "Reset"}
                                  </motion.button>
                                </div>
                                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl"
                                  style={{ background: "rgba(255,59,48,0.05)", border: "1px solid rgba(255,59,48,0.15)" }}>
                                  <div>
                                    <p className="text-[11px] font-bold" style={{ color: c.text }}>Clear Support Chat</p>
                                    <p className="text-[10px]" style={{ color: c.textSub }}>Deletes all support threads and messages for this user</p>
                                  </div>
                                  <motion.button onClick={() => handleClearSupport(u.id)} disabled={emergencyLoading === `clear-${u.id}`} whileTap={{ scale: 0.90 }}
                                    className="px-3 py-1.5 rounded-xl text-[10px] font-bold ml-2 shrink-0"
                                    style={{ background: "rgba(255,59,48,0.12)", color: "#ff3b30" }}>
                                    {emergencyLoading === `clear-${u.id}` ? "..." : "Clear"}
                                  </motion.button>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  ))
                )}

                {!loadingUsers && filteredUsers.length === 0 && userSearch && (
                  <div className="text-center py-8"><p className="text-sm" style={{ color: c.textSub }}>No users found</p></div>
                )}
              </motion.div>
            )}

            {/* ─── KEYS TAB ─── */}
            {tab === "keys" && (
              <motion.div key="keys" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-5">
                <div className="rounded-3xl p-5" style={cardStyle}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: c.textSub }}>Generate Keys</p>
                  <div className="flex gap-3 mb-4">
                    <div className="flex-1">
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>Count</label>
                      <input type="number" value={genCount} onChange={(e) => setGenCount(e.target.value)} min="1" max="50"
                        className="w-full px-4 py-2.5 rounded-2xl text-sm font-bold text-center outline-none" style={inputStyle} />
                    </div>
                    <div className="flex-1">
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>Days</label>
                      <input type="number" value={genDays} onChange={(e) => setGenDays(e.target.value)} min="1" max="365"
                        className="w-full px-4 py-2.5 rounded-2xl text-sm font-bold text-center outline-none" style={inputStyle} />
                    </div>
                  </div>
                  <motion.button onClick={handleGenerateCodes} disabled={generating} whileTap={{ scale: 0.97 }}
                    className="w-full py-3 rounded-2xl text-sm font-bold"
                    style={{ background: generating ? c.btnMuted : c.btn, color: generating ? c.textSub : c.btnText }}>
                    {generating ? "Generating..." : `Generate ${genCount} Keys`}
                  </motion.button>

                  {newCodes.length > 0 && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex flex-col gap-2 p-3 rounded-2xl"
                      style={{ background: "rgba(28,124,53,0.05)", border: "1px solid rgba(28,124,53,0.15)" }}>
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "#1c7c35" }}>{newCodes.length} keys generated</p>
                        <button onClick={handleCopyAll} className="text-[11px] font-bold px-3 py-1 rounded-lg" style={{ background: "rgba(28,124,53,0.10)", color: "#1c7c35" }}>
                          {copied === "__all__" ? "Copied!" : "Copy All"}
                        </button>
                      </div>
                      <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
                        {newCodes.map(nc => (
                          <div key={nc.id} className="flex items-center justify-between px-4 py-2.5 rounded-xl"
                            style={{ background: "rgba(28,124,53,0.05)", border: "1px solid rgba(28,124,53,0.15)" }}>
                            <code className="text-sm font-bold tracking-wider" style={{ color: "#1c7c35", letterSpacing: "0.1em" }}>{nc.code}</code>
                            <button onClick={() => handleCopy(nc.code)} className="text-[10px] font-bold px-2 py-1 rounded-lg shrink-0"
                              style={{ background: "rgba(28,124,53,0.12)", color: "#1c7c35" }}>
                              {copied === nc.code ? "Copied!" : "Copy"}
                            </button>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>All Keys ({codes.length})</p>
                      <p className="text-xs mt-0.5" style={{ color: c.textSub }}>
                        {codes.filter(k => !k.isUsed).length} available · {codes.filter(k => k.isUsed).length} used
                      </p>
                    </div>
                    <button onClick={fetchCodes} className="text-[11px] font-bold px-3 py-1.5 rounded-lg"
                      style={{ background: c.btnMuted, color: c.textMuted }}>Refresh</button>
                  </div>
                  {loadingCodes ? spinner : (
                    <div className="flex flex-col gap-2">
                      <div className="grid grid-cols-4 px-4 py-2">
                        {["Key", "Days", "Status", "Used"].map(h => (
                          <p key={h} className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{h}</p>
                        ))}
                      </div>
                      {codes.map(k => (
                        <div key={k.id} className="grid grid-cols-4 px-4 py-3 rounded-xl items-center" style={cardStyle}>
                          <div className="flex items-center gap-2">
                            <code className="text-xs font-bold tracking-wide" style={{ color: c.text, letterSpacing: "0.05em" }}>{k.code}</code>
                            <button onClick={() => handleCopy(k.code)} className="text-[9px] font-bold px-1.5 py-0.5 rounded-md shrink-0"
                              style={{ background: c.btnMuted, color: c.textSub }}>
                              {copied === k.code ? "✓" : "copy"}
                            </button>
                          </div>
                          <p className="text-xs" style={{ color: c.textSub }}>{k.durationDays}d</p>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold inline-flex w-fit"
                            style={{ background: k.isUsed ? "rgba(142,142,147,0.10)" : "rgba(28,124,53,0.10)", color: k.isUsed ? "#8e8e93" : "#1c7c35" }}>
                            {k.isUsed ? "Used" : "Avail"}
                          </span>
                          <p className="text-xs" style={{ color: c.textSub }}>{k.usedAt ? new Date(k.usedAt).toLocaleDateString() : "—"}</p>
                        </div>
                      ))}
                      {codes.length === 0 && (
                        <div className="text-center py-8"><p className="text-sm" style={{ color: c.textSub }}>No keys yet</p></div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* ─── OFFERS TAB ─── */}
            {tab === "offers" && (
              <motion.div key="offers" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
                <div className="rounded-3xl p-5" style={cardStyle}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: c.textSub }}>Create New Offer</p>
                  <div className="flex flex-col gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>Offer Title</label>
                      <input type="text" value={newOfferTitle} onChange={(e) => setNewOfferTitle(e.target.value)} placeholder="e.g. Summer Sale"
                        className="w-full px-4 py-2.5 rounded-2xl text-sm outline-none" style={inputStyle} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>Discount %</label>
                      <input type="number" value={newOfferDiscount} onChange={(e) => setNewOfferDiscount(e.target.value)} min="1" max="100"
                        className="w-full px-4 py-2.5 rounded-2xl text-sm font-bold text-center outline-none" style={inputStyle} />
                    </div>
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>Start Date</label>
                        <input type="date" value={newOfferStart} onChange={(e) => setNewOfferStart(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-2xl text-sm outline-none" style={inputStyle} />
                      </div>
                      <div className="flex-1">
                        <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>End Date</label>
                        <input type="date" value={newOfferEnd} onChange={(e) => setNewOfferEnd(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-2xl text-sm outline-none" style={inputStyle} />
                      </div>
                    </div>
                    <motion.button onClick={handleCreateOffer} disabled={!newOfferTitle || creatingOffer} whileTap={{ scale: 0.97 }}
                      className="w-full py-3 rounded-2xl text-sm font-bold"
                      style={{ background: newOfferTitle ? c.btn : c.btnMuted, color: newOfferTitle ? c.btnText : c.textSub }}>
                      {creatingOffer ? "Creating..." : "Create Offer"}
                    </motion.button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>All Offers ({offers.length})</p>
                    <button onClick={fetchOffers} className="text-[11px] font-bold px-3 py-1.5 rounded-lg"
                      style={{ background: c.btnMuted, color: c.textMuted }}>Refresh</button>
                  </div>
                  {loadingOffers ? spinner : offers.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-sm" style={{ color: c.textSub }}>No offers yet</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {offers.map(offer => {
                        const now = new Date();
                        const started = new Date(offer.startDate) <= now;
                        const ended = new Date(offer.endDate) < now;
                        const running = offer.isActive && started && !ended;
                        return (
                          <div key={offer.id} className="rounded-3xl p-4" style={cardStyle}>
                            <div className="flex items-start justify-between gap-3 mb-2">
                              <div className="flex-1">
                                <p className="text-sm font-bold" style={{ color: c.text }}>{offer.title}</p>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="px-2.5 py-1 rounded-xl text-sm font-bold"
                                    style={{ background: running ? "rgba(28,124,53,0.10)" : c.btnMuted, color: running ? "#1c7c35" : c.textSub }}>
                                    {offer.discountPercent}% OFF
                                  </span>
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                                    style={{ background: running ? "rgba(28,124,53,0.10)" : ended ? "rgba(255,59,48,0.10)" : c.btnMuted, color: running ? "#1c7c35" : ended ? "#ff3b30" : c.textSub }}>
                                    {running ? "LIVE" : ended ? "ENDED" : offer.isActive ? "UPCOMING" : "OFF"}
                                  </span>
                                </div>
                              </div>
                              <div className="flex gap-1.5">
                                <motion.button onClick={() => handleToggleOffer(offer)} whileTap={{ scale: 0.90 }}
                                  className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                                  style={{ background: offer.isActive ? "rgba(255,59,48,0.10)" : "rgba(28,124,53,0.10)", color: offer.isActive ? "#ff3b30" : "#1c7c35" }}>
                                  {offer.isActive ? "Disable" : "Enable"}
                                </motion.button>
                                <motion.button onClick={() => handleDeleteOffer(offer.id)} whileTap={{ scale: 0.90 }}
                                  className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                                  style={{ background: c.btnMuted, color: c.textSub }}>
                                  Del
                                </motion.button>
                              </div>
                            </div>
                            <p className="text-[10px]" style={{ color: c.textSub }}>
                              {new Date(offer.startDate).toLocaleDateString()} → {new Date(offer.endDate).toLocaleDateString()}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* ─── REVENUE TAB ─── */}
            {tab === "revenue" && (
              <motion.div key="revenue" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
                {loadingRevenue && !revenueFetched ? spinner : (
                  <>
                    {analytics && (
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { label: "Total Users", value: analytics.totalUsers },
                          { label: "Active Subs", value: analytics.activeCount },
                          { label: "Trials", value: analytics.trialCount },
                          { label: "Inactive", value: analytics.inactiveCount },
                          { label: "New This Month", value: analytics.newUsersThisMonth },
                          { label: "Pending Requests", value: analytics.pendingPaymentRequests, highlight: analytics.pendingPaymentRequests > 0 },
                        ].map(stat => (
                          <div key={stat.label} className="rounded-2xl px-4 py-3"
                            style={{ background: stat.highlight ? "rgba(255,59,48,0.07)" : c.section, border: `1px solid ${stat.highlight ? "rgba(255,59,48,0.25)" : c.sectionBorder}` }}>
                            <p className="text-[20px] font-bold" style={{ color: stat.highlight ? "#ff3b30" : c.text }}>{stat.value}</p>
                            <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>{stat.label}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="rounded-3xl p-5" style={cardStyle}>
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Payment Requests</p>
                        <motion.button onClick={fetchRevenue} whileTap={{ scale: 0.92 }}
                          className="px-3 py-1 rounded-xl text-[10px] font-bold"
                          style={{ background: c.btnMuted, color: c.textSub }}>
                          Refresh
                        </motion.button>
                      </div>

                      {paymentRequests.length === 0 ? (
                        <p className="text-sm text-center py-6" style={{ color: c.textSub }}>No payment requests yet</p>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {paymentRequests.map(pr => {
                            const statusColor = pr.status === "approved" ? "#1c7c35" : pr.status === "rejected" ? "#ff3b30" : "#f59e0b";
                            const isPending = pr.status === "pending";
                            return (
                              <div key={pr.id} className="rounded-2xl p-4"
                                style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                                <div className="flex items-start justify-between gap-2 mb-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="text-sm font-bold truncate" style={{ color: c.text }}>
                                        {pr.username ?? `User #${pr.userId}`}
                                      </p>
                                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold"
                                        style={{ background: `${statusColor}18`, color: statusColor }}>
                                        {pr.status.toUpperCase()}
                                      </span>
                                    </div>
                                    <p className="text-[11px] mt-0.5" style={{ color: c.textSub }}>
                                      {pr.email ?? "—"}{pr.userPhone ? ` · ${pr.userPhone}` : ""}
                                    </p>
                                  </div>
                                  <p className="text-sm font-bold shrink-0" style={{ color: c.text }}>{pr.amount}</p>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5 mb-2">
                                  {[
                                    ["Plan", `${pr.planId} · ${pr.durationDays}d`],
                                    ["Method", pr.paymentMethod],
                                    ["Ref", pr.paymentReference ?? "—"],
                                    ["Date", new Date(pr.createdAt).toLocaleDateString()],
                                  ].map(([k, v]) => (
                                    <div key={k}>
                                      <p className="text-[9px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{k}</p>
                                      <p className="text-[11px] font-semibold truncate" style={{ color: c.text }}>{v}</p>
                                    </div>
                                  ))}
                                </div>

                                {pr.notes && (
                                  <p className="text-[11px] mb-2 px-3 py-1.5 rounded-xl" style={{ background: c.card, color: c.textSub }}>
                                    {pr.notes}
                                  </p>
                                )}

                                {pr.proofImage && (
                                  <motion.button onClick={() => setProofImageModal(pr.proofImage)}
                                    whileTap={{ scale: 0.97 }}
                                    className="w-full mb-2 py-2 rounded-2xl text-xs font-bold"
                                    style={{ background: "rgba(28,124,53,0.07)", color: "#1c7c35", border: "1px solid rgba(28,124,53,0.18)" }}>
                                    View Payment Proof
                                  </motion.button>
                                )}

                                {isPending && (
                                  <div className="flex gap-2 mt-2">
                                    <motion.button
                                      onClick={() => handleApprovePayment(pr.id, pr.userId)}
                                      disabled={prActionLoading === pr.id}
                                      whileTap={{ scale: 0.93 }}
                                      className="flex-1 py-2 rounded-2xl text-xs font-bold"
                                      style={{ background: "rgba(28,124,53,0.12)", color: "#1c7c35", border: "1px solid rgba(28,124,53,0.25)" }}>
                                      {prActionLoading === pr.id ? "..." : "Approve"}
                                    </motion.button>
                                    <motion.button
                                      onClick={() => handleRejectPayment(pr.id)}
                                      disabled={prActionLoading === pr.id}
                                      whileTap={{ scale: 0.93 }}
                                      className="flex-1 py-2 rounded-2xl text-xs font-bold"
                                      style={{ background: "rgba(255,59,48,0.08)", color: "#ff3b30", border: "1px solid rgba(255,59,48,0.20)" }}>
                                      {prActionLoading === pr.id ? "..." : "Reject"}
                                    </motion.button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </motion.div>
            )}

            {/* ─── ROLES TAB ─── */}
            {tab === "roles" && (
              <motion.div key="roles" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
                <div className="rounded-3xl p-5" style={cardStyle}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>Admin Role System</p>
                  <p className="text-xs mb-4" style={{ color: c.textSub }}>Each admin can be assigned a scoped role that limits their permissions.</p>
                  <div className="flex flex-col gap-3">
                    {ADMIN_ROLE_OPTIONS.map(opt => {
                      const PERMISSIONS: Record<string, string[]> = {
                        owner: ["Full access to everything"],
                        support: ["View support threads", "Reply to users", "View users"],
                        moderator: ["Support access", "Ban/unban users", "View users"],
                        finance: ["View users", "Manage subscriptions", "Generate/view keys"],
                        analyst: ["View users", "View activity logs"],
                      };
                      return (
                        <div key={opt.key} className="rounded-2xl px-4 py-3" style={{ background: `${opt.color}08`, border: `1px solid ${opt.color}25` }}>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold" style={{ background: `${opt.color}18`, color: opt.color }}>
                              {opt.label}
                            </span>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            {(PERMISSIONS[opt.key] ?? []).map(perm => (
                              <p key={perm} className="text-[11px]" style={{ color: c.textSub }}>+ {perm}</p>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-3xl p-5" style={cardStyle}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>Current Admins</p>
                  {users.filter(u => u.role === "admin").length === 0 ? (
                    <p className="text-sm text-center py-4" style={{ color: c.textSub }}>
                      {users.length === 0 ? "Load users tab first" : "No admins configured"}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {users.filter(u => u.role === "admin").map(u => (
                        <div key={u.id} className="flex items-center justify-between px-4 py-3 rounded-2xl"
                          style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                          <div>
                            <p className="text-sm font-bold" style={{ color: c.text }}>{u.username}</p>
                            <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>{u.email ?? "—"}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold"
                              style={{ background: `${adminRoleColor(u.adminRole)}15`, color: adminRoleColor(u.adminRole) }}>
                              {u.adminRole ? u.adminRole.charAt(0).toUpperCase() + u.adminRole.slice(1) : "Full Access"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {users.length === 0 && (
                    <motion.button onClick={fetchUsers} whileTap={{ scale: 0.96 }}
                      className="w-full mt-3 py-2.5 rounded-2xl text-xs font-bold"
                      style={{ background: c.btnMuted, color: c.textSub }}>
                      Load Users
                    </motion.button>
                  )}
                </div>
              </motion.div>
            )}

            {/* ─── ADMIN CHAT TAB ─── */}
            {tab === "chat" && (
              <motion.div key="chat" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col">
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>Admin Internal Chat</p>
                <div className="rounded-3xl overflow-hidden flex flex-col" style={{ ...cardStyle, minHeight: 420 }}>
                  <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 max-h-[500px]">
                    {loadingChat && !chatFetched ? (
                      <div className="flex justify-center py-8">{spinner}</div>
                    ) : adminMsgs.length === 0 ? (
                      <div className="flex items-center justify-center h-32">
                        <p className="text-xs text-center" style={{ color: c.textSub }}>No messages yet.{"\n"}Start the conversation.</p>
                      </div>
                    ) : (
                      adminMsgs.map((msg) => {
                        const isMe = msg.senderId === (user as any)?.id;
                        return (
                          <div key={msg.id} className={`flex flex-col gap-0.5 ${isMe ? "items-end" : "items-start"}`}>
                            {!isMe && <p className="text-[10px] font-bold px-1" style={{ color: c.textSub }}>{msg.senderName}</p>}
                            <div className="max-w-[82%] px-4 py-2.5 text-sm"
                              style={{
                                background: isMe ? (c.isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.88)") : (c.isDark ? "rgba(255,255,255,0.07)" : "#f2f2f7"),
                                color: isMe ? (c.isDark ? c.text : "white") : c.text,
                                borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                              }}>
                              {msg.content}
                            </div>
                            <p className="text-[10px] px-1" style={{ color: c.textSub }}>
                              {new Date(msg.createdAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                            </p>
                          </div>
                        );
                      })
                    )}
                    <div ref={adminChatEndRef} />
                  </div>

                  <div className="px-4 py-3 border-t flex items-center gap-2" style={{ borderColor: c.cardBorder }}>
                    <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSendAdminChat()}
                      placeholder="Message all admins..." className="flex-1 bg-transparent text-sm outline-none" style={{ color: c.text }}
                    />
                    <motion.button onClick={handleSendAdminChat} disabled={!chatInput.trim() || chatSending} whileTap={{ scale: 0.88 }}
                      className="px-4 py-2 rounded-xl text-xs font-bold"
                      style={{ background: chatInput.trim() ? c.btn : c.btnMuted, color: chatInput.trim() ? c.btnText : c.textSub }}>
                      {chatSending ? "..." : "Send"}
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ─── BROADCAST TAB ─── */}
            {tab === "broadcast" && (
              <motion.div key="broadcast" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Email Broadcast</p>
                <div className="rounded-3xl p-5 flex flex-col gap-4" style={cardStyle}>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Subject</label>
                    <input
                      type="text" value={broadcastSubject} onChange={e => setBroadcastSubject(e.target.value)}
                      placeholder="Email subject..."
                      className="w-full rounded-2xl px-4 py-3 text-sm outline-none" style={inputStyle}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Message</label>
                    <textarea
                      value={broadcastMessage} onChange={e => setBroadcastMessage(e.target.value)}
                      placeholder="Write your message to all users with a registered email..."
                      rows={5} className="w-full rounded-2xl px-4 py-3 text-sm outline-none resize-none" style={inputStyle}
                    />
                  </div>
                  {broadcastResult && (
                    <div className="rounded-2xl px-4 py-3" style={{ background: "rgba(28,124,53,0.08)", border: "1px solid rgba(28,124,53,0.20)" }}>
                      <p className="text-sm font-bold" style={{ color: "#1c7c35" }}>
                        Sent to {broadcastResult.sent} / {broadcastResult.total} users
                      </p>
                    </div>
                  )}
                  <motion.button
                    onClick={handleBroadcast} disabled={broadcastSending || !broadcastSubject.trim() || !broadcastMessage.trim()} whileTap={{ scale: 0.96 }}
                    className="w-full py-3.5 rounded-2xl text-sm font-bold"
                    style={{ background: broadcastSubject.trim() && broadcastMessage.trim() ? c.btn : c.btnMuted, color: broadcastSubject.trim() && broadcastMessage.trim() ? c.btnText : c.textSub }}>
                    {broadcastSending ? "Sending..." : "Send Broadcast"}
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ─── INSTAGRAM API TAB ─── */}
            {tab === "instagram" && (
              <motion.div key="instagram" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Instagram API</p>
                <div className="rounded-3xl p-5 flex flex-col gap-4" style={cardStyle}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold" style={{ color: c.text }}>Connection Status</span>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full"
                      style={{ background: igConnected ? "rgba(52,199,89,0.12)" : "rgba(142,142,147,0.12)", color: igConnected ? "#34c759" : c.textSub }}>
                      {igConnected ? "Connected" : "Not Connected"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Access Token</label>
                    <input
                      type="text" value={igToken} onChange={e => setIgToken(e.target.value)}
                      placeholder="EAABwzLixnjYBO..." className="w-full rounded-2xl px-4 py-3 text-sm outline-none" style={inputStyle} dir="ltr"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Page ID</label>
                    <input
                      type="text" value={igPageId} onChange={e => setIgPageId(e.target.value)}
                      placeholder="123456789012345" className="w-full rounded-2xl px-4 py-3 text-sm outline-none" style={inputStyle} dir="ltr"
                    />
                  </div>
                  {igSaved && (
                    <p className="text-xs font-semibold" style={{ color: "#34c759" }}>Instagram settings saved</p>
                  )}
                  <div className="flex gap-2">
                    <motion.button
                      onClick={handleSaveInstagram} disabled={igSaving} whileTap={{ scale: 0.96 }}
                      className="flex-1 py-3 rounded-2xl text-sm font-bold"
                      style={{ background: c.btn, color: c.btnText }}>
                      {igSaving ? "Saving..." : "Save Settings"}
                    </motion.button>
                    <motion.a
                      href="https://developers.facebook.com/docs/instagram-basic-display-api/getting-started"
                      target="_blank" rel="noopener noreferrer" whileTap={{ scale: 0.96 }}
                      className="px-4 py-3 rounded-2xl text-xs font-bold flex items-center"
                      style={{ background: c.btnMuted, color: c.textSub }}>
                      Docs
                    </motion.a>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ─── IP / ACTIVITY LOGS TAB ─── */}
            {tab === "iplogs" && (
              <motion.div key="iplogs" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Activity Logs</p>
                  <motion.button onClick={fetchActivityLogs} disabled={loadingAdminLogs} whileTap={{ scale: 0.92 }}
                    className="px-3 py-1.5 rounded-xl text-[10px] font-bold"
                    style={{ background: c.btnMuted, color: c.textSub }}>
                    {loadingAdminLogs ? "..." : "Refresh"}
                  </motion.button>
                </div>
                <div className="rounded-3xl overflow-hidden" style={cardStyle}>
                  {loadingAdminLogs && !adminLogsFetched ? spinner : adminActivityLogs.length === 0 ? (
                    <div className="flex items-center justify-center py-12">
                      <p className="text-sm" style={{ color: c.textSub }}>No activity logs yet</p>
                    </div>
                  ) : (
                    <div className="divide-y" style={{ borderColor: c.cardBorder }}>
                      {adminActivityLogs.slice(0, 100).map((log, i) => (
                        <div key={i} className="px-4 py-3 flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold truncate" style={{ color: c.text }}>{log.action}</p>
                            <p className="text-[10px] mt-0.5 truncate" style={{ color: c.textSub }}>
                              User #{log.userId}{log.details ? ` — ${JSON.stringify(log.details).slice(0, 60)}` : ""}
                            </p>
                          </div>
                          <p className="text-[9px] shrink-0 font-mono" style={{ color: c.textSub }}>
                            {timeAgo(log.createdAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* ─── KEY LOOKUP TAB ─── */}
            {tab === "keylookup" && (
              <motion.div key="keylookup" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>Key Lookup</p>
                <div className="rounded-3xl p-5 flex flex-col gap-4" style={cardStyle}>
                  <div className="flex gap-2">
                    <input
                      type="text" value={keyLookupInput} onChange={e => setKeyLookupInput(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && handleKeyLookup()}
                      placeholder="XXXX-XXXX" className="flex-1 rounded-2xl px-4 py-3 text-sm outline-none font-mono" style={{ ...inputStyle, letterSpacing: "0.1em" }}
                      dir="ltr"
                    />
                    <motion.button onClick={handleKeyLookup} disabled={keyLookupLoading || !keyLookupInput.trim()} whileTap={{ scale: 0.93 }}
                      className="px-5 py-3 rounded-2xl text-sm font-bold"
                      style={{ background: keyLookupInput.trim() ? c.btn : c.btnMuted, color: keyLookupInput.trim() ? c.btnText : c.textSub }}>
                      {keyLookupLoading ? "..." : "Search"}
                    </motion.button>
                  </div>
                  {keyLookupResult !== null && (
                    keyLookupResult.length === 0 ? (
                      <div className="rounded-2xl px-4 py-3 text-center" style={{ background: "rgba(255,59,48,0.07)", border: "1px solid rgba(255,59,48,0.18)" }}>
                        <p className="text-sm font-bold" style={{ color: "#ff3b30" }}>Key not found</p>
                      </div>
                    ) : keyLookupResult.map((k) => (
                      <div key={k.id} className="rounded-2xl px-4 py-4 flex flex-col gap-2" style={{ background: k.isUsed ? "rgba(255,59,48,0.05)" : "rgba(28,124,53,0.06)", border: `1px solid ${k.isUsed ? "rgba(255,59,48,0.18)" : "rgba(28,124,53,0.20)"}` }}>
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-base font-bold tracking-widest" style={{ color: c.text }}>{k.code}</span>
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full" style={{ background: k.isUsed ? "rgba(255,59,48,0.12)" : "rgba(28,124,53,0.12)", color: k.isUsed ? "#ff3b30" : "#1c7c35" }}>
                            {k.isUsed ? "Used" : "Available"}
                          </span>
                        </div>
                        <p className="text-xs" style={{ color: c.textSub }}>Duration: {k.durationDays} days</p>
                        {k.isUsed && <p className="text-xs" style={{ color: c.textSub }}>Used by User #{k.usedBy} · {k.usedAt ? timeAgo(k.usedAt) : "—"}</p>}
                        <p className="text-xs" style={{ color: c.textSub }}>Created: {timeAgo(k.createdAt)}</p>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {proofImageModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-5"
            style={{ background: "rgba(0,0,0,0.80)", backdropFilter: "blur(8px)" }}
            onClick={() => setProofImageModal(null)}
          >
            <motion.div
              initial={{ scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.88, opacity: 0 }}
              transition={{ type: "spring", damping: 22, stiffness: 280 }}
              className="relative w-full max-w-[380px]"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-widest text-white opacity-70">Payment Proof</p>
                <motion.button
                  onClick={() => setProofImageModal(null)}
                  whileTap={{ scale: 0.88 }}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                  style={{ background: "rgba(255,255,255,0.15)", color: "white" }}
                >✕</motion.button>
              </div>
              <img
                src={proofImageModal}
                alt="Payment proof"
                className="w-full rounded-3xl object-contain"
                style={{ maxHeight: "70vh", background: "rgba(0,0,0,0.30)" }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
