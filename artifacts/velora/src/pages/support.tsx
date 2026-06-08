import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { Layout } from "@/components/layout";
import { useLanguage } from "@/contexts/language-context";
import { useAuth } from "@/hooks/use-auth";
import { useColors } from "@/hooks/use-colors";

type SupportMessage = {
  id: number;
  threadId: number;
  senderType: "user" | "admin";
  content: string;
  readByUser: boolean;
  createdAt: string;
};

type ThreadData = {
  thread: { id: number; status: string; updatedAt: string };
  messages: SupportMessage[];
};

const ADMIN_SUGGESTIONS = {
  tn: [
    "كيفاش نشتري مفتاح تفعيل؟",
    "قداش يكلّف الاشتراك؟",
    "ما وصلنيش المفتاح",
    "أشنو طرق الدفع المتاحة؟",
    "عمري الاشتراك منتهي",
  ],
  en: [
    "How do I get an activation key?",
    "How much does the subscription cost?",
    "I didn't receive my key",
    "What payment methods are available?",
    "My subscription expired",
  ],
};

const PAYMENT_METHODS_TN = [
  "فلوسي (Flouci)",
  "D17",
  "CCP",
  "بريدي موب",
  "باراتاك",
  "تحويل بنكي",
  "عملة رقمية (Crypto)",
  "أوريدو مي (Ooredoo)",
  "طريقة أخرى",
];
const PAYMENT_METHODS_EN = [
  "Flouci",
  "D17",
  "CCP",
  "Baridimob",
  "Baratak",
  "Bank Transfer",
  "Crypto (USDT/BTC)",
  "Ooredoo Money",
  "Other",
];

const CATEGORIES_TN = [
  { id: "payment", label: "مشكلة في الدفع" },
  { id: "account", label: "مشكلة في الحساب" },
  { id: "subscription", label: "الاشتراك" },
  { id: "technical", label: "مشكلة تقنية" },
  { id: "buy_key", label: "شراء مفتاح" },
  { id: "other", label: "أخرى" },
];
const CATEGORIES_EN = [
  { id: "payment", label: "Payment Issue" },
  { id: "account", label: "Account Issue" },
  { id: "subscription", label: "Subscription" },
  { id: "technical", label: "Technical Problem" },
  { id: "buy_key", label: "Buy Key" },
  { id: "other", label: "Other" },
];

const DURATION_OPTIONS_TN = [
  { label: "شهر واحد (30 يوم)", days: 30 },
  { label: "3 أشهر (90 يوم)", days: 90 },
  { label: "6 أشهر (180 يوم)", days: 180 },
  { label: "سنة كاملة (365 يوم)", days: 365 },
];
const DURATION_OPTIONS_EN = [
  { label: "1 month (30 days)", days: 30 },
  { label: "3 months (90 days)", days: 90 },
  { label: "6 months (180 days)", days: 180 },
  { label: "1 year (365 days)", days: 365 },
];

function formatTime(iso: string, lang: string) {
  return new Date(iso).toLocaleTimeString(lang === "tn" ? "ar-TN" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isImageContent(content: string) {
  return (
    content.startsWith("data:image/") ||
    content.startsWith("http://") ||
    content.startsWith("https://")
  );
}

function isPurchaseRequest(content: string) {
  return content.startsWith("🛒 BUY_REQUEST:");
}

function renderPurchaseRequest(content: string, lang: string) {
  try {
    const json = content.replace("🛒 BUY_REQUEST:", "").trim();
    const parsed = JSON.parse(json);
    if (lang === "tn") {
      return `طلب شراء مفتاح:\n• طريقة الدفع: ${parsed.method}\n• المدة: ${parsed.durationLabel}\n• ملاحظات: ${parsed.notes || "—"}`;
    }
    return `Key Purchase Request:\n• Payment: ${parsed.method}\n• Duration: ${parsed.durationLabel}\n• Notes: ${parsed.notes || "—"}`;
  } catch {
    return content;
  }
}

export default function Support() {
  const { t, isRTL, lang } = useLanguage();
  const { user } = useAuth();
  const c = useColors();
  const [data, setData] = useState<ThreadData | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState("");
  const [showBuyForm, setShowBuyForm] = useState(false);
  const [buyMethod, setBuyMethod] = useState("");
  const [buyDuration, setBuyDuration] = useState(0);
  const [buyNotes, setBuyNotes] = useState("");
  const [buySubmitting, setBuySubmitting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const scroll = () =>
    setTimeout(
      () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }),
      60,
    );

  const fetchThread = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const r = await fetch("/api/support/thread", { credentials: "include" });
      if (r.ok) {
        const d = await r.json();
        setData(d);
        scroll();
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchThread();
    pollingRef.current = setInterval(() => fetchThread(true), 5000);
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [fetchThread]);

  const handleSend = async (text?: string) => {
    const rawContent = (text ?? input).trim();
    if (!rawContent || sending) return;
    const categories = lang === "tn" ? CATEGORIES_TN : CATEGORIES_EN;
    const catLabel = selectedCategory ? categories.find(c => c.id === selectedCategory)?.label : null;
    const content = catLabel && !data?.messages?.length ? `[${catLabel}] ${rawContent}` : rawContent;
    setInput("");
    setSending(true);
    if (selectedCategory) setSelectedCategory(null);
    try {
      const r = await fetch("/api/support/thread/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (r.ok) {
        const msg = await r.json();
        setData((prev) =>
          prev ? { ...prev, messages: [...prev.messages, msg] } : prev,
        );
        scroll();
      }
    } finally {
      setSending(false);
    }
  };

  const handleBuySubmit = async () => {
    if (!buyMethod || !buyDuration || buySubmitting) return;
    const durationOptions = lang === "tn" ? DURATION_OPTIONS_TN : DURATION_OPTIONS_EN;
    const durationLabel = durationOptions.find(d => d.days === buyDuration)?.label ?? String(buyDuration);
    const payload = JSON.stringify({ method: buyMethod, duration: buyDuration, durationLabel, notes: buyNotes });
    const content = `🛒 BUY_REQUEST:${payload}`;
    setBuySubmitting(true);
    try {
      const r = await fetch("/api/support/thread/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (r.ok) {
        const msg = await r.json();
        setData((prev) =>
          prev ? { ...prev, messages: [...prev.messages, msg] } : prev,
        );
        scroll();
        setShowBuyForm(false);
        setBuyMethod("");
        setBuyDuration(0);
        setBuyNotes("");
      }
    } finally {
      setBuySubmitting(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError("");
    if (file.size > 2 * 1024 * 1024) {
      setImageError(t("support_image_too_large"));
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const base64 = ev.target?.result as string;
      if (!base64) return;
      setSending(true);
      try {
        const r = await fetch("/api/support/thread/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ content: base64 }),
        });
        if (r.ok) {
          const msg = await r.json();
          setData((prev) =>
            prev ? { ...prev, messages: [...prev.messages, msg] } : prev,
          );
          scroll();
        }
      } finally {
        setSending(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const suggestions = lang === "tn" ? ADMIN_SUGGESTIONS.tn : ADMIN_SUGGESTIONS.en;
  const paymentMethods = lang === "tn" ? PAYMENT_METHODS_TN : PAYMENT_METHODS_EN;
  const durationOptions = lang === "tn" ? DURATION_OPTIONS_TN : DURATION_OPTIONS_EN;

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-screen">
          <div
            className="w-8 h-8 rounded-full border-2 animate-spin"
            style={{
              borderColor: c.isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)",
              borderTopColor: c.text,
            }}
          />
        </div>
      </Layout>
    );
  }

  const messages = data?.messages ?? [];
  const isOpen = data?.thread.status === "open";

  const headerStyle = {
    background: c.header,
    backdropFilter: "blur(32px)",
    WebkitBackdropFilter: "blur(32px)",
    borderBottom: `1px solid ${c.headerBorder}`,
  };

  const msgBubbleUser: React.CSSProperties = {
    background: c.isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.88)",
    color: c.isDark ? c.text : "white",
    border: c.isDark ? "1px solid rgba(255,255,255,0.10)" : "1px solid rgba(255,255,255,0.10)",
    boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
  };

  const msgBubbleAdmin: React.CSSProperties = {
    background: c.card,
    color: c.text,
    border: `1px solid ${c.cardBorder}`,
    boxShadow: c.cardShadow,
  };

  return (
    <div className="min-h-[100dvh] w-full flex justify-center" style={{ background: c.bg }}>
      <div className="w-full max-w-[430px] flex flex-col h-[100dvh]" style={{ background: c.bg }}>
        <header className="px-4 py-3 flex items-center gap-3 sticky top-0 z-50" style={headerStyle}>
          <Link href="/settings">
            <motion.div
              whileTap={{ scale: 0.91 }}
              className="px-3.5 py-2 rounded-2xl text-xs font-bold shrink-0"
              style={{ background: c.btnMuted, color: c.text }}
            >
              {isRTL ? "‹ رجع" : "‹ Back"}
            </motion.div>
          </Link>
          <div className="flex-1 min-w-0" dir={isRTL ? "rtl" : "ltr"}>
            <h1 className="text-sm font-bold leading-tight" style={{ color: c.text }}>{t("support_title")}</h1>
            <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>{t("support_subtitle")}</p>
          </div>
          <div
            className="px-3 py-1.5 rounded-2xl text-xs font-bold shrink-0"
            style={{
              background: isOpen
                ? "rgba(28,124,53,0.10)"
                : c.isDark ? "rgba(255,255,255,0.08)" : "rgba(142,142,147,0.12)",
              color: isOpen ? "#1c7c35" : c.textSub,
            }}
          >
            {isOpen ? t("support_open") : t("support_closed")}
          </div>
        </header>

        <div
          className="flex-1 overflow-y-auto px-4 py-4 pb-32 no-scrollbar flex flex-col gap-3"
          dir={isRTL ? "rtl" : "ltr"}
        >
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-4" dir={isRTL ? "rtl" : "ltr"}>
              <div
                className="w-14 h-14 rounded-3xl flex items-center justify-center text-2xl font-bold"
                style={{ background: c.isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.05)", color: c.textSub }}
              >
                S
              </div>
              <div>
                <p className="text-base font-bold mb-1" style={{ color: c.text }}>{t("support_empty_title")}</p>
                <p className="text-sm" style={{ color: c.textSub }}>{t("support_empty_sub")}</p>
              </div>

              {/* Category selector */}
              <div className="w-full">
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3 text-center" style={{ color: c.textSub }}>
                  {lang === "tn" ? "اختر نوع الطلب" : "Select topic"}
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {(lang === "tn" ? CATEGORIES_TN : CATEGORIES_EN).map((cat) => (
                    <motion.button
                      key={cat.id}
                      onClick={() => {
                        if (cat.id === "buy_key") { setShowBuyForm(true); return; }
                        setSelectedCategory(selectedCategory === cat.id ? null : cat.id);
                      }}
                      whileTap={{ scale: 0.94 }}
                      className="px-4 py-2 rounded-2xl text-xs font-semibold"
                      style={{
                        background: selectedCategory === cat.id
                          ? c.btn
                          : cat.id === "buy_key"
                            ? "rgba(28,124,53,0.10)"
                            : c.card,
                        border: selectedCategory === cat.id
                          ? "none"
                          : `1px solid ${cat.id === "buy_key" ? "rgba(28,124,53,0.25)" : c.cardBorder}`,
                        color: selectedCategory === cat.id
                          ? c.btnText
                          : cat.id === "buy_key"
                            ? "#1c7c35"
                            : c.text,
                        boxShadow: c.cardShadow,
                      }}
                    >
                      {cat.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Quick questions */}
              <div className="w-full">
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3 text-center" style={{ color: c.textSub }}>
                  {t("support_quick_questions")}
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {suggestions.map((s) => (
                    <motion.button
                      key={s}
                      onClick={() => handleSend(s)}
                      whileTap={{ scale: 0.94 }}
                      className="px-4 py-2.5 rounded-2xl text-xs font-semibold"
                      style={{ background: c.card, border: `1px solid ${c.cardBorder}`, color: c.text, boxShadow: c.cardShadow }}
                    >
                      {s}
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {messages.map((msg, i) => {
              const isUser = msg.senderType === "user";
              const isImg = isImageContent(msg.content);
              const isBuy = isPurchaseRequest(msg.content);

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}
                >
                  {(!messages[i - 1] || messages[i - 1]!.senderType !== msg.senderType) && (
                    <p className="text-[10px] font-bold px-1" style={{ color: c.textSub }}>
                      {isUser ? (user?.username ?? t("support_you")) : t("support_admin_badge")}
                    </p>
                  )}
                  <div
                    className="max-w-[82%]"
                    style={{
                      ...(isUser ? msgBubbleUser : msgBubbleAdmin),
                      borderRadius: isUser
                        ? (isRTL ? "18px 18px 18px 4px" : "18px 18px 4px 18px")
                        : (isRTL ? "18px 18px 4px 18px" : "18px 18px 18px 4px"),
                      padding: isImg ? 4 : "12px 16px",
                    }}
                  >
                    {isImg ? (
                      <img
                        src={msg.content}
                        alt="attachment"
                        className="rounded-2xl max-w-[240px] max-h-[240px] object-cover"
                        style={{ display: "block" }}
                      />
                    ) : isBuy ? (
                      <div className="flex flex-col gap-1">
                        <p className="text-xs font-bold mb-1" style={{ color: isUser ? (c.isDark ? c.text : "white") : c.textSub }}>
                          {lang === "tn" ? "طلب شراء" : "Purchase Request"}
                        </p>
                        <span className="text-sm leading-relaxed whitespace-pre-line">
                          {renderPurchaseRequest(msg.content, lang)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm leading-relaxed">{msg.content}</span>
                    )}
                  </div>
                  <p className="text-[10px] px-1" style={{ color: c.textSub }}>
                    {formatTime(msg.createdAt, lang)}
                  </p>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {messages.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {suggestions.slice(0, 3).map((s) => (
                <motion.button
                  key={s}
                  onClick={() => handleSend(s)}
                  whileTap={{ scale: 0.94 }}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-semibold"
                  style={{
                    background: c.card,
                    border: `1px solid ${c.cardBorder}`,
                    color: c.textMuted,
                  }}
                >
                  {s}
                </motion.button>
              ))}
              <motion.button
                onClick={() => setShowBuyForm(true)}
                whileTap={{ scale: 0.94 }}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold"
                style={{ background: c.btnMuted, color: c.text }}
              >
                {lang === "tn" ? "اشتري مفتاح" : "Buy Key"}
              </motion.button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <AnimatePresence>
          {showBuyForm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 flex items-end"
              style={{ background: "rgba(0,0,0,0.45)" }}
              onClick={(e) => { if (e.target === e.currentTarget) setShowBuyForm(false); }}
            >
              <motion.div
                initial={{ y: 80, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 80, opacity: 0 }}
                className="w-full rounded-t-[2rem] px-6 pt-6 pb-10 flex flex-col gap-4"
                style={{ background: c.card, borderTop: `1px solid ${c.cardBorder}` }}
                dir={isRTL ? "rtl" : "ltr"}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold" style={{ color: c.text }}>
                    {lang === "tn" ? "طلب شراء مفتاح تفعيل" : "Buy Activation Key"}
                  </h2>
                  <button onClick={() => setShowBuyForm(false)} style={{ color: c.textSub, fontSize: 20, fontWeight: 700 }}>×</button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                    {lang === "tn" ? "طريقة الدفع" : "Payment Method"}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {paymentMethods.map((m) => (
                      <button
                        key={m}
                        onClick={() => setBuyMethod(m)}
                        className="px-3 py-2 rounded-xl text-xs font-bold transition-all"
                        style={{
                          background: buyMethod === m ? c.btn : c.btnMuted,
                          color: buyMethod === m ? c.btnText : c.textMuted,
                          border: `1px solid ${buyMethod === m ? c.cardBorder : "transparent"}`,
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                    {lang === "tn" ? "مدة الاشتراك" : "Subscription Duration"}
                  </label>
                  <div className="flex flex-col gap-2">
                    {durationOptions.map((d) => (
                      <button
                        key={d.days}
                        onClick={() => setBuyDuration(d.days)}
                        className="px-4 py-2.5 rounded-xl text-sm font-semibold text-start transition-all"
                        style={{
                          background: buyDuration === d.days ? c.btn : c.btnMuted,
                          color: buyDuration === d.days ? c.btnText : c.text,
                        }}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                    {lang === "tn" ? "ملاحظات إضافية (اختياري)" : "Additional Notes (optional)"}
                  </label>
                  <input
                    type="text"
                    value={buyNotes}
                    onChange={(e) => setBuyNotes(e.target.value)}
                    placeholder={lang === "tn" ? "أضف أي معلومة إضافية..." : "Any additional info..."}
                    className="w-full px-4 py-3 rounded-2xl text-sm outline-none"
                    style={{ background: c.inputBg, border: `1px solid ${c.inputBorder}`, color: c.text, fontFamily: "inherit" }}
                    dir={isRTL ? "rtl" : "ltr"}
                  />
                </div>

                <motion.button
                  onClick={handleBuySubmit}
                  disabled={!buyMethod || !buyDuration || buySubmitting}
                  whileTap={{ scale: 0.97 }}
                  className="w-full py-3.5 rounded-2xl text-sm font-bold"
                  style={{
                    background: buyMethod && buyDuration ? c.btn : c.btnMuted,
                    color: buyMethod && buyDuration ? c.btnText : c.textSub,
                  }}
                >
                  {buySubmitting ? "..." : (lang === "tn" ? "أرسل الطلب" : "Send Request")}
                </motion.button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className="absolute bottom-0 w-full px-4 py-3 flex flex-col gap-1"
          style={{
            background: c.header,
            backdropFilter: "blur(32px)",
            WebkitBackdropFilter: "blur(32px)",
            borderTop: `1px solid ${c.headerBorder}`,
          }}
        >
          {imageError && (
            <p className="text-xs text-center" style={{ color: "#FF3B30" }}>{imageError}</p>
          )}
          <div className="flex items-center gap-2">
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            <motion.button
              onClick={() => fileInputRef.current?.click()}
              disabled={!isOpen || sending}
              whileTap={{ scale: 0.88 }}
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 text-[10px] font-bold"
              style={{ background: c.btnMuted, color: c.textSub }}
            >
              ↓
            </motion.button>
            <div
              className="flex-1 flex items-center gap-2 px-4 py-2 rounded-3xl"
              style={{
                background: c.inputBg,
                border: `1px solid ${c.inputBorder}`,
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
              }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder={t("support_placeholder")}
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: c.text, fontFamily: "inherit" }}
                dir={isRTL ? "rtl" : "ltr"}
                disabled={!isOpen}
              />
              <motion.button
                onClick={() => handleSend()}
                disabled={!input.trim() || sending || !isOpen}
                whileTap={{ scale: 0.88 }}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[9px] font-bold"
                style={{
                  background: input.trim() && !sending && isOpen ? c.btn : c.btnMuted,
                  color: input.trim() && !sending && isOpen ? c.btnText : c.textSub,
                }}
              >
                {sending ? "..." : t("support_send")}
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
