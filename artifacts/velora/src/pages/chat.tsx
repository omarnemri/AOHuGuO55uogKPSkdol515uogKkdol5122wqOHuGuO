import { useState, useEffect, useRef } from "react";
import {
  useGetConversations,
  useCreateConversation,
  useGetConversation,
} from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { useVoiceRecorder } from "@workspace/integrations-openai-ai-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/language-context";
import { useLocation } from "wouter";
import { useColors } from "@/hooks/use-colors";
import { useFeatureLock } from "@/contexts/feature-lock-context";
import { useSubscription } from "@/hooks/use-subscription";
import { sounds } from "@/lib/sounds";

type Msg = { id: number; role: string; content: string; createdAt: string };

const TOPIC_CATEGORIES_TN = [
  {
    label: "تسويق",
    topics: [
      "إعداد إعلانات Meta Ads",
      "كيف تكتب Copywriting يبيع",
      "أفضل أوقات النشر على Instagram",
      "كيف تستهدف الجمهور الصح",
    ],
  },
  {
    label: "مبيعات",
    topics: [
      "كيف تغلق صفقة عبر DM",
      "التعامل مع العملاء الصعبين",
      "أسعار التوصيل في تونس",
      "كيف تتعامل مع المرتجعات",
    ],
  },
  {
    label: "منتجات",
    topics: [
      "الشراء من الجملة والمفرق",
      "تفاوض مع الموردين",
      "تحسين صفحة المتجر",
      "تنويع المنتجات بذكاء",
    ],
  },
];

const TOPIC_CATEGORIES_EN = [
  {
    label: "Marketing",
    topics: [
      "Meta Ads Setup",
      "Copywriting for Products",
      "Best Posting Times on Instagram",
      "How to Target the Right Audience",
    ],
  },
  {
    label: "Sales",
    topics: [
      "Closing Deals via DM",
      "Dealing with Difficult Customers",
      "Shipping Company Rates",
      "Dealing with Returns",
    ],
  },
  {
    label: "Products",
    topics: [
      "Sourcing from Wholesale",
      "Supplier Negotiation Tips",
      "Store Optimization & Funnel Conversion",
      "Smart Product Diversification",
    ],
  },
];

const TOPICS_TN = TOPIC_CATEGORIES_TN.flatMap((c) => c.topics);
const TOPICS_EN = TOPIC_CATEGORIES_EN.flatMap((c) => c.topics);

function useUnreadSupport() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const poll = async () => {
      try {
        const r = await fetch("/api/support/thread/unread", { credentials: "include" });
        if (r.ok) { const d = await r.json(); setUnread(d.count ?? 0); }
      } catch {}
    };
    poll();
    const id = setInterval(poll, 10000);
    return () => clearInterval(id);
  }, []);
  return unread;
}

export default function Chat() {
  const { t, isRTL, lang } = useLanguage();
  const c = useColors();
  const [, setLocation] = useLocation();
  const { triggerLock } = useFeatureLock();
  const { isActive } = useSubscription();
  const { data: conversations, refetch } = useGetConversations();
  const createConv = useCreateConversation();
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [localMessages, setLocalMessages] = useState<Msg[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const unreadSupport = useUnreadSupport();

  const { data: activeConv } = useGetConversation(activeId || 0, {
    query: { enabled: !!activeId },
  });

  useEffect(() => {
    if (activeConv?.messages) {
      setLocalMessages(activeConv.messages as Msg[]);
      scrollBottom();
    }
  }, [activeConv]);

  const scrollBottom = () =>
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);

  const dateLocale = lang === "tn" ? "ar-TN" : "en-US";

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (deletingId) return;
    setDeletingId(id);
    try {
      await fetch(`/api/openai/conversations/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      refetch();
    } finally {
      setDeletingId(null);
    }
  };

  const startChat = (title?: string) => {
    if (!isActive) { triggerLock(); return; }
    const defaultTitle = `${t("chat_default_title")} ${new Date().toLocaleDateString(dateLocale)}`;
    createConv.mutate(
      { data: { title: title ?? defaultTitle } },
      { onSuccess: (d) => { setActiveId(d.id); setLocalMessages([]); refetch(); } }
    );
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setImagePreview(dataUrl);
      setImageBase64(dataUrl.split(",")[1] ?? null);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async () => {
    if ((!input.trim() && !imageBase64) || !activeId || isStreaming) return;
    if (!isActive) { triggerLock(); return; }
    const displayContent = imageBase64 && !input.trim()
      ? (isRTL ? "[صورة]" : "[Image]")
      : input;
    const msg: Msg = { id: Date.now(), role: "user", content: displayContent, createdAt: new Date().toISOString() };
    setLocalMessages((p) => [...p, msg]);
    setInput("");
    const sentImage = imageBase64;
    setImageBase64(null);
    setImagePreview(null);
    setIsStreaming(true);
    scrollBottom();

    try {
      const res = await fetch(`/api/openai/conversations/${activeId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: displayContent, imageBase64: sentImage }),
      });
      if (!res.body) throw new Error();
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      const ai: Msg = { id: Date.now() + 1, role: "assistant", content: "", createdAt: new Date().toISOString() };
      setLocalMessages((p) => [...p, { ...ai }]);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of dec.decode(value).split("\n")) {
          if (!line.trim().startsWith("data: ")) continue;
          try {
            const d = JSON.parse(line.replace("data: ", ""));
            if (d.done) break;
            if (d.content) {
              ai.content += d.content;
              setLocalMessages((p) => { const a = [...p]; a[a.length - 1] = { ...ai }; return a; });
              scrollBottom();
            }
          } catch {}
        }
      }
    } catch {}
    setIsStreaming(false);
  };

  const voice = useVoiceRecorder();
  const recognitionRef = useRef<any>(null);
  const [voiceListening, setVoiceListening] = useState(false);

  const sendTranscript = async (transcript: string) => {
    if (!transcript.trim() || !activeId || isStreaming || !isActive) return;
    sounds.tap();
    const userMsg: Msg = { id: Date.now(), role: "user", content: transcript.trim(), createdAt: new Date().toISOString() };
    setLocalMessages((p) => [...p, userMsg]);
    setIsStreaming(true);
    scrollBottom();
    try {
      const res = await fetch(`/api/openai/conversations/${activeId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: transcript.trim() }),
      });
      if (res.body) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        const ai: Msg = { id: Date.now() + 1, role: "assistant", content: "", createdAt: new Date().toISOString() };
        setLocalMessages((p) => [...p, { ...ai }]);
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          for (const line of dec.decode(value).split("\n")) {
            if (!line.trim().startsWith("data: ")) continue;
            try {
              const d = JSON.parse(line.replace("data: ", ""));
              if (d.done) break;
              if (d.content) {
                ai.content += d.content;
                setLocalMessages((p) => { const a = [...p]; a[a.length - 1] = { ...ai }; return a; });
                scrollBottom();
              }
            } catch {}
          }
        }
      }
    } finally { setIsStreaming(false); }
  };

  const handleVoice = async () => {
    if (!activeId) return;
    if (!isActive) { triggerLock(); return; }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      if (voiceListening) {
        recognitionRef.current?.stop();
        setVoiceListening(false);
        return;
      }
      const recognition = new SpeechRecognition();
      recognition.lang = lang === "tn" ? "ar-TN" : "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;
      recognition.onresult = (event: any) => {
        const transcript = event.results[0]?.[0]?.transcript ?? "";
        setVoiceListening(false);
        if (transcript.trim()) {
          setInput(transcript.trim());
          sendTranscript(transcript.trim());
        }
      };
      recognition.onerror = () => setVoiceListening(false);
      recognition.onend = () => setVoiceListening(false);
      try { recognition.start(); setVoiceListening(true); sounds.tap(); } catch { setVoiceListening(false); }
      return;
    }

    if (voice.isRecording) {
      const blob = await voice.stopRecording();
      if (blob) {
        const formData = new FormData();
        formData.append("audio", blob, "voice.webm");
        setIsStreaming(true);
        const placeholder = lang === "tn" ? "رسالة صوتية" : "Voice message";
        const userMsg: Msg = { id: Date.now(), role: "user", content: placeholder, createdAt: new Date().toISOString() };
        setLocalMessages((p) => [...p, userMsg]);
        scrollBottom();
        try {
          const res = await fetch(`/api/openai/conversations/${activeId}/voice-messages`, {
            method: "POST",
            credentials: "include",
            body: formData,
          });
          if (res.body) {
            const reader = res.body.getReader();
            const dec = new TextDecoder();
            const ai: Msg = { id: Date.now() + 1, role: "assistant", content: "", createdAt: new Date().toISOString() };
            setLocalMessages((p) => [...p, { ...ai }]);
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              for (const line of dec.decode(value).split("\n")) {
                if (!line.trim().startsWith("data: ")) continue;
                try {
                  const d = JSON.parse(line.replace("data: ", ""));
                  if (d.done) break;
                  if (d.content) {
                    ai.content += d.content;
                    setLocalMessages((p) => { const a = [...p]; a[a.length - 1] = { ...ai }; return a; });
                    scrollBottom();
                  }
                } catch {}
              }
            }
          }
        } finally { setIsStreaming(false); }
      }
    } else { await voice.startRecording(); sounds.tap(); }
  };

  const SupportBanner = () => (
    <motion.button
      onClick={() => setLocation("/support")}
      whileTap={{ scale: 0.97 }}
      className="w-full flex items-center justify-between px-5 py-4 rounded-2xl"
      style={{
        background: unreadSupport > 0 ? (c.isDark ? "rgba(255,255,255,0.06)" : "rgba(28,28,30,0.06)") : c.card,
        border: `1px solid ${unreadSupport > 0 ? (c.isDark ? "rgba(255,255,255,0.14)" : "rgba(28,28,30,0.14)") : c.cardBorder}`,
        backdropFilter: "blur(16px)",
        boxShadow: c.cardShadow,
      }}
    >
      <div className="flex items-center gap-3" dir={isRTL ? "rtl" : "ltr"}>
        <div className="relative">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold"
            style={{ background: c.tag, color: c.text }}
          >
            {isRTL ? "دعم" : "Sup"}
          </div>
          {unreadSupport > 0 && (
            <motion.div
              initial={{ scale: 0 }} animate={{ scale: 1 }}
              className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full"
              style={{ background: "#ff3b30", border: `2px solid ${c.bg}` }}
            />
          )}
        </div>
        <div className="text-left" dir={isRTL ? "rtl" : "ltr"}>
          <p className="text-sm font-bold" style={{ color: c.text }}>
            {isRTL ? "محادثة مع الدعم" : "Contact Support"}
          </p>
          <p className="text-xs" style={{ color: c.textSub }}>
            {unreadSupport > 0
              ? (isRTL ? `${unreadSupport} رسالة جديدة من الدعم` : `${unreadSupport} new message${unreadSupport > 1 ? "s" : ""} from support`)
              : (isRTL ? "اطلب مفتاح تفعيل أو تواصل مع الفريق" : "Request an activation key or contact the team")}
          </p>
        </div>
      </div>
      <span style={{ color: c.textSub }}>›</span>
    </motion.button>
  );

  if (!activeId) {
    return (
      <Layout>
        <div className="px-5 pt-14 pb-6 flex flex-col gap-4" dir={isRTL ? "rtl" : "ltr"} style={{ background: c.bg }}>
          <header className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold" style={{ color: c.text, letterSpacing: "-0.02em" }}>
                {t("chat_page_title")}
              </h1>
              <p className="text-sm mt-0.5" style={{ color: c.textSub }}>
                {t("chat_page_subtitle")}
              </p>
            </div>
            <motion.button
              onClick={() => startChat()}
              disabled={createConv.isPending}
              whileTap={{ scale: 0.92 }}
              className="px-4 py-2 rounded-2xl text-xs font-bold mt-1"
              style={{
                background: c.btn,
                backdropFilter: "blur(12px)",
                color: c.btnText,
                border: "1px solid rgba(255,255,255,0.10)",
                boxShadow: "0 2px 10px rgba(0,0,0,0.15)",
              }}
            >
              {createConv.isPending ? "..." : t("chat_new_btn")}
            </motion.button>
          </header>

          <SupportBanner />

          {/* Quick chip topics */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
              {t("chat_quick_topics")}
            </p>
            <div className="flex flex-wrap gap-2">
              {(lang === "tn" ? TOPICS_TN : TOPICS_EN).map((topic) => (
                <motion.button
                  key={topic}
                  onClick={() => startChat(topic)}
                  whileTap={{ scale: 0.94 }}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold"
                  style={{
                    background: c.card,
                    backdropFilter: "blur(16px)",
                    border: `1px solid ${c.cardBorder}`,
                    color: c.text,
                    boxShadow: c.cardShadow,
                  }}
                >
                  {topic}
                </motion.button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {(lang === "tn" ? TOPIC_CATEGORIES_TN : TOPIC_CATEGORIES_EN).map((cat) => (
              <div key={cat.label}>
                <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>
                  {cat.label}
                </p>
                <div className="flex flex-col gap-1.5">
                  {cat.topics.map((topic) => (
                    <motion.button
                      key={topic}
                      onClick={() => startChat(topic)}
                      whileTap={{ scale: 0.98 }}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-semibold text-left"
                      style={{
                        background: c.card,
                        backdropFilter: "blur(16px)",
                        border: `1px solid ${c.cardBorder}`,
                        color: c.text,
                        boxShadow: c.cardShadow,
                      }}
                      dir={isRTL ? "rtl" : "ltr"}
                    >
                      <span>{topic}</span>
                      <span style={{ color: c.textSub }}>›</span>
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {conversations && conversations.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                {t("chat_history_section")}
              </p>
              <div className="flex flex-col gap-1.5">
                {conversations.slice(0, 12).map((conv) => (
                  <div
                    key={conv.id}
                    dir="ltr"
                    className="rounded-2xl flex items-center overflow-hidden"
                    style={{
                      background: c.card,
                      backdropFilter: "blur(16px)",
                      border: `1px solid ${c.cardBorder}`,
                      boxShadow: c.cardShadow,
                    }}
                  >
                    <motion.button
                      onClick={() => setActiveId(conv.id)}
                      whileTap={{ scale: 0.98 }}
                      className="flex-1 px-5 py-4 flex items-center justify-between min-w-0"
                    >
                      <div className="min-w-0" dir={isRTL ? "rtl" : "ltr"}>
                        <p className="text-sm font-semibold truncate" style={{ color: c.text }}>
                          {conv.title || t("chat_default_name")}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: c.textSub }}>
                          {new Date(conv.updatedAt).toLocaleDateString(dateLocale, {
                            month: "short", day: "numeric",
                          })}
                        </p>
                      </div>
                      <span className="text-sm ml-3 shrink-0" style={{ color: c.textSub }}>›</span>
                    </motion.button>
                    <motion.button
                      onClick={(e) => handleDelete(conv.id, e)}
                      whileTap={{ scale: 0.88 }}
                      disabled={deletingId === conv.id}
                      className="w-10 h-10 flex items-center justify-center shrink-0 mr-2 rounded-xl text-xs font-bold"
                      style={{
                        background: "rgba(255,59,48,0.08)",
                        color: "#ff3b30",
                        opacity: deletingId === conv.id ? 0.4 : 1,
                      }}
                      title={t("chat_delete")}
                    >
                      {deletingId === conv.id ? "..." : "✕"}
                    </motion.button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(!conversations || conversations.length === 0) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center py-14 text-center gap-3"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-2"
                style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                <svg viewBox="0 0 40 34" width={28} height={24}>
                  <rect x="2" y="20" width="7" height="12" rx="2" fill={c.isDark ? "rgba(255,255,255,0.25)" : "rgba(28,28,30,0.20)"} />
                  <rect x="11.5" y="12" width="7" height="20" rx="2" fill={c.isDark ? "rgba(255,255,255,0.40)" : "rgba(28,28,30,0.35)"} />
                  <rect x="21" y="5" width="7" height="27" rx="2" fill={c.isDark ? "rgba(255,255,255,0.58)" : "rgba(28,28,30,0.52)"} />
                  <rect x="30.5" y="0" width="7" height="32" rx="2" fill={c.isDark ? "rgba(255,255,255,0.78)" : "rgba(28,28,30,0.72)"} />
                </svg>
              </div>
              <p className="text-base font-bold" style={{ color: c.text }}>{t("chat_empty_title")}</p>
              <p className="text-sm max-w-[200px] leading-relaxed" style={{ color: c.textSub }}>{t("chat_empty_sub")}</p>
              <motion.button
                onClick={() => startChat()}
                whileTap={{ scale: 0.95 }}
                disabled={createConv.isPending}
                className="mt-2 px-6 py-3 rounded-2xl text-sm font-bold"
                style={{ background: c.btn, color: c.btnText }}
              >
                {lang === "tn" ? "ابدأ محادثة جديدة" : "Start a Conversation"}
              </motion.button>
            </motion.div>
          )}
        </div>
      </Layout>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full flex justify-center" style={{ background: c.bg }}>
      <div className="w-full max-w-[430px] flex flex-col h-[100dvh]" style={{ background: c.bg }}>
        <header
          className="px-5 py-3 flex items-center justify-between sticky top-0 z-50"
          style={{
            background: c.header,
            backdropFilter: "blur(32px)",
            WebkitBackdropFilter: "blur(32px)",
            borderBottom: `1px solid ${c.headerBorder}`,
          }}
        >
          <motion.button
            onClick={() => setActiveId(null)}
            whileTap={{ scale: 0.94 }}
            className="px-3.5 py-2 rounded-2xl text-xs font-bold"
            style={{ background: c.btnMuted, color: c.text }}
          >
            {t("chat_back")}
          </motion.button>
          <p className="text-sm font-bold truncate max-w-[180px]" style={{ color: c.text }} dir={isRTL ? "rtl" : "ltr"}>
            {activeConv?.title || t("chat_default_name")}
          </p>
          <div className="w-16" />
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 pb-36 no-scrollbar flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {localMessages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className={cn("flex", msg.role === "user" ? "justify-start" : "justify-end")}
              >
                <div
                  className="max-w-[82%] px-4 py-3 text-sm leading-relaxed"
                  dir={isRTL ? "rtl" : "ltr"}
                  style={msg.role === "user" ? {
                    background: c.isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.88)",
                    backdropFilter: "blur(12px)",
                    color: c.isDark ? "#f2f2f7" : "white",
                    borderRadius: "18px 18px 18px 4px",
                    border: "1px solid rgba(255,255,255,0.10)",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
                  } : {
                    background: c.card,
                    backdropFilter: "blur(16px)",
                    color: c.text,
                    borderRadius: "18px 18px 4px 18px",
                    border: `1px solid ${c.cardBorder}`,
                    boxShadow: c.cardShadow,
                  }}
                >
                  {msg.content}
                  {msg.role === "assistant" && isStreaming && localMessages[localMessages.length - 1]?.id === msg.id && (
                    <span className="inline-block w-1.5 h-3.5 ml-1 rounded-sm animate-pulse align-middle" style={{ background: c.textSub }} />
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div
          className="fixed bottom-0 left-0 right-0 flex justify-center z-50"
          style={{ background: "transparent" }}
        >
          <div
            className="w-full max-w-[430px] px-4 pb-6 pt-3"
            style={{
              background: c.header,
              backdropFilter: "blur(32px)",
              WebkitBackdropFilter: "blur(32px)",
              borderTop: `1px solid ${c.headerBorder}`,
            }}
          >
            {imagePreview && (
              <div className="mb-2 relative inline-block">
                <img src={imagePreview} alt="preview" className="h-16 w-16 object-cover rounded-xl" />
                <button
                  onClick={() => { setImagePreview(null); setImageBase64(null); }}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold"
                  style={{ background: "#ff3b30", color: "white" }}
                >✕</button>
              </div>
            )}
            <div className="flex gap-2 items-end">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageSelect}
              />
              <button
                onClick={() => imageInputRef.current?.click()}
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0"
                style={{ background: c.section, border: `1px solid ${c.sectionBorder}`, color: c.textSub }}
              >
                {t("chat_voice")}
              </button>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                placeholder={t("chat_placeholder")}
                rows={1}
                dir={isRTL ? "rtl" : "ltr"}
                className="flex-1 resize-none rounded-2xl px-4 py-2.5 text-sm outline-none no-scrollbar"
                style={{
                  background: c.inputBg,
                  border: `1px solid ${c.inputBorder}`,
                  color: c.text,
                  fontFamily: "inherit",
                  maxHeight: "100px",
                  lineHeight: 1.5,
                }}
              />
              <motion.button
                onClick={handleVoice}
                whileTap={{ scale: 0.88 }}
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0"
                style={{
                  background: voiceListening ? "#ff3b30" : c.section,
                  border: `1px solid ${voiceListening ? "#ff3b30" : c.sectionBorder}`,
                  color: voiceListening ? "white" : c.textSub,
                }}
              >
                {voiceListening ? t("chat_stop_voice") : t("chat_voice")}
              </motion.button>
              <motion.button
                onClick={handleSend}
                disabled={(!input.trim() && !imageBase64) || isStreaming}
                whileTap={{ scale: 0.88 }}
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0"
                style={{
                  background: (!input.trim() && !imageBase64) || isStreaming ? c.btnMuted : c.btn,
                  color: (!input.trim() && !imageBase64) || isStreaming ? c.textSub : c.btnText,
                }}
              >
                {t("chat_send")}
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
