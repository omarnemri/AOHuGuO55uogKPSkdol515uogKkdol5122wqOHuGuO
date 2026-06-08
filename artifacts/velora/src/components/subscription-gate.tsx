import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSubscription } from "@/hooks/use-subscription";
import { useLanguage } from "@/contexts/language-context";
import { Layout } from "@/components/layout";

function KeyInput({ onSuccess, t, isRTL, lang }: {
  onSuccess: () => void;
  t: (k: any) => string;
  isRTL: boolean;
  lang: string;
}) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setError(""); setLoading(true);
    try {
      const r = await fetch("/api/subscriptions/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await r.json();
      if (r.ok) {
        setSuccess(true);
        setTimeout(() => onSuccess(), 1400);
      } else {
        const errMap: Record<string, string> = {
          code_not_found: t("sub_error_not_found"),
          code_already_used: t("sub_error_used"),
          code_required: t("sub_error_required"),
        };
        setError(errMap[data.error] ?? t("sub_error_generic"));
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([80, 40, 80]);
      }
    } catch {
      setError(lang === "tn" ? "خطأ في الاتصال" : "Connection error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 w-full">
      <motion.div
        animate={error ? { x: [-6, 6, -5, 5, -3, 3, 0] } : {}}
        transition={{ duration: 0.4 }}
      >
        <input
          type="text"
          value={code}
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(""); }}
          placeholder={t("sub_code_placeholder")}
          maxLength={9}
          autoComplete="off"
          className="w-full px-4 py-3.5 rounded-2xl text-sm font-bold text-center outline-none tracking-widest"
          style={{
            background: error ? "rgba(255,59,48,0.06)" : "#f2f2f7",
            border: error ? "1px solid rgba(255,59,48,0.3)" : "1px solid rgba(0,0,0,0.08)",
            color: "#1c1c1e", fontFamily: "monospace", fontSize: 18, letterSpacing: "0.15em",
            transition: "all 0.2s"
          }}
          dir="ltr"
        />
      </motion.div>
      {error && (
        <p className="text-xs font-medium text-center py-2 px-3 rounded-xl"
          style={{ background: "rgba(255,59,48,0.08)", color: "#FF3B30" }}>{error}</p>
      )}
      {success && (
        <p className="text-xs font-medium text-center py-2 px-3 rounded-xl"
          style={{ background: "rgba(28,124,53,0.08)", color: "#1c7c35" }}>{t("sub_success")}</p>
      )}
      <motion.button
        type="submit"
        disabled={loading || !code.trim() || success}
        whileTap={{ scale: 0.97 }}
        className="w-full h-12 rounded-2xl text-sm font-bold"
        style={{
          background: (!loading && code.trim() && !success) ? "rgba(28,28,30,0.90)" : "rgba(28,28,30,0.25)",
          backdropFilter: "blur(12px)", color: "white",
          border: "1px solid rgba(255,255,255,0.10)",
          boxShadow: (!loading && code.trim() && !success) ? "0 4px 20px rgba(0,0,0,0.18)" : "none",
        }}
      >
        {success ? t("sub_activated") : loading ? t("sub_activating") : t("sub_activate")}
      </motion.button>
    </form>
  );
}

function RequestKeyForm({ t, isRTL, lang }: { t: (k: any) => string; isRTL: boolean; lang: string }) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contact.trim()) return;
    setLoading(true); setError("");
    try {
      const r = await fetch("/api/subscriptions/request-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: name.trim(), contact: contact.trim() }),
      });
      if (r.ok) { setSent(true); }
      else { setError(t("sub_request_error")); }
    } catch {
      setError(lang === "tn" ? "خطأ في الاتصال" : "Connection error");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <p className="text-xs font-medium text-center py-3 px-3 rounded-xl"
        style={{ background: "rgba(28,124,53,0.08)", color: "#1c7c35" }}>{t("sub_request_sent")}</p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 mt-3">
      <input
        type="text" value={name} onChange={e => setName(e.target.value)} required
        placeholder={t("sub_request_name")}
        className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
        style={{ background: "#f2f2f7", border: "1px solid rgba(0,0,0,0.08)", color: "#1c1c1e" }}
      />
      <input
        type="text" value={contact} onChange={e => setContact(e.target.value)} required
        placeholder={t("sub_request_contact")}
        className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
        style={{ background: "#f2f2f7", border: "1px solid rgba(0,0,0,0.08)", color: "#1c1c1e" }}
      />
      {error && <p className="text-xs text-center" style={{ color: "#FF3B30" }}>{error}</p>}
      <motion.button
        type="submit" disabled={loading || !name.trim() || !contact.trim()} whileTap={{ scale: 0.97 }}
        className="w-full h-11 rounded-2xl text-sm font-bold"
        style={{
          background: (name.trim() && contact.trim() && !loading) ? "rgba(28,28,30,0.88)" : "rgba(0,0,0,0.08)",
          color: (name.trim() && contact.trim() && !loading) ? "white" : "#8e8e93",
        }}
      >
        {loading ? t("sub_request_sending") : t("sub_request_send")}
      </motion.button>
    </form>
  );
}

export function SubscriptionGate({ children }: { children: React.ReactNode }) {
  const { status, isActive, refetch } = useSubscription();
  const { t, isRTL, lang } = useLanguage();
  const [showRequest, setShowRequest] = useState(false);

  if (status === "loading") {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-screen">
          <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: "rgba(0,0,0,0.08)", borderTopColor: "#1c1c1e" }} />
        </div>
      </Layout>
    );
  }

  if (isActive) return <>{children}</>;

  return (
    <Layout>
      <div className="px-5 pt-14 pb-8 flex flex-col gap-5 min-h-screen" dir={isRTL ? "rtl" : "ltr"}>
        <motion.header initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold" style={{ color: "#1c1c1e", letterSpacing: "-0.02em" }}>{t("sub_gate_title")}</h1>
          <p className="text-sm mt-1.5 leading-relaxed" style={{ color: "#8e8e93" }}>{t("sub_gate_desc")}</p>
        </motion.header>

        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
          className="rounded-3xl p-6"
          style={{ background: "rgba(255,255,255,0.90)", backdropFilter: "blur(24px)", border: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 2px 16px rgba(0,0,0,0.04)" }}
        >
          <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: "#8e8e93" }}>{t("sub_enter_key")}</p>
          <KeyInput onSuccess={refetch} t={t} isRTL={isRTL} lang={lang} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.13 }}
          className="rounded-3xl p-5"
          style={{ background: "rgba(255,255,255,0.85)", backdropFilter: "blur(20px)", border: "1px solid rgba(0,0,0,0.05)" }}
        >
          <button
            onClick={() => setShowRequest(v => !v)}
            className="flex items-center justify-between w-full"
          >
            <p className="text-sm font-semibold" style={{ color: "#1c1c1e" }}>{t("sub_request_key_label")}</p>
            <span className="text-xs" style={{ color: "#8e8e93" }}>{showRequest ? "↑" : "↓"}</span>
          </button>

          <AnimatePresence>
            {showRequest && (
              <motion.div
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                style={{ overflow: "hidden" }}
              >
                <RequestKeyForm t={t} isRTL={isRTL} lang={lang} />
              </motion.div>
            )}
          </AnimatePresence>

          {!showRequest && (
            <p className="text-xs mt-2 leading-relaxed" style={{ color: "#8e8e93" }}>{t("sub_gate_hint")}</p>
          )}
        </motion.div>
      </div>
    </Layout>
  );
}

const shakeVariants = {
  shake: { x: [-8, 8, -6, 6, -4, 4, 0], transition: { duration: 0.4 } },
  idle: { x: 0 },
};

export function AccessBlockedPopup({
  show,
  onClose,
  onActivate,
}: {
  show: boolean;
  onClose: () => void;
  onActivate: () => void;
}) {
  const { t, isRTL } = useLanguage();

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
          style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(6px)" }}
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.88, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.88, opacity: 0, y: 20 }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
            className="rounded-3xl p-7 w-full max-w-sm flex flex-col items-center gap-4"
            style={{ background: "rgba(255,255,255,0.96)", boxShadow: "0 24px 60px rgba(0,0,0,0.18)" }}
            dir={isRTL ? "rtl" : "ltr"}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-2xl mb-1"
              style={{ background: "rgba(255,59,48,0.10)" }}>
              🔒
            </div>
            <div className="text-center">
              <h2 className="text-lg font-bold mb-1" style={{ color: "#1c1c1e" }}>{t("sub_blocked_title")}</h2>
              <p className="text-sm leading-relaxed" style={{ color: "#8e8e93" }}>{t("sub_blocked_desc")}</p>
            </div>
            <motion.button
              onClick={onActivate}
              whileTap={{ scale: 0.96 }}
              className="w-full h-12 rounded-2xl text-sm font-bold"
              style={{ background: "rgba(28,28,30,0.92)", color: "white", boxShadow: "0 4px 16px rgba(0,0,0,0.18)" }}
            >
              {t("sub_blocked_cta")}
            </motion.button>
            <button onClick={onClose} className="text-xs font-medium" style={{ color: "#8e8e93" }}>
              {isRTL ? "إغلاق" : "Dismiss"}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
