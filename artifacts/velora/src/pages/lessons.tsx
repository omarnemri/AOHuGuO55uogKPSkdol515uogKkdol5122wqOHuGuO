import { useState, useEffect } from "react";
import { useGetLessons, useGetProgress } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/page-transition";
import { Link } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/contexts/language-context";
import { sounds } from "@/lib/sounds";
import { AITeacher } from "@/components/ai-teacher";

/* ── Duration estimates by topic keyword ─────────────────── */
const DURATION_MAP: { keywords: string[]; min: number }[] = [
  { keywords: ["مقدمة", "أساسيات", "intro", "basic", "foundation", "ecommerce"], min: 5 },
  { keywords: ["تسويق", "marketing", "meta", "ads", "إعلان"], min: 10 },
  { keywords: ["منتج", "product", "sourcing", "supplier", "مورد"], min: 12 },
  { keywords: ["روي", "roi", "ربح", "p&l", "profit", "loss"], min: 15 },
  { keywords: ["استراتيجية", "strategy", "funnel", "conversion", "متجر"], min: 12 },
  { keywords: ["مخاطر", "risk", "management", "إدارة", "returns"], min: 10 },
  { keywords: ["متقدم", "advanced", "automation", "scale"], min: 18 },
];

function estimateDuration(title: string, topic: string): number {
  const text = (title + " " + topic).toLowerCase();
  for (const { keywords, min } of DURATION_MAP) {
    if (keywords.some(k => text.includes(k.toLowerCase()))) return min;
  }
  return 8;
}

/* ── Animated Candlestick Chart ─────────────────────────── */
function TradingVisual({ c }: { c: ReturnType<typeof useColors> }) {
  const bars = [
    { open: 48, close: 66, high: 70, low: 42, bull: true },
    { open: 66, close: 55, high: 72, low: 50, bull: false },
    { open: 55, close: 76, high: 80, low: 51, bull: true },
    { open: 76, close: 68, high: 82, low: 62, bull: false },
    { open: 68, close: 86, high: 90, low: 64, bull: true },
    { open: 86, close: 78, high: 92, low: 74, bull: false },
    { open: 78, close: 96, high: 100, low: 74, bull: true },
  ];
  const W = 220; const H = 82;
  const scale = (v: number) => H - (v / 108) * H;
  const barW = 14;
  const gap = (W - bars.length * barW) / (bars.length + 1);
  const bullColor = c.isDark ? "rgba(100,212,132,0.82)" : "rgba(28,124,53,0.78)";
  const bearColor = c.isDark ? "rgba(220,90,80,0.78)" : "rgba(192,57,43,0.72)";

  const trendPoints = bars.map((b, i) => {
    const x = gap + i * (barW + gap) + barW / 2;
    const y = scale((b.open + b.close) / 2);
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="relative w-full overflow-hidden rounded-2xl" style={{ height: "94px" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="bullGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={bullColor} stopOpacity="1" />
            <stop offset="100%" stopColor={bullColor} stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="bearGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={bearColor} stopOpacity="0.6" />
            <stop offset="100%" stopColor={bearColor} stopOpacity="1" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map(y => (
          <line key={y} x1={0} y1={scale(y)} x2={W} y2={scale(y)}
            stroke={c.isDark ? "rgba(255,255,255,0.04)" : "rgba(28,28,30,0.035)"}
            strokeWidth={0.8} />
        ))}
        <polyline
          className="chart-line"
          points={trendPoints}
          fill="none"
          stroke={c.isDark ? "rgba(255,255,255,0.22)" : "rgba(28,28,30,0.16)"}
          strokeWidth={1.4}
          strokeDasharray="3 2"
        />
        {bars.map((b, i) => {
          const x = gap + i * (barW + gap);
          const cx = x + barW / 2;
          const top = scale(Math.max(b.open, b.close));
          const bot = scale(Math.min(b.open, b.close));
          const h = Math.max(bot - top, 2);
          return (
            <g key={i}>
              <line x1={cx} y1={scale(b.high)} x2={cx} y2={scale(b.low)}
                stroke={b.bull ? bullColor : bearColor} strokeWidth={1.3} />
              <motion.rect
                x={x} y={top} width={barW} height={h} rx={2.5}
                fill={b.bull ? "url(#bullGrad)" : "url(#bearGrad)"}
                initial={{ scaleY: 0, originY: 1 }}
                animate={{ scaleY: 1 }}
                style={{ transformOrigin: `${x + barW / 2}px ${bot}px` }}
                transition={{ duration: 0.48, delay: i * 0.075, ease: [0.34, 1.56, 0.64, 1] }}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ── RSI Visual ─────────────────────────────────────────── */
function RSIVisual({ c }: { c: ReturnType<typeof useColors> }) {
  const values = [42, 55, 72, 68, 80, 74, 58, 45, 38, 50, 62, 70];
  const W = 200; const H = 60;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${H - (v / 100) * H}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 60 }}>
      <defs>
        <linearGradient id="rsiGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c.isDark ? "rgba(100,212,132,0.35)" : "rgba(28,124,53,0.25)"} />
          <stop offset="100%" stopColor="transparent" />
        </linearGradient>
      </defs>
      <line x1={0} y1={H - (70 / 100) * H} x2={W} y2={H - (70 / 100) * H}
        stroke={c.isDark ? "rgba(220,90,80,0.40)" : "rgba(192,57,43,0.35)"} strokeWidth={0.8} strokeDasharray="3 2" />
      <line x1={0} y1={H - (30 / 100) * H} x2={W} y2={H - (30 / 100) * H}
        stroke={c.isDark ? "rgba(100,212,132,0.40)" : "rgba(28,124,53,0.35)"} strokeWidth={0.8} strokeDasharray="3 2" />
      <motion.polyline
        points={`0,${H} ${pts} ${W},${H}`}
        fill="url(#rsiGrad)"
        stroke="none"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}
      />
      <motion.polyline
        points={pts}
        fill="none"
        stroke={c.isDark ? "rgba(100,212,132,0.85)" : "rgba(28,124,53,0.75)"}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 1.0, ease: "easeOut" }}
      />
    </svg>
  );
}

/* ── Support/Resistance Visual ──────────────────────────── */
function SupportResistanceVisual({ c }: { c: ReturnType<typeof useColors> }) {
  const W = 200; const H = 70;
  const bullColor = c.isDark ? "rgba(100,212,132,0.82)" : "rgba(28,124,53,0.78)";
  const bearColor = c.isDark ? "rgba(220,90,80,0.78)" : "rgba(192,57,43,0.72)";
  const bars = [
    { x: 10, open: 38, close: 52, high: 56, low: 34, bull: true },
    { x: 34, open: 52, close: 46, high: 55, low: 42, bull: false },
    { x: 58, open: 46, close: 62, high: 65, low: 43, bull: true },
    { x: 82, open: 62, close: 55, high: 66, low: 52, bull: false },
    { x: 106, open: 55, close: 72, high: 75, low: 52, bull: true },
    { x: 130, open: 72, close: 64, high: 74, low: 60, bull: false },
    { x: 154, open: 64, close: 78, high: 80, low: 60, bull: true },
    { x: 178, open: 78, close: 70, high: 82, low: 66, bull: false },
  ];
  const scale = (v: number) => H - (v / 90) * H;
  const barW = 16;
  const resistance = scale(76);
  const support = scale(36);
  return (
    <svg viewBox={`0 0 ${W + 10} ${H}`} className="w-full" style={{ height: 70 }}>
      <line x1={0} y1={resistance} x2={W + 10} y2={resistance}
        stroke={c.isDark ? "rgba(220,90,80,0.60)" : "rgba(192,57,43,0.50)"} strokeWidth={1.2} strokeDasharray="4 3" />
      <line x1={0} y1={support} x2={W + 10} y2={support}
        stroke={c.isDark ? "rgba(100,212,132,0.60)" : "rgba(28,124,53,0.50)"} strokeWidth={1.2} strokeDasharray="4 3" />
      {bars.map((b, i) => {
        const top = scale(Math.max(b.open, b.close));
        const bot = scale(Math.min(b.open, b.close));
        const h = Math.max(bot - top, 2);
        const cx = b.x + barW / 2;
        return (
          <g key={i}>
            <line x1={cx} y1={scale(b.high)} x2={cx} y2={scale(b.low)}
              stroke={b.bull ? bullColor : bearColor} strokeWidth={1.2} />
            <motion.rect x={b.x} y={top} width={barW} height={h} rx={2}
              fill={b.bull ? bullColor : bearColor}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              style={{ transformOrigin: `${cx}px ${bot}px` }}
              transition={{ duration: 0.4, delay: i * 0.055, ease: [0.34, 1.56, 0.64, 1] }}
            />
          </g>
        );
      })}
    </svg>
  );
}

/* ── Daily Tips ─────────────────────────────────────────── */
const DAILY_TIPS_TN = [
  "الصورة الواضحة = بيعة مضمونة. الزبون يشتري بعينه قبل كل شيء.",
  "جاوب على رسائل العملاء في ساعة واحدة — سرعة الرد تزيد الإغلاق بـ 60%.",
  "نظّم طلباتك كل يوم. التجار المنظمين يخسرون أقل ويربحون أكثر.",
  "20% من عملائك يجلبون 80% من أرباحك — ركّز عليهم.",
  "اختبر إعلاناتك بميزانية صغيرة أول ما تبدأ، ثم ضاعف الرابح.",
  "خدمة ما بعد البيع هي سلاحك السري — العميل الراضي يجيب غيره.",
  "لا تبيع شيء ما عندكش في المخزون — التنظيم = ثقة العميل.",
];
const DAILY_TIPS_EN = [
  "A clear product photo = a guaranteed sale. Customers buy with their eyes first.",
  "Reply to customer messages within one hour — fast response increases close rates by 60%.",
  "Organize your orders daily. Organized sellers lose less and earn more.",
  "20% of your customers bring 80% of your revenue — focus on them.",
  "Test your ads with a small budget first, then scale the winning ones.",
  "After-sales service is your secret weapon — a satisfied customer brings others.",
  "Never sell what you don't have in stock — organization equals customer trust.",
];

/* ── Success Stories ─────────────────────────────────────── */
const STORIES_TN = [
  {
    title: "قصة: من 500 DT لـ 50,000 DT في 8 أشهر",
    body: "تاجر من تونس بدأ ببيع الملابس من البيت بـ 500 دينار. ركّز على Reels وصور واضحة وخدمة ما بعد البيع. في 8 أشهر وصل لـ 50 ألف مبيعات شهرية. الدرس: الانضباط في تنفيذ الأساسيات يتفوق على كل الاستراتيجيات المعقدة.",
    tag: "قصة نجاح",
    tagColor: "rgba(28,124,53,0.08)",
    tagTextColor: "#1c7c35",
  },
  {
    title: "درس في إدارة المرتجعات",
    body: "تاجر كان يرفض المرتجعات ويخسر عملاء دائمين. بعد ما غيّر سياسته لـ 'استبدال مجاني خلال 7 أيام'، ارتفعت مبيعاته 40% في شهرين. العميل الذي يثق في السياسة متاعك يشتري بدون تردد.",
    tag: "درس عملي",
    tagColor: "rgba(176,96,0,0.08)",
    tagTextColor: "#b06000",
  },
];
const STORIES_EN = [
  {
    title: "Story: 500 DT to 50,000 DT in 8 Months",
    body: "A Tunisian seller started selling clothes from home with 500 dinars. He focused on Reels, clear photos, and after-sales service. In 8 months he reached 50K in monthly sales. The lesson: disciplined execution of basics beats any complex strategy.",
    tag: "Success Story",
    tagColor: "rgba(28,124,53,0.08)",
    tagTextColor: "#1c7c35",
  },
  {
    title: "A Lesson in Returns Management",
    body: "A seller who refused returns kept losing loyal customers. After switching to a '7-day free exchange' policy, his sales jumped 40% in two months. A customer who trusts your policy buys without hesitation.",
    tag: "Practical Lesson",
    tagColor: "rgba(176,96,0,0.08)",
    tagTextColor: "#b06000",
  },
];

/* ── Common Mistakes ─────────────────────────────────────── */
const MISTAKES_TN = [
  { m: "نشر صور منتج غير واضحة", fix: "استخدم ضوء طبيعي وخلفية بيضاء — الصورة هي المتجر" },
  { m: "الرد على العملاء بعد 24 ساعة", fix: "اضبط تنبيهات الرسائل وجاوب في ساعة أو أقل" },
  { m: "البيع بدون تتبع التكاليف", fix: "احسب الشراء + التوصيل + العبوة قبل ما تحدد السعر" },
  { m: "عدم تنويع المنتجات", fix: "دائماً عندك 3-5 منتجات مختلفة لتفادي الاعتماد على منتج واحد" },
];
const MISTAKES_EN = [
  { m: "Posting blurry product photos", fix: "Use natural light and white background — the photo IS the store" },
  { m: "Replying to customers after 24 hours", fix: "Set message alerts and reply within one hour or less" },
  { m: "Selling without tracking costs", fix: "Calculate purchase + shipping + packaging before setting the price" },
  { m: "Not diversifying products", fix: "Always have 3-5 different products to avoid relying on just one" },
];

/* ── Business Tips ───────────────────────────────────────── */
const RISK_TIPS_TN = [
  { label: "هامش الربح المثالي", value: "30-50% من سعر البيع" },
  { label: "ميزانية الإعلان", value: "10-20% من المبيعات الشهرية" },
  { label: "مخزون آمن", value: "مخزون لـ 2 أسابيع على الأقل" },
  { label: "معدل الاسترجاع", value: "أقل من 5% هو الهدف" },
];
const RISK_TIPS_EN = [
  { label: "Ideal profit margin", value: "30-50% of selling price" },
  { label: "Ad budget", value: "10-20% of monthly sales" },
  { label: "Safe stock level", value: "At least 2 weeks of inventory" },
  { label: "Return rate target", value: "Under 5% is the goal" },
];

const LEVEL_LABELS: Record<string, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const LEVEL_LABELS_AR: Record<string, string> = { beginner: "مبتدئ", intermediate: "متوسط", advanced: "متقدم" };

/* ── E-commerce Vocabulary ───────────────────────────────── */
const VOCAB_TN = [
  { term: "ROAS", def: "إجمالي المبيعات مقسوم على تكلفة الإعلان — هدفك 3x على الأقل دائماً", tag: "إعلان" },
  { term: "Pixel Tracking", def: "كود تتبع يراقب سلوك العميل على صفحتك ويحسّن الإعلانات تلقائياً", tag: "تسويق" },
  { term: "Sourcing Rate", def: "تكلفة شراء المنتج من المورد — الأساس اللي تبني عليه سعر البيع", tag: "أساسي" },
  { term: "Fulfillment", def: "دورة التحقق من الطلب، التغليف، والتسليم للمورد أو الشحن", tag: "لوجستيك" },
  { term: "CPP", def: "تكلفة الميزانية الإعلانية لإغلاق صفقة واحدة — كلما قل كان أفضل", tag: "أداء" },
];
const VOCAB_EN = [
  { term: "ROAS", def: "Total revenue divided by ad spend — target at least 3x return on every campaign", tag: "Advertising" },
  { term: "Pixel Tracking", def: "Code snippet that tracks customer behavior on your landing page to optimize ads", tag: "Marketing" },
  { term: "Sourcing Rate", def: "Baseline product cost from wholesale suppliers — the foundation of your pricing", tag: "Basic" },
  { term: "Fulfillment", def: "The operation cycle of verifying, packaging, and dispatching items to couriers", tag: "Logistics" },
  { term: "CPP", def: "Cost Per Purchase — exact marketing budget spent to close one unique client deal", tag: "Performance" },
];

/* ── Strategy Spotlight ─────────────────────────────────── */
const STRATEGY_TN = [
  { name: "المنتج الرائج", tf: "Instagram / TikTok", rr: "ROAS 3x+", accent: "#1c7c35", accentBg: "rgba(28,124,53,0.06)", desc: "اعمل بحث على Reels الرائجة وحدد المنتجات اللي تحصل على تفاعل عالي. جرّب قبل ما تشتري مخزون كبير." },
  { name: "إعلان + Retargeting", tf: "Meta Ads", rr: "ROAS 2.5x", accent: "#b06000", accentBg: "rgba(176,96,0,0.055)", desc: "اطلق إعلان عريض، ثم ارجع تستهدف من زار صفحتك أو أضاف للسلة. الـ Retargeting يحول التردد لشراء." },
  { name: "Bundle Offers", tf: "منتجات مجمّعة", rr: "هامش 40%+", accent: "#c0392b", accentBg: "rgba(192,57,43,0.055)", desc: "اجمع منتجات متكاملة في عرض واحد بسعر أعلى من المفرق. يزيد قيمة الطلب ويقلل تكلفة التوصيل نسبياً." },
];
const STRATEGY_EN = [
  { name: "Trending Product", tf: "Instagram / TikTok", rr: "ROAS 3x+", accent: "#1c7c35", accentBg: "rgba(28,124,53,0.06)", desc: "Research trending Reels and identify products with high engagement. Test before buying large inventory." },
  { name: "Ad + Retargeting", tf: "Meta Ads", rr: "ROAS 2.5x", accent: "#b06000", accentBg: "rgba(176,96,0,0.055)", desc: "Run a broad ad first, then retarget people who visited your page or added to cart. Retargeting converts hesitation into purchase." },
  { name: "Bundle Offers", tf: "Bundled Products", rr: "40%+ margin", accent: "#c0392b", accentBg: "rgba(192,57,43,0.055)", desc: "Combine complementary products into a single offer at a higher price than separately. Increases order value and reduces relative shipping cost." },
];

/* ── Skill Test ─────────────────────────────────────────── */
const SKILL_TEST_QUESTIONS = [
  {
    q_tn: "اشتريت منتج بـ 20 DT وبعته بـ 35 DT. شنو هامش ربحك؟",
    q_en: "You bought a product for 20 DT and sold it for 35 DT. What is your profit margin?",
    opts_tn: ["42.8%", "75%", "57.1%"],
    opts_en: ["42.8%", "75%", "57.1%"],
    correct: 0,
    exp_tn: "هامش الربح = (35-20)/35 × 100 = 42.8%. نحسبها من سعر البيع مو التكلفة.",
    exp_en: "Profit margin = (35-20)/35 × 100 = 42.8%. We calculate from the selling price, not the cost.",
  },
  {
    q_tn: "شنو معناه ROAS = 3x؟",
    q_en: "What does ROAS = 3x mean?",
    opts_tn: ["ربحت 3 دينار على كل دينار أنفقت في الإعلان", "دفعت 3x على كل منتج", "وصلت لـ 3000 شخص"],
    opts_en: ["You earned 3 DT for every 1 DT spent on ads", "You paid 3x per product", "You reached 3000 people"],
    correct: 0,
    exp_tn: "ROAS = إجمالي المبيعات ÷ تكلفة الإعلان. ROAS 3x يعني كل دينار يجيب 3 دنانير مبيعات.",
    exp_en: "ROAS = Total Revenue ÷ Ad Spend. ROAS 3x means every 1 DT spent brings 3 DT in sales.",
  },
  {
    q_tn: "شنو أهم شيء تحدده قبل ما تطلق إعلان Meta Ads؟",
    q_en: "What is the most important thing to define before launching a Meta Ads campaign?",
    opts_tn: ["لون الإعلان", "الجمهور المستهدف والميزانية", "عدد الصور في الإعلان"],
    opts_en: ["The ad color", "Target audience and budget", "Number of images in the ad"],
    correct: 1,
    exp_tn: "الجمهور الصح والميزانية المدروسة هما أساس أي حملة إعلانية ناجحة.",
    exp_en: "The right audience and a calculated budget are the foundation of any successful ad campaign.",
  },
];

function EntrySkillTest({ c, isRTL, onDone }: { c: ReturnType<typeof useColors>; isRTL: boolean; onDone: (score: number) => void }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const q = SKILL_TEST_QUESTIONS[step];
  if (!q) return null;
  const opts = isRTL ? q.opts_tn : q.opts_en;
  const isCorrect = selected === q.correct;
  const isLast = step === SKILL_TEST_QUESTIONS.length - 1;

  const handleSelect = (i: number) => {
    if (confirmed) return;
    setSelected(i);
    sounds.select();
  };

  const handleNext = () => {
    if (selected === null) return;
    setConfirmed(true);
    if (selected === q.correct) sounds.correct(); else sounds.wrong();
    const newAnswers = [...answers, selected];
    if (isLast) {
      setTimeout(() => {
        const score = newAnswers.filter((a, i) => a === SKILL_TEST_QUESTIONS[i]!.correct).length;
        onDone(score);
      }, 900);
    } else {
      setTimeout(() => { setAnswers(newAnswers); setStep(s => s + 1); setSelected(null); setConfirmed(false); }, 900);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="glass-card p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[9px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
          {isRTL ? "اختبار مستواك" : "Entry Skill Check"} · {step + 1}/{SKILL_TEST_QUESTIONS.length}
        </p>
        <div className="flex gap-1">
          {SKILL_TEST_QUESTIONS.map((_, i) => (
            <motion.div key={i} className="h-1 rounded-full"
              animate={{ width: i < step ? 16 : i === step ? 20 : 12, background: i < step ? "#1c7c35" : i === step ? c.text : c.section }}
              transition={{ duration: 0.3 }} />
          ))}
        </div>
      </div>
      <p className="text-sm font-semibold mb-3 leading-snug" style={{ color: c.text }} dir={isRTL ? "rtl" : "ltr"}>
        {isRTL ? q.q_tn : q.q_en}
      </p>
      <div className="flex flex-col gap-2 mb-3">
        {opts.map((opt, i) => {
          const isSelected = selected === i;
          const showCorrect = confirmed && i === q.correct;
          const showWrong = confirmed && isSelected && !isCorrect;
          return (
            <motion.button key={i} whileTap={{ scale: 0.97 }} onClick={() => handleSelect(i)}
              className="px-4 py-2.5 rounded-2xl text-left text-sm font-medium transition-all"
              style={{
                background: showCorrect ? "rgba(28,124,53,0.12)" : showWrong ? "rgba(192,57,43,0.10)" : isSelected ? (c.isDark ? "rgba(255,255,255,0.08)" : "rgba(28,28,30,0.06)") : c.section,
                border: `1.5px solid ${showCorrect ? "rgba(28,124,53,0.30)" : showWrong ? "rgba(192,57,43,0.25)" : isSelected ? c.text : c.sectionBorder}`,
                color: showCorrect ? "#1c7c35" : showWrong ? "#c0392b" : c.text,
              }} dir={isRTL ? "rtl" : "ltr"}>
              <span className="font-bold mr-2" style={{ color: c.textSub }}>{String.fromCharCode(65 + i)}.</span> {opt}
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence>
        {confirmed && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mb-3 px-3 py-2 rounded-xl"
            style={{ background: isCorrect ? "rgba(28,124,53,0.07)" : "rgba(192,57,43,0.07)" }}>
            <p className="text-[11px] font-semibold" style={{ color: isCorrect ? "#1c7c35" : "#c0392b" }}>
              {isCorrect ? (isRTL ? "صح!" : "Correct!") : (isRTL ? "خطأ —" : "Wrong —")} {isRTL ? q.exp_tn : q.exp_en}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button onClick={handleNext} disabled={selected === null}
        whileTap={{ scale: 0.96 }}
        className="w-full py-2.5 rounded-2xl text-sm font-bold"
        style={{ background: selected !== null ? c.btn : c.section, color: selected !== null ? c.btnText : c.textSub, boxShadow: selected !== null ? c.btnShadow : "none" }}>
        {isLast ? (isRTL ? "إنهاء الاختبار" : "Finish Test") : (isRTL ? "السؤال التالي" : "Next Question")}
      </motion.button>
    </motion.div>
  );
}

/* ── Milestone Exam ─────────────────────────────────────── */
const MILESTONE_QUESTIONS = [
  { q_tn: "شنو معناها ROAS 3x في التجارة الإلكترونية؟", q_en: "What does ROAS 3x mean in e-commerce?", opts_tn: ["تربح 3% من الإعلان", "كل دينار في الإعلان يرجع 3 دنانير مبيعات", "تبيع 3 منتجات في اليوم"], opts_en: ["You earn 3% from the ad", "Every 1 DT in ads returns 3 DT in revenue", "You sell 3 products per day"], correct: 1 },
  { q_tn: "إيش هو الهدف الأساسي من حساب CPP؟", q_en: "What is the main purpose of calculating CPP?", opts_tn: ["تعرف سرعة التوصيل", "تعرف قداش يكلفك كل طلبية إعلانياً", "تحسب مخزونك"], opts_en: ["Know delivery speed", "Know the ad cost per order closed", "Count your inventory"], correct: 1 },
  { q_tn: "هامش ربح 10% على منتج — شنو خطرة؟", q_en: "A 10% margin on a product — what's the risk?", opts_tn: ["لا خطر — ربح هو ربح", "أي تكلفة إضافية صغيرة تمحو الربح كله", "يلزمك تبيع أكثر فقط"], opts_en: ["No risk — profit is profit", "Any small extra cost wipes all profit", "You just need to sell more"], correct: 1 },
  { q_tn: "متى يكون التصعيد الإعلاني صح؟", q_en: "When is scaling ad budget the right move?", opts_tn: ["لما تحس بالثقة", "بعد تأكيد ROAS > 3x لعدة أيام", "كل أسبوع تزيد الميزانية"], opts_en: ["When you feel confident", "After confirming ROAS > 3x for several days", "Increase budget every week"], correct: 1 },
  { q_tn: "بعد 3 حملات خاسرة — شنو يعمل التاجر المحترف؟", q_en: "After 3 losing campaigns — what does a pro seller do?", opts_tn: ["يزيد الميزانية", "يحلل الأرقام ويغير الكريتيف أو الجمهور", "يبدل المنتج فوراً"], opts_en: ["Increase budget", "Analyze data and change creative or audience", "Switch product immediately"], correct: 1 },
];

function MilestoneExam({ c, isRTL, milestone, onPass }: { c: ReturnType<typeof useColors>; isRTL: boolean; milestone: number; onPass: () => void }) {
  const shuffled = MILESTONE_QUESTIONS.slice(0, 3);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [done, setDone] = useState(false);
  const [score, setScore] = useState(0);
  const q = shuffled[step];
  if (!q) return null;
  const opts = isRTL ? q.opts_tn : q.opts_en;
  const isLast = step === shuffled.length - 1;

  const handleNext = () => {
    if (selected === null || confirmed) return;
    setConfirmed(true);
    if (selected === q.correct) sounds.correct(); else sounds.wrong();
    const newAnswers = [...answers, selected];
    if (isLast) {
      const sc = newAnswers.filter((a, i) => a === shuffled[i]!.correct).length;
      setScore(sc);
      setTimeout(() => {
        setDone(true);
        if (sc >= 2) sounds.success();
      }, 800);
    } else {
      setTimeout(() => { setAnswers(newAnswers); setStep(s => s + 1); setSelected(null); setConfirmed(false); }, 900);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center"
      style={{ background: "rgba(0,0,0,0.60)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }}>
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 260 }}
        className="w-full max-w-[430px] rounded-t-[2.5rem] px-5 pt-6 pb-10"
        style={{ background: c.card, borderTop: `1px solid ${c.headerBorder}`, boxShadow: "0 -24px 80px rgba(0,0,0,0.30)" }}
        dir={isRTL ? "rtl" : "ltr"}>
        {!done ? (
          <>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-base font-bold" style={{ color: c.text }}>
                  {isRTL ? `مراجعة إلزامية — ${milestone} دروس` : `Mandatory Review — ${milestone} Lessons`}
                </p>
                <p className="text-xs mt-0.5" style={{ color: c.textSub }}>
                  {isRTL ? "أجب صح على 2 من 3 للمتابعة" : "Answer 2 of 3 correctly to continue"}
                </p>
              </div>
              <div className="flex gap-1">
                {shuffled.map((_, i) => (
                  <div key={i} className="w-5 h-1.5 rounded-full transition-all"
                    style={{ background: i < step ? "#1c7c35" : i === step ? c.text : c.section }} />
                ))}
              </div>
            </div>
            <p className="text-sm font-semibold mb-4 leading-snug" style={{ color: c.text }}>{isRTL ? q.q_tn : q.q_en}</p>
            <div className="flex flex-col gap-2 mb-4">
              {opts.map((opt, i) => {
                const isSelected = selected === i;
                const showCorrect = confirmed && i === q.correct;
                const showWrong = confirmed && isSelected && i !== q.correct;
                return (
                  <motion.button key={i} whileTap={{ scale: 0.97 }}
                    onClick={() => { if (!confirmed) { setSelected(i); sounds.select(); } }}
                    className="px-4 py-3 rounded-2xl text-sm font-medium text-right"
                    style={{
                      background: showCorrect ? "rgba(28,124,53,0.12)" : showWrong ? "rgba(192,57,43,0.10)" : isSelected ? (c.isDark ? "rgba(255,255,255,0.08)" : "rgba(28,28,30,0.06)") : c.section,
                      border: `1.5px solid ${showCorrect ? "rgba(28,124,53,0.30)" : showWrong ? "rgba(192,57,43,0.25)" : isSelected ? c.text : c.sectionBorder}`,
                      color: showCorrect ? "#1c7c35" : showWrong ? "#c0392b" : c.text,
                    }}>
                    {opt}
                  </motion.button>
                );
              })}
            </div>
            <motion.button onClick={handleNext} disabled={selected === null || confirmed} whileTap={{ scale: 0.96 }}
              className="w-full py-3.5 rounded-2xl text-sm font-bold"
              style={{ background: selected !== null && !confirmed ? c.btn : c.section, color: selected !== null && !confirmed ? c.btnText : c.textSub, boxShadow: selected !== null && !confirmed ? c.btnShadow : "none" }}>
              {isLast ? (isRTL ? "إنهاء المراجعة" : "Finish Review") : (isRTL ? "التالي" : "Next")}
            </motion.button>
          </>
        ) : (
          <div className="text-center py-4">
            <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 440, damping: 22 }}
              className="w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-4"
              style={{ background: score >= 2 ? "rgba(28,124,53,0.10)" : "rgba(192,57,43,0.08)", border: `1px solid ${score >= 2 ? "rgba(28,124,53,0.25)" : "rgba(192,57,43,0.20)"}` }}>
              <span className="text-xl font-bold" style={{ color: score >= 2 ? "#1c7c35" : "#c0392b" }}>{score}/{shuffled.length}</span>
            </motion.div>
            <p className="text-lg font-bold mb-2" style={{ color: c.text, letterSpacing: "-0.01em" }}>
              {score >= 2 ? (isRTL ? "ممتاز! يمكنك متابعة التعلم" : "Excellent! Continue learning") : (isRTL ? "راجع دروسك ثم أعد" : "Review lessons and retry")}
            </p>
            <p className="text-sm mb-6" style={{ color: c.textSub }}>
              {isRTL ? `${score} من ${shuffled.length} صح` : `${score} of ${shuffled.length} correct`}
            </p>
            {score >= 2 ? (
              <motion.button onClick={onPass} whileTap={{ scale: 0.96 }}
                className="w-full py-3.5 rounded-2xl text-sm font-bold"
                style={{ background: c.btn, color: c.btnText, boxShadow: c.btnShadow }}>
                {isRTL ? "متابعة الدروس" : "Continue Lessons"}
              </motion.button>
            ) : (
              <motion.button onClick={() => { setStep(0); setAnswers([]); setSelected(null); setConfirmed(false); setDone(false); }}
                whileTap={{ scale: 0.96 }}
                className="w-full py-3.5 rounded-2xl text-sm font-bold"
                style={{ background: c.btn, color: c.btnText, boxShadow: c.btnShadow }}>
                {isRTL ? "أعد الاختبار" : "Retry Exam"}
              </motion.button>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

/* ── Expandable Educational Section ─────────────────────── */
/* ── Mastery Ring ───────────────────────────────────────── */
function MasteryRing({ pct, c }: { pct: number; c: any }) {
  const r = 27;
  const circ = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-0.5 shrink-0">
      <svg width={68} height={68} viewBox="0 0 68 68">
        <circle cx={34} cy={34} r={r} fill="none" strokeWidth={4.5}
          stroke={c.isDark ? "rgba(255,255,255,0.07)" : "rgba(28,28,30,0.06)"} />
        <motion.circle cx={34} cy={34} r={r} fill="none" strokeWidth={4.5}
          stroke={c.isDark ? "rgba(255,255,255,0.70)" : "rgba(28,28,30,0.76)"}
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ - (pct / 100) * circ }}
          transition={{ duration: 1.4, ease: [0.25, 0.46, 0.45, 0.94], delay: 0.25 }}
          strokeLinecap="round"
          transform="rotate(-90 34 34)"
        />
        <text x={34} y={33} textAnchor="middle" dominantBaseline="middle"
          fontSize={13} fontWeight="700"
          fill={c.isDark ? "rgba(255,255,255,0.72)" : "rgba(28,28,30,0.76)"}>
          {pct}%
        </text>
        <text x={34} y={46} textAnchor="middle" dominantBaseline="middle"
          fontSize={7.5} fontWeight="600"
          fill={c.isDark ? "rgba(255,255,255,0.38)" : "rgba(28,28,30,0.38)"}>
          DONE
        </text>
      </svg>
    </div>
  );
}

function ExpandableSection({ title, children, c }: { title: string; children: React.ReactNode; c: ReturnType<typeof useColors> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${c.sectionBorder}`, background: c.section }}>
      <button className="w-full flex items-center justify-between px-4 py-3.5"
        onClick={() => { setOpen(o => !o); sounds.tap(); }}>
        <span className="text-sm font-bold" style={{ color: c.text }}>{title}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.22 }}
          className="text-sm font-bold" style={{ color: c.textSub }}>↓</motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: "easeInOut" }}
            style={{ overflow: "hidden" }}>
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Visual Chart Exam Data ──────────────────────────────── */
const VISUAL_EXAMS = [
  {
    id: "candle1",
    visual: "bullish_engulfing",
    q_tn: "ما هو النمط الشمعداني الظاهر في هذا الشارت؟",
    q_en: "What candlestick pattern is shown in this chart?",
    opts_tn: ["ابتلاع صعودي", "دوجي", "مطرقة"],
    opts_en: ["Bullish Engulfing", "Doji", "Hammer"],
    correct: 0,
    exp_tn: "الابتلاع الصعودي — شمعة خضراء كبيرة تبتلع الشمعة الحمراء قبلها. إشارة انعكاس قوية لأعلى.",
    exp_en: "Bullish Engulfing — a large green candle engulfs the previous red one. Strong upward reversal signal.",
  },
  {
    id: "trend1",
    visual: "uptrend",
    q_tn: "ما هو الاتجاه الواضح في هذا الشارت؟",
    q_en: "What is the clear trend shown in this chart?",
    opts_tn: ["صعودي (Higher Highs + Higher Lows)", "هبوطي", "جانبي"],
    opts_en: ["Uptrend (Higher Highs + Higher Lows)", "Downtrend", "Sideways"],
    correct: 0,
    exp_tn: "اتجاه صعودي — السعر يصنع قمماً وقيعاناً متصاعدة (Higher Highs & Higher Lows). هذا هو تعريف الترند الصاعد.",
    exp_en: "Uptrend — price makes Higher Highs and Higher Lows. This is the definition of a bullish trend.",
  },
  {
    id: "support1",
    visual: "support",
    q_tn: "كم مرة ارتد السعر من مستوى الدعم؟",
    q_en: "How many times did price bounce from the support level?",
    opts_tn: ["مرة واحدة", "مرتين", "3 مرات — دعم قوي"],
    opts_en: ["Once", "Twice", "3 times — strong support"],
    correct: 2,
    exp_tn: "3 ارتدادات من نفس المستوى = دعم قوي جداً. كلما زاد عدد مرات الاختبار، كان المستوى أكثر أهمية.",
    exp_en: "3 bounces from the same level = very strong support. More tests = more significant level.",
  },
  {
    id: "rsi1",
    visual: "rsi",
    q_tn: "RSI عند 75 — ماذا يعني ذلك؟",
    q_en: "RSI at 75 — what does this indicate?",
    opts_tn: ["شراء مفرط (Overbought) — احتمال تصحيح", "بيع مفرط (Oversold)", "منطقة آمنة للشراء"],
    opts_en: ["Overbought — correction likely", "Oversold", "Safe buy zone"],
    correct: 0,
    exp_tn: "RSI فوق 70 = شراء مفرط. السوق ارتفع بسرعة كبيرة ويحتاج تصحيحاً. ليست إشارة بيع مباشرة، لكن إنذار للتأهب.",
    exp_en: "RSI above 70 = overbought. Market rose too fast and may correct. Not a direct sell signal, but a caution flag.",
  },
];

function VisualExamSVG({ type, c }: { type: string; c: ReturnType<typeof useColors> }) {
  const bull = c.isDark ? "rgba(100,212,132,0.85)" : "rgba(28,124,53,0.78)";
  const bear = c.isDark ? "rgba(220,90,80,0.80)" : "rgba(192,57,43,0.72)";

  if (type === "bullish_engulfing") {
    return (
      <svg viewBox="0 0 120 80" className="w-full" style={{ height: 72 }}>
        <line x1="25" y1="10" x2="25" y2="65" stroke={bear} strokeWidth="1.5" />
        <rect x="17" y="30" width="16" height="28" fill={bear} rx="2" />
        <line x1="60" y1="8" x2="60" y2="72" stroke={bull} strokeWidth="1.5" />
        <rect x="48" y="18" width="24" height="48" fill={bull} rx="2" />
        <rect x="18" y="31" width="14" height="26" rx="1" fill={c.isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)"} />
        <text x="98" y="22" fontSize="8" fill={bull} fontWeight="700">Bull</text>
        <text x="98" y="32" fontSize="7" fill={bull}>Engulf</text>
      </svg>
    );
  }
  if (type === "uptrend") {
    const pts = [[10,62],[28,50],[46,38],[64,26],[82,16],[100,8]].map(([x,y]) => `${x},${y}`).join(" ");
    return (
      <svg viewBox="0 0 120 80" className="w-full" style={{ height: 72 }}>
        <polyline points={pts} fill="none" stroke={bull} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {[[10,62],[28,50],[46,38],[64,26],[82,16],[100,8]].map(([x,y], i) => (
          <circle key={i} cx={x} cy={y} r="3.5" fill={i % 2 === 0 ? bear : bull} />
        ))}
        <text x="4" y="78" fontSize="7" fill={c.textSub as string}>Low</text>
        <text x="96" y="78" fontSize="7" fill={c.textSub as string}>High</text>
      </svg>
    );
  }
  if (type === "support") {
    const sY = 58;
    const bars = [[20,30],[44,15],[68,28],[92,12]];
    return (
      <svg viewBox="0 0 120 80" className="w-full" style={{ height: 72 }}>
        <line x1="4" y1={sY} x2="116" y2={sY} stroke={bull} strokeWidth="1.5" strokeDasharray="4 3" />
        {bars.map(([x, top], i) => (
          <g key={i}>
            <line x1={x} y1={top - 4} x2={x} y2={sY} stroke={i % 2 === 0 ? bull : bear} strokeWidth="1.2" />
            <rect x={x - 8} y={top} width={16} height={sY - top} fill={i % 2 === 0 ? bull : bear} rx="2" />
          </g>
        ))}
        <circle cx="20" cy={sY} r="4" fill="none" stroke={bull} strokeWidth="1.5" />
        <circle cx="68" cy={sY} r="4" fill="none" stroke={bull} strokeWidth="1.5" />
        <circle cx="92" cy={sY} r="4" fill="none" stroke={bull} strokeWidth="1.5" />
      </svg>
    );
  }
  const rsiPts = [[4,50],[20,32],[36,18],[52,28],[68,12],[84,38],[100,22],[116,42]].map(([x,y]) => `${x},${y}`).join(" ");
  const ob = 22;
  return (
    <svg viewBox="0 0 120 80" className="w-full" style={{ height: 72 }}>
      <rect x="4" y="4" width="112" height={ob} fill={bear} opacity="0.10" />
      <line x1="4" y1={ob} x2="116" y2={ob} stroke={bear} strokeWidth="1" strokeDasharray="3 2" />
      <polyline points={rsiPts} fill="none" stroke={c.text as string} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.75" />
      <text x="6" y="14" fontSize="7" fill={bear} fontWeight="700">OB 70+</text>
      <text x="6" y="76" fontSize="7" fill={c.textSub as string}>RSI</text>
    </svg>
  );
}

function VisualExamCard({ exam, c, isRTL }: { exam: typeof VISUAL_EXAMS[number]; c: ReturnType<typeof useColors>; isRTL: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const opts = isRTL ? exam.opts_tn : exam.opts_en;

  const confirm = () => {
    if (selected === null || confirmed) return;
    setConfirmed(true);
    if (selected === exam.correct) sounds.correct(); else sounds.wrong();
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="glass-card p-4 flex flex-col gap-3">
      <div className="rounded-2xl overflow-hidden" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
        <VisualExamSVG type={exam.visual} c={c} />
      </div>
      <p className="text-sm font-semibold leading-snug" style={{ color: c.text }} dir={isRTL ? "rtl" : "ltr"}>
        {isRTL ? exam.q_tn : exam.q_en}
      </p>
      <div className="flex flex-col gap-1.5">
        {opts.map((opt, i) => {
          const isSelected = selected === i;
          const showCorrect = confirmed && i === exam.correct;
          const showWrong = confirmed && isSelected && i !== exam.correct;
          return (
            <motion.button key={i} whileTap={{ scale: 0.97 }} onClick={() => { if (!confirmed) { setSelected(i); sounds.select(); } }}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-left"
              style={{
                background: showCorrect ? "rgba(28,124,53,0.12)" : showWrong ? "rgba(192,57,43,0.09)" : isSelected ? (c.isDark ? "rgba(255,255,255,0.08)" : "rgba(28,28,30,0.06)") : c.section,
                border: `1.5px solid ${showCorrect ? "rgba(28,124,53,0.30)" : showWrong ? "rgba(192,57,43,0.25)" : isSelected ? c.text : c.sectionBorder}`,
                color: showCorrect ? "#1c7c35" : showWrong ? "#c0392b" : c.text,
              }} dir={isRTL ? "rtl" : "ltr"}>
              <span className="font-bold mr-2" style={{ color: c.textSub }}>{String.fromCharCode(65 + i)}.</span>{opt}
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence>
        {confirmed && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
            className="px-3 py-2.5 rounded-xl text-xs leading-relaxed"
            style={{ background: selected === exam.correct ? "rgba(28,124,53,0.07)" : "rgba(192,57,43,0.07)", color: selected === exam.correct ? "#1c7c35" : "#c0392b" }}
            dir={isRTL ? "rtl" : "ltr"}>
            {isRTL ? exam.exp_tn : exam.exp_en}
          </motion.div>
        )}
      </AnimatePresence>
      {!confirmed && (
        <motion.button onClick={confirm} disabled={selected === null} whileTap={{ scale: 0.96 }}
          className="w-full py-2.5 rounded-xl text-sm font-bold"
          style={{ background: selected !== null ? c.btn : c.section, color: selected !== null ? c.btnText : c.textSub, boxShadow: selected !== null ? c.btnShadow : "none" }}>
          {isRTL ? "تأكيد الجواب" : "Confirm Answer"}
        </motion.button>
      )}
    </motion.div>
  );
}

/* ── Main Page ───────────────────────────────────────────── */
export default function Lessons() {
  const c = useColors();
  const { lang } = useLanguage();
  const isRTL = lang === "tn";
  const { data: lessons, isLoading: lessonsLoading } = useGetLessons();
  const { data: progress } = useGetProgress();
  const [skillTestDone, setSkillTestDone] = useState(() => !!localStorage.getItem("velora_skill_test_done"));
  const [skillScore, setSkillScore] = useState<number | null>(null);
  const [streak, setStreak] = useState(() => {
    const s = localStorage.getItem("velora_streak");
    return s ? parseInt(s) : 0;
  });
  const [dailyTipIdx] = useState(() => new Date().getDay());
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);

  const handleSkillTestDone = (score: number) => {
    setSkillScore(score);
    setSkillTestDone(true);
    localStorage.setItem("velora_skill_test_done", "1");
    if (score >= 2) sounds.success(); else sounds.tap();
  };

  const completedLessonIds = new Set(progress?.completedLessonIds ?? []);
  const completedCount = completedLessonIds.size;
  const levels = ["beginner", "intermediate", "advanced"] as const;
  const totalLessons = lessons?.length ?? 0;
  const milestoneEvery = 5;
  const nextMilestone = Math.ceil((completedCount + 1) / milestoneEvery) * milestoneEvery;
  const milestoneKey = `velora_milestone_${completedCount}_done`;
  const milestoneExamPending = completedCount > 0 && completedCount % milestoneEvery === 0 && !localStorage.getItem(milestoneKey) && !lessonsLoading;
  const [milestoneExamDismissed, setMilestoneExamDismissed] = useState(false);
  const showMilestoneExam = milestoneExamPending && !milestoneExamDismissed;

  const handleMilestonePass = () => {
    try { localStorage.setItem(milestoneKey, "1"); } catch {}
    setMilestoneExamDismissed(true);
    sounds.lessonComplete();
    const newStreak = streak + 1;
    setStreak(newStreak);
    localStorage.setItem("velora_streak", String(newStreak));
  };

  const levelLabel = (level: string) => isRTL ? (LEVEL_LABELS_AR[level] ?? level) : (LEVEL_LABELS[level] ?? level);
  const dailyTip = isRTL ? DAILY_TIPS_TN[dailyTipIdx % DAILY_TIPS_TN.length] : DAILY_TIPS_EN[dailyTipIdx % DAILY_TIPS_EN.length];
  const stories = isRTL ? STORIES_TN : STORIES_EN;
  const mistakes = isRTL ? MISTAKES_TN : MISTAKES_EN;
  const riskTips = isRTL ? RISK_TIPS_TN : RISK_TIPS_EN;
  const vocab = isRTL ? VOCAB_TN : VOCAB_EN;
  const strategies = isRTL ? STRATEGY_TN : STRATEGY_EN;

  /* ── Daily goals (localStorage, reset daily) ── */
  const todayKey = new Date().toDateString().replace(/ /g, "_");
  const [goalsDone, setGoalsDone] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(`velora_goals_${todayKey}`);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch { return new Set(); }
  });
  const toggleGoal = (key: string) => {
    const next = new Set(goalsDone);
    if (next.has(key)) next.delete(key); else next.add(key);
    setGoalsDone(next);
    try { localStorage.setItem(`velora_goals_${todayKey}`, JSON.stringify([...next])); } catch {}
    sounds.tap();
  };

  const dailyGoalsTN = [
    { key: "q3", label: "أجب على 3 أسئلة اليوم" },
    { key: "lesson", label: "أكمل درساً واحداً" },
    { key: "vocab", label: "راجع المصطلحات الأساسية" },
  ];
  const dailyGoalsEN = [
    { key: "q3", label: "Answer 3 questions today" },
    { key: "lesson", label: "Complete one lesson" },
    { key: "vocab", label: "Review key vocabulary" },
  ];
  const dailyGoals = isRTL ? dailyGoalsTN : dailyGoalsEN;
  const goalsCompletedCount = dailyGoals.filter(g => goalsDone.has(g.key)).length;
  const masteryPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  return (
    <Layout>
      <PageTransition className="px-5 pt-14 pb-6 flex flex-col gap-5">

        {/* ── Hero Header ─── */}
        <header>
          <div className="flex items-center justify-between gap-3 mb-1">
            <div className="flex-1">
              <h1 className="text-[28px] font-bold tracking-tight" style={{ color: c.text, letterSpacing: "-0.028em" }}>
                {isRTL ? "الدروس" : "Lessons"}
              </h1>
              <p className="text-sm mt-0.5" style={{ color: c.textSub }}>
                {isRTL ? "منهج تجارة إلكترونية احترافي مخصص لك" : "Professional e-commerce curriculum built for you"}
              </p>
            </div>
            <MasteryRing pct={masteryPct} c={c} />
          </div>
          {/* Stats strip */}
          <div className="glass-card mt-3 flex" style={{ borderRadius: "1.25rem" }}>
            {[
              { label: isRTL ? "درس" : "Lessons", value: totalLessons },
              { label: isRTL ? "أكملت" : "Done", value: completedCount },
              { label: isRTL ? "تقدم" : "Progress", value: `${totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0}%` },
              { label: isRTL ? "متابعة" : "Streak", value: `${streak}` },
            ].map((stat, i) => (
              <div key={i} className={`flex-1 py-3 text-center ${i < 3 ? "border-r" : ""}`} style={{ borderColor: c.separator }}>
                <p className="text-base font-bold leading-none" style={{ color: c.text }}>{stat.value}</p>
                <p className="text-[9px] font-semibold uppercase tracking-wider mt-0.5" style={{ color: c.textMuted }}>{stat.label}</p>
              </div>
            ))}
          </div>
        </header>

        {/* ── Progress Bar ─── */}
        {totalLessons > 0 && (
          <div dir={isRTL ? "rtl" : "ltr"}>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                {isRTL ? "مسار التعلم" : "Learning Path"}
              </p>
              <p className="text-[10px] font-bold" style={{ color: c.textSub }}>
                {completedCount > 0
                  ? (isRTL ? `${nextMilestone - completedCount} درس للمراجعة التالية` : `${nextMilestone - completedCount} until next review`)
                  : (isRTL ? "ابدأ أول درس!" : "Start your first lesson!")}
              </p>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: c.section }}>
              <motion.div className="h-full rounded-full"
                style={{ background: c.isDark ? "rgba(255,255,255,0.75)" : "rgba(28,28,30,0.85)" }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.round((completedCount / totalLessons) * 100)}%` }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            </div>
            {/* Milestone markers */}
            <div className="flex mt-1.5" style={{ position: "relative" }}>
              {[5, 10, 15].filter(m => m <= totalLessons).map(m => (
                <div key={m} style={{ position: "absolute", left: `${(m / totalLessons) * 100}%`, transform: "translateX(-50%)" }}>
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: completedCount >= m ? "#1c7c35" : c.sectionBorder }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Daily Tip ─── */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}
          className="glass-card px-4 py-3.5 flex items-start gap-3">
          <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5"
            style={{ background: c.isDark ? "rgba(255,255,255,0.10)" : "rgba(28,28,30,0.08)" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <circle cx="7" cy="7" r="5.5" stroke={c.text} strokeWidth="1.5" opacity="0.7" />
              <line x1="7" y1="6" x2="7" y2="10" stroke={c.text} strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
              <circle cx="7" cy="4.5" r="0.8" fill={c.text} opacity="0.7" />
            </svg>
          </div>
          <div dir={isRTL ? "rtl" : "ltr"}>
            <p className="text-[9px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textMuted }}>
              {isRTL ? "نصيحة اليوم" : "Daily Tip"}
            </p>
            <p className="text-xs leading-relaxed font-medium" style={{ color: c.text }}>{dailyTip}</p>
          </div>
        </motion.div>

        {/* ── AI Teacher ─── */}
        <AITeacher isRTL={isRTL} lang={lang} />

        {/* ── Daily Goals ─── */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.10 }}
          className="glass-card px-4 py-3.5" dir={isRTL ? "rtl" : "ltr"}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-[9px] font-bold uppercase tracking-widest" style={{ color: c.textMuted }}>
              {isRTL ? "أهداف اليوم" : "Today's Goals"}
            </p>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map(i => (
                <motion.div key={i} className="w-1.5 h-1.5 rounded-full"
                  animate={{ background: i < goalsCompletedCount
                    ? (c.isDark ? "rgba(255,255,255,0.75)" : "rgba(28,28,30,0.78)")
                    : (c.isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.10)") }}
                  transition={{ duration: 0.3 }}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {dailyGoals.map((goal) => {
              const done = goalsDone.has(goal.key);
              return (
                <motion.button key={goal.key} onClick={() => toggleGoal(goal.key)}
                  whileTap={{ scale: 0.96 }}
                  className={`goal-chip flex items-center gap-3 px-3 py-2.5 text-left w-full ${done ? "done" : ""}`}>
                  <motion.div
                    className="w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center shrink-0"
                    animate={done
                      ? { borderColor: "rgba(28,124,53,0.45)", background: "rgba(28,124,53,0.10)" }
                      : { borderColor: c.isDark ? "rgba(255,255,255,0.18)" : "rgba(28,28,30,0.16)", background: "transparent" }}
                    transition={{ duration: 0.22 }}
                  >
                    {done && (
                      <motion.svg initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 540, damping: 26 }}
                        width={10} height={10} viewBox="0 0 10 10">
                        <path d="M2 5l2 2 4-4" stroke="#1c7c35" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                      </motion.svg>
                    )}
                  </motion.div>
                  <span className="text-xs font-semibold" style={{
                    color: done ? c.textSub : c.text,
                    textDecoration: done ? "line-through" : "none",
                    transition: "color 0.22s, text-decoration 0.22s",
                  }}>{goal.label}</span>
                </motion.button>
              );
            })}
          </div>
          {goalsCompletedCount === 3 && (
            <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
              className="text-[10px] font-bold text-center mt-3" style={{ color: "#1c7c35" }}>
              {isRTL ? "أحسنت! أكملت أهداف اليوم" : "Well done! All goals completed today"}
            </motion.p>
          )}
        </motion.div>

        {/* ── Visual Chart Exams ─── */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}
          dir={isRTL ? "rtl" : "ltr"}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-[9px] font-bold uppercase tracking-widest" style={{ color: c.textMuted }}>
              {isRTL ? "امتحانات بصرية" : "Visual Chart Exams"}
            </p>
            <p className="text-[9px] font-semibold" style={{ color: c.textSub }}>
              {isRTL ? "اقرأ الشارت وجاوب" : "Read charts & answer"}
            </p>
          </div>
          <div className="flex flex-col gap-3">
            {VISUAL_EXAMS.map(exam => (
              <VisualExamCard key={exam.id} exam={exam} c={c} isRTL={isRTL} />
            ))}
          </div>
        </motion.div>

        {/* ── Entry Skill Test / Score ─── */}
        {!skillTestDone && !lessonsLoading && (
          <EntrySkillTest c={c} isRTL={isRTL} onDone={handleSkillTestDone} />
        )}
        {skillTestDone && skillScore !== null && (
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
            className="rounded-2xl px-4 py-3 flex items-center justify-between"
            style={{ background: skillScore >= 2 ? "rgba(28,124,53,0.07)" : "rgba(142,142,147,0.07)", border: `1px solid ${skillScore >= 2 ? "rgba(28,124,53,0.20)" : c.sectionBorder}` }}>
            <div dir={isRTL ? "rtl" : "ltr"}>
              <p className="text-xs font-bold" style={{ color: skillScore >= 2 ? "#1c7c35" : c.text }}>
                {isRTL ? (skillScore >= 2 ? "مستوى جيد — ابدأ من المتوسط" : "ابدأ من الأساسيات") : (skillScore >= 2 ? "Good knowledge — start intermediate" : "Start from the basics")}
              </p>
              <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>{isRTL ? `نتيجتك: ${skillScore}/3` : `Score: ${skillScore}/3`}</p>
            </div>
            <button onClick={() => { setSkillTestDone(false); setSkillScore(null); localStorage.removeItem("velora_skill_test_done"); }}
              className="text-[10px] font-bold px-2.5 py-1 rounded-xl"
              style={{ background: c.section, color: c.textSub }}>
              {isRTL ? "أعد" : "Redo"}
            </button>
          </motion.div>
        )}

        {/* ── Milestone Alert ─── */}
        {showMilestoneExam && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl px-4 py-3.5"
            style={{ background: "rgba(192,57,43,0.06)", border: "1px solid rgba(192,57,43,0.20)" }}
            dir={isRTL ? "rtl" : "ltr"}>
            <p className="text-sm font-bold mb-0.5" style={{ color: "#8b1e12" }}>
              {isRTL ? `${completedCount} دروس — مراجعة إلزامية` : `${completedCount} Lessons — Mandatory Review`}
            </p>
            <p className="text-xs" style={{ color: "#c0392b" }}>
              {isRTL ? "أجب على 2 من 3 للمتابعة" : "Pass 2/3 questions to continue"}
            </p>
          </motion.div>
        )}
        <AnimatePresence>
          {showMilestoneExam && (
            <MilestoneExam c={c} isRTL={isRTL} milestone={completedCount} onPass={handleMilestonePass} />
          )}
        </AnimatePresence>

        {/* ── Lessons List ─── */}
        {lessonsLoading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20 rounded-3xl w-full" />)}
          </div>
        ) : !lessons || lessons.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-3xl flex items-center justify-center mb-4"
              style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
              <div className="w-5 h-5 rounded-full border-2 border-gray-300 border-t-gray-700 animate-spin" />
            </div>
            <h3 className="text-base font-bold mb-1" style={{ color: c.text }}>{isRTL ? "نولد المنهج..." : "Generating curriculum..."}</h3>
            <p className="text-sm" style={{ color: c.textSub }}>{isRTL ? "الذكاء الاصطناعي يكتب دروسك." : "AI is writing your lessons."}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-7">
            {levels.map(level => {
              const levelLessons = (lessons as any[]).filter((l: any) => l.level === level);
              if (levelLessons.length === 0) return null;
              const levelCompleted = levelLessons.filter((l: any) => completedLessonIds.has(l.id)).length;
              const levelPct = Math.round((levelCompleted / levelLessons.length) * 100);

              return (
                <div key={level}>
                  {/* Level header */}
                  <div className="flex items-center justify-between mb-2" dir={isRTL ? "rtl" : "ltr"}>
                    <p className="text-xs font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                      {levelLabel(level)}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold" style={{ color: c.textSub }}>{levelPct}%</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: c.tag, color: c.textSub }}>
                        {levelCompleted}/{levelLessons.length}
                      </span>
                    </div>
                  </div>
                  {/* Level progress */}
                  <div className="h-1.5 rounded-full overflow-hidden mb-3" style={{ background: c.section }}>
                    <motion.div className="h-full rounded-full"
                      style={{ background: level === "beginner" ? (c.isDark ? "#4cd964" : "#1c7c35") : level === "intermediate" ? (c.isDark ? "#ffd60a" : "#b06000") : (c.isDark ? "#ff453a" : "#c0392b") }}
                      initial={{ width: 0 }}
                      animate={{ width: `${levelPct}%` }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                    />
                  </div>

                  <div className="flex flex-col gap-0">
                    {levelLessons.map((lesson: any, idx: number) => {
                      const isCompleted = completedLessonIds.has(lesson.id);
                      const duration = estimateDuration(lesson.title, lesson.topic);
                      const isLast = idx === levelLessons.length - 1;
                      return (
                        <StaggerContainer key={lesson.id}>
                          <StaggerItem>
                            <div className="flex gap-3 items-stretch">
                              {/* Path connector */}
                              <div className="flex flex-col items-center shrink-0 pt-4" style={{ width: "28px" }}>
                                <motion.div
                                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10"
                                  whileTap={{ scale: 0.92 }}
                                  style={{
                                    background: isCompleted ? (c.isDark ? "rgba(76,217,100,0.22)" : "rgba(28,124,53,0.12)") : c.section,
                                    border: `1.5px solid ${isCompleted ? (c.isDark ? "rgba(76,217,100,0.45)" : "rgba(28,124,53,0.32)") : c.sectionBorder}`,
                                    boxShadow: isCompleted ? "0 2px 8px rgba(28,124,53,0.15)" : "none",
                                  }}>
                                  {isCompleted
                                    ? <span className="text-[9px] font-black" style={{ color: c.isDark ? "#4cd964" : "#1c7c35" }}>✓</span>
                                    : <span className="text-[9px] font-bold" style={{ color: c.textSub }}>{idx + 1}</span>
                                  }
                                </motion.div>
                                {!isLast && (
                                  <div className="flex-1 w-px mt-1.5" style={{
                                    background: isCompleted ? (c.isDark ? "rgba(76,217,100,0.25)" : "rgba(28,124,53,0.18)") : c.sectionBorder,
                                    minHeight: "14px",
                                  }} />
                                )}
                              </div>
                              {/* Lesson card */}
                              <div className="flex-1 pb-2.5">
                                <Link href={`/lessons/${lesson.id}`} onClick={() => sounds.tap()}>
                                  <motion.div
                                    className="px-4 py-3.5 cursor-pointer rounded-2xl"
                                    style={{
                                      background: isCompleted ? (c.isDark ? "rgba(28,124,53,0.10)" : "rgba(28,124,53,0.042)") : c.card,
                                      border: isCompleted ? `1px solid ${c.isDark ? "rgba(28,124,53,0.30)" : "rgba(28,124,53,0.15)"}` : `1px solid ${c.cardBorder}`,
                                      boxShadow: isCompleted ? "none" : c.cardShadow,
                                    }}
                                    whileTap={{ scale: 0.982 }}
                                    transition={{ duration: 0.13 }}>
                                    <div className="flex items-start justify-between gap-2" dir={isRTL ? "rtl" : "ltr"}>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold leading-snug"
                                          style={{ color: isCompleted ? (c.isDark ? "#4cd964" : "#1c7c35") : c.text }}>
                                          {lesson.title}
                                        </p>
                                        <p className="text-xs mt-0.5 truncate" style={{ color: c.textSub }}>{lesson.topic}</p>
                                        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ background: c.tag, color: c.textMuted }}>
                                            {duration} {isRTL ? "دقيقة" : "min"}
                                          </span>
                                          {level === "beginner" && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(28,124,53,0.08)", color: "#1c7c35" }}>{isRTL ? "مبتدئ" : "Beginner"}</span>}
                                          {level === "intermediate" && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(255,159,10,0.10)", color: "#b06000" }}>{isRTL ? "متوسط" : "Intermediate"}</span>}
                                          {level === "advanced" && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(192,57,43,0.08)", color: "#c0392b" }}>{isRTL ? "متقدم" : "Advanced"}</span>}
                                          {isCompleted && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(28,124,53,0.12)", color: "#1c7c35" }}>{isRTL ? "مكتمل" : "Done"}</span>}
                                        </div>
                                      </div>
                                      <span className="text-sm shrink-0 mt-0.5" style={{ color: c.textMuted }}>›</span>
                                    </div>
                                  </motion.div>
                                </Link>
                              </div>
                            </div>
                          </StaggerItem>
                        </StaggerContainer>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* ── Data Visuals Section ─── */}
            <div>
              <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                {isRTL ? "مؤشرات الأداء" : "Performance Visuals"}
              </p>
              <div className="flex flex-col gap-3">
                {/* Sales Trend */}
                <div className="glass-card p-4">
                  <p className="text-xs font-bold mb-1" style={{ color: c.text }}>{isRTL ? "اتجاه المبيعات اليومية" : "Daily Sales Trend"}</p>
                  <p className="text-[10px] mb-3 leading-relaxed" style={{ color: c.textSub }}>
                    {isRTL ? "راقب اتجاه مبيعاتك يومياً — الصعود الثابت يعني الحملة تشتغل." : "Track your daily sales trend — a steady climb means the campaign is working."}
                  </p>
                  <TradingVisual c={c} />
                  <div className="flex gap-3 mt-3">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-sm" style={{ background: c.isDark ? "rgba(100,212,132,0.85)" : "rgba(28,124,53,0.80)" }} />
                      <span className="text-[9px] font-semibold" style={{ color: c.textSub }}>{isRTL ? "يوم رابح" : "Up day"}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-sm" style={{ background: c.isDark ? "rgba(220,90,80,0.85)" : "rgba(192,57,43,0.80)" }} />
                      <span className="text-[9px] font-semibold" style={{ color: c.textSub }}>{isRTL ? "يوم خسارة" : "Down day"}</span>
                    </div>
                  </div>
                </div>

                {/* Conversion Rate trend */}
                <div className="glass-card p-4">
                  <p className="text-xs font-bold mb-1" style={{ color: c.text }}>{isRTL ? "منحنى نسبة التحويل" : "Conversion Rate Curve"}</p>
                  <p className="text-[10px] mb-3 leading-relaxed" style={{ color: c.textSub }}>
                    {isRTL ? "فوق 3% = صفحة قوية. تحت 1% = مشكلة في الصفحة أو السعر." : "Above 3% = strong page. Below 1% = page or pricing issue."}
                  </p>
                  <RSIVisual c={c} />
                  <div className="flex gap-4 mt-2">
                    <div className="flex items-center gap-1.5">
                      <div className="w-8 h-0.5 rounded" style={{ background: c.isDark ? "rgba(220,90,80,0.60)" : "rgba(192,57,43,0.50)" }} />
                      <span className="text-[9px] font-semibold" style={{ color: c.textSub }}>{isRTL ? "هدف 3%" : "Target 3%"}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-8 h-0.5 rounded" style={{ background: c.isDark ? "rgba(100,212,132,0.60)" : "rgba(28,124,53,0.50)" }} />
                      <span className="text-[9px] font-semibold" style={{ color: c.textSub }}>{isRTL ? "حد أدنى 1%" : "Min 1%"}</span>
                    </div>
                  </div>
                </div>

                {/* ROAS funnel */}
                <div className="glass-card p-4">
                  <p className="text-xs font-bold mb-1" style={{ color: c.text }}>{isRTL ? "ROAS — نطاقات الأداء" : "ROAS — Performance Zones"}</p>
                  <p className="text-[10px] mb-3 leading-relaxed" style={{ color: c.textSub }}>
                    {isRTL ? "الأخضر = رابح. الأحمر = خاسر. خط التعادل عند 1.5x." : "Green = profitable. Red = losing. Break-even at roughly 1.5x."}
                  </p>
                  <SupportResistanceVisual c={c} />
                </div>
              </div>
            </div>

            {/* ── Seller Mindset ─── */}
            <div>
              <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                {isRTL ? "عقلية البائع الناجح" : "Seller Mindset"}
              </p>
              <div className="relative overflow-hidden rounded-2xl" style={{ minHeight: "100px" }}>
                <AnimatePresence mode="wait">
                  <motion.div key={activeStoryIdx}
                    initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.28 }}
                    className="glass-card p-4">
                    <div className="flex items-start justify-between gap-2 mb-2" dir={isRTL ? "rtl" : "ltr"}>
                      <p className="text-sm font-bold leading-snug" style={{ color: c.text }}>{stories[activeStoryIdx]?.title}</p>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0"
                        style={{ background: stories[activeStoryIdx]?.tagColor, color: stories[activeStoryIdx]?.tagTextColor }}>
                        {stories[activeStoryIdx]?.tag}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: c.textSub }} dir={isRTL ? "rtl" : "ltr"}>
                      {stories[activeStoryIdx]?.body}
                    </p>
                    <div className="flex gap-1.5 mt-3">
                      {stories.map((_, i) => (
                        <button key={i} onClick={() => { setActiveStoryIdx(i); sounds.tap(); }}
                          className="h-1 rounded-full transition-all"
                          style={{ width: i === activeStoryIdx ? 20 : 10, background: i === activeStoryIdx ? c.text : c.sectionBorder }} />
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* ── Common Mistakes ─── */}
            <ExpandableSection title={isRTL ? "أكثر الأخطاء الشائعة" : "Most Common Mistakes"} c={c}>
              <div className="flex flex-col gap-2.5 mt-1">
                {mistakes.map((item, i) => (
                  <motion.div key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                    className="rounded-xl p-3" style={{ background: "rgba(192,57,43,0.05)", border: "1px solid rgba(192,57,43,0.12)" }}>
                    <p className="text-xs font-bold mb-1" style={{ color: "#c0392b" }} dir={isRTL ? "rtl" : "ltr"}>✕ {item.m}</p>
                    <p className="text-[10px] leading-relaxed" style={{ color: c.textSub }} dir={isRTL ? "rtl" : "ltr"}>→ {item.fix}</p>
                  </motion.div>
                ))}
              </div>
            </ExpandableSection>

            {/* ── Risk Management ─── */}
            <ExpandableSection title={isRTL ? "قواعد النجاح في التجارة" : "Business Success Rules"} c={c}>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {riskTips.map((tip, i) => (
                  <motion.div key={i} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.07 }}
                    className="rounded-xl p-3 text-center" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                    <p className="text-sm font-bold leading-none mb-1" style={{ color: c.text }}>{tip.value}</p>
                    <p className="text-[9px] font-semibold uppercase tracking-wide" style={{ color: c.textSub }}>{tip.label}</p>
                  </motion.div>
                ))}
              </div>
            </ExpandableSection>

            {/* ── Trading Vocabulary ─────────────────────────── */}
            <div>
              <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                {isRTL ? "المصطلحات الأساسية" : "Key E-commerce Terms"}
              </p>
              <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar" style={{ scrollSnapType: "x mandatory" }}>
                {vocab.map((item, i) => (
                  <motion.div
                    key={item.term}
                    className="vocab-chip p-3"
                    style={{ width: 168, minWidth: 168 }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    whileTap={{ scale: 0.96 }}
                    dir={isRTL ? "rtl" : "ltr"}
                  >
                    <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-md"
                      style={{ background: "rgba(28,28,30,0.07)", color: c.textSub }}>
                      {item.tag}
                    </span>
                    <p className="text-sm font-bold mt-1.5 leading-snug" style={{ color: c.text }}>{item.term}</p>
                    <p className="text-[10px] leading-relaxed mt-1" style={{ color: c.textSub }}>{item.def}</p>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* ── Strategy Spotlight ─────────────────────────── */}
            <div>
              <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                {isRTL ? "استراتيجيات التداول" : "Strategy Spotlight"}
              </p>
              <div className="flex flex-col gap-3">
                {strategies.map((s, i) => (
                  <motion.div
                    key={s.name}
                    className="strategy-card p-4"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.07 }}
                    whileTap={{ scale: 0.985 }}
                    style={{ borderLeft: `3px solid ${s.accent}` }}
                    dir={isRTL ? "rtl" : "ltr"}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <p className="text-sm font-bold leading-snug" style={{ color: c.text }}>{s.name}</p>
                        <p className="text-[9px] font-semibold uppercase tracking-widest mt-0.5" style={{ color: c.textSub }}>
                          {isRTL ? `الإطار الزمني: ${s.tf}` : `Timeframe: ${s.tf}`}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg"
                          style={{ background: s.accentBg, color: s.accent }}>
                          R:R {s.rr}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: c.textSub }}>{s.desc}</p>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* ── Suggested Review ─── */}
            {completedCount > 0 && (
              <div>
                <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                  {isRTL ? "مراجعة مقترحة" : "Suggested Review"}
                </p>
                <div className="flex flex-col gap-2">
                  {(lessons as any[])
                    .filter((l: any) => completedLessonIds.has(l.id))
                    .slice(-3).reverse()
                    .map((lesson: any) => (
                      <Link key={`exam-${lesson.id}`} href={`/lessons/${lesson.id}`} onClick={() => sounds.tap()}>
                        <motion.div whileTap={{ scale: 0.98 }}
                          className="glass-card glass-card-interactive px-4 py-3.5 flex items-center justify-between cursor-pointer">
                          <div dir={isRTL ? "rtl" : "ltr"}>
                            <p className="text-sm font-semibold" style={{ color: c.text }}>{lesson.title}</p>
                            <p className="text-xs mt-0.5" style={{ color: c.textSub }}>{isRTL ? "راجع من جديد" : "Retake lesson"}</p>
                          </div>
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-xl shrink-0" style={{ background: "rgba(28,124,53,0.10)", color: "#1c7c35" }}>
                            {isRTL ? "مراجعة" : "Review"}
                          </span>
                        </motion.div>
                      </Link>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}
      </PageTransition>
    </Layout>
  );
}
