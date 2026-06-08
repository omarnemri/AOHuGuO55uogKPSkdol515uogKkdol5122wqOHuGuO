import { useEffect, useState, useCallback, useRef } from "react";
import { useGetProgress } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { LevelOnboarding } from "@/components/level-onboarding";
import { motion } from "framer-motion";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";
import {
  BarChart, Bar, Cell, XAxis, YAxis, ResponsiveContainer, Tooltip,
} from "recharts";

interface ProductData {
  name: string; nameAr: string; symbol: string;
  price: number; change: number;
}

type QuestionData = {
  id: number; type: string; level: string; answered: boolean; isCorrect: boolean | null;
};

const DAILY_CONTENT = {
  tn: [
    { tip: "استخدم صور واضحة وجذابة لمنتجاتك. جودة الصورة هي أول عامل يحدد قرار الشراء.", market: "شركات التوصيل المحلية تعاني من تأخيرات في ذروة الموسم. اضبط مواعيد التسليم على 48-72 ساعة.", insight: "الملابس ذات الأحجام الكبيرة تحقق مبيعات قياسية هذا الأسبوع بسبب التغييرات الموسمية القادمة.", focusKey: "tip_focus_analysis" },
    { tip: "جاوب على رسائل العملاء خلال ساعة واحدة. سرعة الرد تزيد نسبة الإغلاق بـ 60%.", market: "ارتفعت تكاليف الشحن من المخازن بنسبة 15%. حان الوقت لإعادة التفاوض مع مورديك.", insight: "التجار الذين يعملون على Instagram Reels يحققون وصولاً عضوياً أعلى بثلاثة أضعاف.", focusKey: "tip_focus_trade" },
    { tip: "سجّل كل طلب بعناية: اسم العميل، المنتج، العنوان، وطريقة الدفع. التنظيم = أقل أخطاء.", market: "طلب متزايد على الملابس الموسمية. راجع مخزونك وأضف الألوان الجديدة.", insight: "العروض المحدودة الوقت (48 ساعة) تزيد معدل التحويل بنسبة تصل لـ 40%.", focusKey: "tip_focus_psychology" },
    { tip: "نسبة 20% من عملائك يجلبون 80% من أرباحك. ركّز على بناء علاقة دائمة معهم.", market: "تحسّنت سرعة توصيل شركات D17 وEXPRESS في صفاقس وسوسة. وقت مناسب لاستهداف الجنوب.", insight: "عملاء ما بعد البيع: العميل الراضي يوصي بمعدل 3 أشخاص جدد.", focusKey: "tip_focus_learning" },
    { tip: "لا تبيع منتجاً ما عندكش كافي مخزون. أفضل تخسر بيعة من ما توفيش وعدك.", market: "منصة Flouci أعلنت عن خفض رسوم المعاملات بـ 30%. وقت مناسب لتفعيلها.", insight: "المتاجر التي تقدم خدمة الاستبدال المجاني تحقق ولاء عملاء أعلى بـ 2x.", focusKey: "tip_focus_risk" },
    { tip: "استخدم متابعيك على Instagram لاختبار المنتجات الجديدة قبل الاستثمار في المخزون.", market: "تراجع الطلب على المنتجات الإلكترونية المستعملة. ركّز على الملابس والإكسسوارات.", insight: "وقت ذروة الطلبات في تونس: الجمعة مساء والسبت صباحاً. لا تفوّت هذه الفرصة.", focusKey: "tip_focus_timing" },
    { tip: "أنشئ قصة حول منتجاتك: من أين جاءت؟ ليش مختلفة؟ الناس يشتروا القصة.", market: "السوق هادي — التحليل يشير لنشاط عالي على Reels الليلة. وقت مناسب لإطلاق الحملات.", insight: "الحملات الإعلانية المرفقة بفيديوهات Reel تحقق تكلفة اكتساب عميل أقل بـ 45%.", focusKey: "tip_focus_analysis" },
  ],
  en: [
    { tip: "Use clear, high-quality product photos. Image quality is the #1 factor that drives purchase decisions.", market: "Local delivery companies reporting peak season delays. Adjust delivery timeframes to 48h-72h.", insight: "Niche clothing items are scaling fast this week due to upcoming seasonal changes.", focusKey: "tip_focus_analysis" },
    { tip: "Reply to customer messages within one hour. Fast response rates increase closing rates by 60%.", market: "Warehouse shipping costs up 15%. Time to renegotiate with your suppliers.", insight: "Sellers using Instagram Reels achieve 3x higher organic reach than static posts.", focusKey: "tip_focus_trade" },
    { tip: "Record every order carefully: name, product, address, payment method. Organisation = fewer mistakes.", market: "Growing demand for seasonal clothing. Review your stock and add new colors.", insight: "Limited-time offers (48h) increase conversion rates by up to 40%.", focusKey: "tip_focus_psychology" },
    { tip: "20% of your customers generate 80% of your revenue. Focus on building lasting relationships with them.", market: "D17 and EXPRESS delivery speeds improved in Sfax and Sousse. Good time to target the south.", insight: "After-sales service: a satisfied customer recommends an average of 3 new people.", focusKey: "tip_focus_learning" },
    { tip: "Never sell a product if you don't have enough stock. Better to lose a sale than break a promise.", market: "Flouci announced a 30% fee reduction on transactions. A good time to activate it.", insight: "Stores that offer free exchanges achieve 2x higher customer loyalty.", focusKey: "tip_focus_risk" },
    { tip: "Use your Instagram followers to test new products before investing in inventory.", market: "Demand for used electronics dropping. Focus on clothing and accessories instead.", insight: "Peak order times in Tunisia: Friday evenings and Saturday mornings. Don't miss this window.", focusKey: "tip_focus_timing" },
    { tip: "Build a story around your products: where they come from, what makes them different. People buy the story.", market: "Market calm — analysis shows high engagement on reels tonight. Good time to launch ad campaigns.", insight: "Ad campaigns paired with Reel videos achieve 45% lower customer acquisition costs.", focusKey: "tip_focus_analysis" },
  ],
};

const LEVEL_LABELS: Record<string, Record<string, string>> = {
  tn: { beginner: "مبتدئ", intermediate: "متوسط", advanced: "متقدم" },
  en: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
};

const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.055, delayChildren: 0.08 },
  },
};
const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 14, scale: 0.982 },
  show: {
    opacity: 1, y: 0, scale: 1,
    transition: {
      type: "spring" as const, stiffness: 400, damping: 34, mass: 0.85,
      opacity: { duration: 0.28, ease: [0.25, 0.46, 0.45, 0.94] as any },
    },
  },
};

export default function Home() {
  const { user } = useAuth();
  const { t, isRTL, lang } = useLanguage();
  const c = useColors();
  const { data: progress } = useGetProgress();
  const [questions, setQuestions] = useState<QuestionData[]>([]);
  const [products, setProducts] = useState<ProductData[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [userLevel, setUserLevel] = useState<string | null>(null);
  const prevPricesRef = useRef<Record<string, number>>({});
  const [flashMap, setFlashMap] = useState<Record<string, "up" | "down" | null>>({});

  const dayIndex = new Date().getDay();
  const content = (lang === "tn" ? DAILY_CONTENT.tn : DAILY_CONTENT.en)[dayIndex % 7]!;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t("greeting_morning") : hour < 17 ? t("greeting_afternoon") : t("greeting_evening");

  const TRENDING_PRODUCTS: ProductData[] = [
    { name: "T-shirt", nameAr: "تيشيرت", symbol: "TSHIRT", price: 80.00, change: 0.00 },
    { name: "Air Force", nameAr: "اير فورس", symbol: "AIRFORCE", price: 80.00, change: 0.00 },
  ];

  const fetchProducts = useCallback(() => {
    setProductsLoading(true);
    const data = TRENDING_PRODUCTS;
    const newFlash: Record<string, "up" | "down" | null> = {};
    for (const p of data) {
      const prev = prevPricesRef.current[p.symbol];
      if (prev !== undefined && prev !== p.price) {
        newFlash[p.symbol] = p.change >= 0 ? "up" : "down";
      }
      prevPricesRef.current[p.symbol] = p.price;
    }
    setProducts(data);
    setProductsLoading(false);
    if (Object.keys(newFlash).length > 0) {
      setFlashMap(newFlash);
      setTimeout(() => setFlashMap({}), 950);
    }
  }, []);

  useEffect(() => {
    const storedLevel = localStorage.getItem("velora_level");
    if (storedLevel) setUserLevel(storedLevel);
    fetch("/api/questions", { credentials: "include" })
      .then((r) => r.json())
      .then((data: unknown) => {
        if (!Array.isArray(data)) return;
        setQuestions(data as QuestionData[]);
        if ((data as QuestionData[]).length < 50) {
          fetch("/api/questions/init-batch", { method: "POST", credentials: "include" }).catch(() => {});
        }
      })
      .catch(() => {});
    fetch("/api/lessons/init-curriculum", { method: "POST", credentials: "include" }).catch(() => {});
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    if (progress) {
      const serverLevel = (progress as any).level;
      if (serverLevel) {
        localStorage.setItem("velora_level", serverLevel);
        setUserLevel(serverLevel);
      }
      const onboardingDone = (progress as any).onboardingCompleted;
      if (onboardingDone) {
        localStorage.setItem("velora_level", serverLevel ?? "beginner");
      } else {
        const stored = localStorage.getItem("velora_level");
        if (!stored) setTimeout(() => setShowOnboarding(true), 700);
      }
    }
  }, [progress]);

  const handleLevelSelect = (level: string) => {
    localStorage.setItem("velora_level", level);
    setUserLevel(level);
    setShowOnboarding(false);
  };

  const [ordersStats, setOrdersStats] = useState({ total: 0, delivered: 0, pending: 0, processing: 0 });

  useEffect(() => {
    fetch("/api/orders/stats", { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d) setOrdersStats(d); })
      .catch(() => {});
  }, []);

  const answered = questions.filter((q) => q.answered);
  const correct = answered.filter((q) => q.isCorrect).length;
  const score = answered.length > 0 ? Math.round((correct / answered.length) * 100) : 0;
  const completedLessons = progress?.totalLessonsCompleted ?? 0;
  const streak = progress?.currentStreak ?? 0;

  const TYPE_KEYS: Record<string, string> = {
    scenario: t("topic_scenario"), market_decision: t("topic_market_decision"),
    risk: t("topic_risk"), chart: t("topic_chart"), profit_loss: t("topic_profit_loss"),
  };

  const topicStats: Record<string, { correct: number; total: number }> = {};
  for (const q of answered) {
    if (!topicStats[q.type]) topicStats[q.type] = { correct: 0, total: 0 };
    topicStats[q.type]!.total++;
    if (q.isCorrect) topicStats[q.type]!.correct++;
  }
  const chartData = Object.entries(topicStats).map(([type, s]) => ({
    name: TYPE_KEYS[type] ?? type,
    score: Math.round((s.correct / s.total) * 100),
    good: s.correct / s.total >= 0.6,
  }));

  const anyWeak = chartData.some((d) => !d.good);
  const levelLabels = LEVEL_LABELS[lang] ?? LEVEL_LABELS.tn;

  return (
    <Layout>
      {showOnboarding && <LevelOnboarding onSelect={handleLevelSelect} />}

      <div className="px-5 pt-14 pb-6 flex flex-col gap-4" dir={isRTL ? "rtl" : "ltr"}>

        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="flex items-start justify-between mb-1"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>{greeting}</p>
            <h1 className="text-[26px] font-bold" style={{ color: c.text, letterSpacing: "-0.025em", lineHeight: 1.1 }}>
              {user?.username ?? "Velora"}
            </h1>
            {userLevel && (
              <motion.span
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.28, type: "spring", stiffness: 400, damping: 28 }}
                className="text-[10px] font-bold px-2.5 py-0.5 rounded-full inline-block mt-1.5"
                style={{ background: c.tag, color: c.textSub }}
              >
                {t("level_label")}: {levelLabels[userLevel] ?? userLevel}
              </motion.span>
            )}
          </div>
          <motion.div
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.18, type: "spring", stiffness: 420, damping: 30 }}
            className="px-3.5 py-1.5 rounded-2xl text-xs font-bold"
            style={{ background: c.tag, color: c.textSub }}
          >
            Velora
          </motion.div>
        </motion.div>

        {/* ── Stats row ── */}
        <motion.div
          className="grid grid-cols-3 gap-2.5"
          variants={STAGGER_CONTAINER}
          initial="hidden"
          animate="show"
        >
          {[
            { label: t("stat_streak"), value: String(streak), sub: t("stat_consecutive") },
            { label: t("stat_lessons"), value: ordersStats.total > 0 ? `${ordersStats.delivered}/${ordersStats.total}` : `${completedLessons}`, sub: t("stat_completed") },
            { label: t("stat_score"), value: `${score}%`, sub: t("stat_correct") },
          ].map((s) => (
            <motion.div key={s.label} variants={STAGGER_ITEM} className="stat-card p-4">
              <p className="text-[9px] font-bold uppercase tracking-widest mb-1.5" style={{ color: c.textSub }}>{s.label}</p>
              <p className="text-[26px] font-bold tabular-nums" style={{ color: c.text, letterSpacing: "-0.03em", lineHeight: 1 }}>{s.value}</p>
              <p className="text-[10px] mt-1" style={{ color: c.textSub }}>{s.sub}</p>
            </motion.div>
          ))}
        </motion.div>

        {/* ── Trending Products ── */}
        <motion.div
          className="glass-card overflow-hidden"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16, type: "spring", stiffness: 380, damping: 34 }}
        >
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("market_title")}</p>
            <motion.span
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ repeat: Infinity, duration: 2.4, ease: "easeInOut" }}
              className="text-[9px] font-bold px-2 py-0.5 rounded-full"
              style={{ background: c.tag, color: c.textSub }}
            >
              {t("market_live")}
            </motion.span>
          </div>
          {productsLoading ? (
            <div className="px-5 pb-4 flex gap-2.5">
              {[0, 1].map((i) => (
                <div key={i} className="flex-1 h-16 rounded-2xl skeleton-shine" />
              ))}
            </div>
          ) : (
            <div className="px-5 pb-4 flex gap-2.5">
              {products.map((p) => (
                <motion.div
                  key={p.symbol}
                  className={`flex-1 market-chip p-3 ${flashMap[p.symbol] === "up" ? "price-flash-up" : flashMap[p.symbol] === "down" ? "price-flash-down" : ""}`}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 500, damping: 28 }}
                >
                  <p className="text-[9px] font-bold uppercase tracking-widest mb-1 leading-none" style={{ color: c.textSub }}>
                    {lang === "tn" ? p.nameAr : p.name}
                  </p>
                  <p className="text-xs font-bold leading-none mb-1 tabular-nums" style={{ color: c.text }}>
                    {p.price.toFixed(2)} DT
                  </p>
                  <p
                    className="text-[10px] font-bold tabular-nums"
                    style={{ color: p.change >= 0 ? c.positive : c.negative }}
                  >
                    {p.change >= 0 ? "+" : ""}{p.change.toFixed(2)}%
                  </p>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>

        {/* ── Staggered content cards ── */}
        <motion.div
          className="flex flex-col gap-4"
          variants={STAGGER_CONTAINER}
          initial="hidden"
          animate="show"
        >
          {/* Daily Opportunity */}
          <motion.div variants={STAGGER_ITEM} className="glass-card p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>{t("market_alert")}</p>
            <p className="text-sm font-semibold leading-relaxed" style={{ color: c.text }}>
              {t("market_neutral")}
            </p>
          </motion.div>

          {/* Performance Analytics */}
          {chartData.length > 0 && (
            <motion.div variants={STAGGER_ITEM} className="glass-card p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("analytics_title")}</p>
                <p className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{
                  background: anyWeak ? c.negativeBg : c.positiveBg,
                  color: anyWeak ? c.negative : c.positive,
                }}>
                  {anyWeak ? t("analytics_weak") : t("analytics_good")}
                </p>
              </div>
              <div style={{ height: 100 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barCategoryGap="25%">
                    <XAxis dataKey="name" tick={{ fontSize: 9, fill: c.textSub, fontFamily: "inherit" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} hide />
                    <Tooltip
                      cursor={false}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0]!.payload;
                        return (
                          <div className="rounded-xl px-2.5 py-1.5" style={{
                            background: c.isDark ? "rgba(44,44,46,0.97)" : "rgba(28,28,30,0.92)",
                            color: "white",
                            backdropFilter: "blur(12px)",
                            border: "1px solid rgba(255,255,255,0.10)",
                          }}>
                            <p className="text-[10px] font-bold">{d.name}: {d.score}{t("analytics_correct")}</p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry, i) => (
                        <Cell key={i} fill={entry.good ? (c.isDark ? "rgba(48,209,88,0.72)" : "rgba(28,124,53,0.72)") : (c.isDark ? "rgba(255,69,58,0.70)" : "rgba(192,57,43,0.70)")} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          )}

          {/* Daily Tip */}
          <motion.div variants={STAGGER_ITEM} className="glass-card p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: c.textSub }}>
              {t("daily_tip")} — {t(content.focusKey as any)}
            </p>
            <p className="text-sm font-semibold leading-relaxed" style={{ color: c.text, lineHeight: 1.65 }}>{content.tip}</p>
          </motion.div>

          {/* Supply Chain Watch */}
          <motion.div variants={STAGGER_ITEM} className="glass-card p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: c.textSub }}>{t("market_obs")}</p>
            <p className="text-sm leading-relaxed mb-3" style={{ color: c.textMuted, lineHeight: 1.65 }}>{content.market}</p>
            <div className="rounded-2xl px-4 py-3" style={{
              background: c.isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.025)",
              border: `1px solid ${c.sectionBorder}`,
            }}>
              <p className="text-[9px] font-bold uppercase tracking-widest mb-1.5" style={{ color: c.textSub }}>{t("opportunities")}</p>
              <p className="text-xs leading-relaxed" style={{ color: c.textMuted, lineHeight: 1.6 }}>{content.insight}</p>
            </div>
          </motion.div>

          {/* Progress bar */}
          <motion.div variants={STAGGER_ITEM} className="glass-card p-5">
            <div className="flex justify-between mb-3">
              <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("progress")}</p>
              <p className="text-[10px] font-bold tabular-nums" style={{ color: c.text }}>{completedLessons} / 50</p>
            </div>
            <div className="progress-track h-2.5">
              <motion.div
                className="progress-fill"
                initial={{ width: 0 }}
                animate={{ width: `${Math.min((completedLessons / 50) * 100, 100)}%` }}
                transition={{ duration: 1.0, ease: [0.25, 0.46, 0.45, 0.94], delay: 0.5 }}
              />
            </div>
            {userLevel && (
              <p className="text-[10px] mt-2.5" style={{ color: c.textSub }}>
                {t(`level_next_${userLevel}` as any)}
              </p>
            )}
          </motion.div>

          {/* Continue Learning / Start Now banner */}
          {completedLessons > 0 && completedLessons < 50 ? (
            <motion.div variants={STAGGER_ITEM}>
              <Link href="/questions">
                <motion.div
                  whileTap={{ scale: 0.972 }}
                  transition={{ type: "spring", stiffness: 500, damping: 28 }}
                  className="banner-card px-5 py-4 flex items-center justify-between gap-4"
                >
                  <div dir={isRTL ? "rtl" : "ltr"} className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>
                      {isRTL ? "كمّل التعلم" : "Continue Learning"}
                    </p>
                    <p className="text-sm font-bold leading-snug" style={{ color: c.text }}>
                      {isRTL
                        ? `أكملت ${completedLessons} من 50 درس — واصل لتكمل المنهج`
                        : `${completedLessons} of 50 lessons done — keep going`}
                    </p>
                    <div className="progress-track h-1.5 mt-2.5">
                      <motion.div
                        className="progress-fill"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.round((completedLessons / 50) * 100)}%` }}
                        transition={{ duration: 0.9, ease: [0.25, 0.46, 0.45, 0.94], delay: 0.6 }}
                      />
                    </div>
                  </div>
                  <span className="text-lg shrink-0" style={{ color: c.textSub }}>›</span>
                </motion.div>
              </Link>
            </motion.div>
          ) : completedLessons === 0 ? (
            <motion.div variants={STAGGER_ITEM}>
              <Link href="/questions">
                <motion.div
                  whileTap={{ scale: 0.972 }}
                  transition={{ type: "spring", stiffness: 500, damping: 28 }}
                  className="banner-card px-5 py-4 flex items-center justify-between gap-4"
                >
                  <div dir={isRTL ? "rtl" : "ltr"}>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>
                      {isRTL ? "ابدأ الآن" : "Start Now"}
                    </p>
                    <p className="text-sm font-bold" style={{ color: c.text }}>
                      {isRTL ? "اكتشف أول درس في منهج التجارة الإلكترونية" : "Discover your first e-commerce lesson"}
                    </p>
                  </div>
                  <motion.span
                    className="text-xl shrink-0 font-light"
                    style={{ color: c.textSub }}
                    animate={{ x: [0, 3, 0] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  >›</motion.span>
                </motion.div>
              </Link>
            </motion.div>
          ) : null}

          {/* Quick access grid */}
          <motion.div variants={STAGGER_ITEM}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>{t("quick_access")}</p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { href: "/questions", label: t("sim_lessons"), sub: t("sim_sub") },
                { href: "/simulator", label: t("sim_sim"), sub: t("sim_sim_sub") },
                { href: "/chat", label: t("sim_guide"), sub: t("sim_guide_sub") },
                { href: "/settings", label: t("sim_settings"), sub: userLevel ? `${t("level_label")}: ${levelLabels[userLevel] ?? userLevel}` : t("sim_settings_sub_default") },
              ].map((item, i) => (
                <Link key={item.href} href={item.href} onClick={() => sounds.nav()}>
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.978 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.44 + i * 0.06, type: "spring", stiffness: 400, damping: 34 }}
                    whileTap={{ scale: 0.956 }}
                    className="glass-card glass-card-interactive p-5 cursor-pointer"
                  >
                    <p className="text-sm font-bold" style={{ color: c.text }}>{item.label}</p>
                    <p className="text-xs mt-1.5 leading-relaxed" style={{ color: c.textSub }}>{item.sub}</p>
                  </motion.div>
                </Link>
              ))}
            </div>
          </motion.div>

        </motion.div>
      </div>
    </Layout>
  );
}
