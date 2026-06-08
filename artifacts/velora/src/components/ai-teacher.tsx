import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";

/* ── Script types ─────────────────────────────────────────── */
type ScriptLine = {
  text_tn: string;
  text_en: string;
  visual: string;
};
type TeacherLesson = {
  id: string;
  title_tn: string;
  title_en: string;
  icon: string;
  lines: ScriptLine[];
};

/* ── Lesson scripts ─────────────────────────────────────────── */
const TEACHER_LESSONS: TeacherLesson[] = [
  {
    id: "candles",
    title_tn: "الشمعدانات",
    title_en: "Candlesticks",
    icon: "C",
    lines: [
      { text_tn: "لنبدأ بالشمعدانات اليابانية — الأداة الأساسية لقراءة أي سوق مالي في العالم.", text_en: "Let's start with Japanese candlesticks — the essential tool for reading any financial market.", visual: "candle_intro" },
      { text_tn: "كل شمعة تمثل حركة السعر خلال فترة زمنية محددة — دقيقة، ساعة، أو يوم.", text_en: "Each candle represents price movement over a set time period — a minute, an hour, or a day.", visual: "candle_basic" },
      { text_tn: "الشمعة الخضراء صعودية — السعر أغلق أعلى مما فتح. هذا يعني ضغط شراء.", text_en: "A green candle is bullish — price closed higher than it opened. This means buying pressure.", visual: "candle_bull" },
      { text_tn: "الشمعة الحمراء هبوطية — السعر أغلق أدنى مما فتح. هذا يعني ضغط بيع.", text_en: "A red candle is bearish — price closed lower than it opened. This means selling pressure.", visual: "candle_bear" },
      { text_tn: "الظل — أو الفتيلة — يظهر أعلى وأدنى سعر وصله السوق في تلك الفترة.", text_en: "The wick shows the highest and lowest price reached by the market in that period.", visual: "candle_wick" },
      { text_tn: "نمط الابتلاع — عندما تبتلع شمعة كبيرة الشمعة السابقة — إشارة انعكاس قوية جداً.", text_en: "The engulfing pattern — when a large candle swallows the previous — is a very powerful reversal signal.", visual: "candle_engulf" },
    ],
  },
  {
    id: "rsi",
    title_tn: "مؤشر RSI",
    title_en: "RSI",
    icon: "R",
    lines: [
      { text_tn: "مؤشر القوة النسبية RSI يقيس مدى قوة وسرعة حركة السعر.", text_en: "The RSI measures the speed and magnitude of price movements.", visual: "rsi_base" },
      { text_tn: "يتراوح بين صفر ومئة. المنطقة الوسطى بين ثلاثين وسبعين هي المنطقة المحايدة.", text_en: "It ranges from zero to one hundred. The neutral zone is between thirty and seventy.", visual: "rsi_zones" },
      { text_tn: "عندما يتجاوز السبعين — السوق في تشبع شراء. الأسعار قد تنخفض.", text_en: "Above seventy — the market is overbought. Prices may fall.", visual: "rsi_overbought" },
      { text_tn: "عندما ينخفض تحت الثلاثين — تشبع بيع — فرصة محتملة للشراء.", text_en: "Below thirty — oversold — a potential buying opportunity.", visual: "rsi_oversold" },
      { text_tn: "التباعد — divergence — عندما يتعارض RSI مع اتجاه السعر، إشارة انعكاس قوية.", text_en: "Divergence — when RSI contradicts price direction — is a strong reversal signal.", visual: "rsi_divergence" },
    ],
  },
  {
    id: "support",
    title_tn: "الدعم والمقاومة",
    title_en: "Support & Resistance",
    icon: "S",
    lines: [
      { text_tn: "مستويات الدعم والمقاومة هي من أهم مفاهيم التحليل الفني على الإطلاق.", text_en: "Support and resistance levels are among the most important concepts in technical analysis.", visual: "sr_intro" },
      { text_tn: "الدعم — مستوى سعري يرتد منه السعر صعوداً. المشترون يدافعون عنه.", text_en: "Support — a price level where price bounces upward. Buyers defend this level.", visual: "sr_support" },
      { text_tn: "المقاومة — مستوى سعري يرتد منه السعر هبوطاً. البائعون يضغطون عنده.", text_en: "Resistance — a price level where price bounces downward. Sellers apply pressure here.", visual: "sr_resistance" },
      { text_tn: "عند كسر الدعم يصبح مقاومة. عند كسر المقاومة تصبح دعماً — القاعدة الذهبية.", text_en: "When support breaks it becomes resistance. When resistance breaks it becomes support — the golden rule.", visual: "sr_flip" },
    ],
  },
  {
    id: "leverage",
    title_tn: "الرافعة المالية",
    title_en: "Leverage",
    icon: "L",
    lines: [
      { text_tn: "الرافعة المالية تتيح لك التحكم في مركز أكبر بكثير من رأس مالك الفعلي.", text_en: "Leverage lets you control a position much larger than your actual capital.", visual: "lev_intro" },
      { text_tn: "رافعة عشرة إلى واحد — تحرك بنسبة واحد بالمئة يعني عشرة بالمئة ربحاً أو خسارة.", text_en: "Ten-to-one leverage means a one-percent price move equals ten percent profit or loss.", visual: "lev_math" },
      { text_tn: "الرافعة تضاعف الأرباح والخسائر بنفس النسبة. هذا هو خطرها الحقيقي.", text_en: "Leverage multiplies both profits and losses by the same factor. That is its real danger.", visual: "lev_risk" },
      { text_tn: "دائماً ضع وقف خسارة عند استخدام الرافعة — لحماية حسابك من التصفية الكاملة.", text_en: "Always set a stop loss when using leverage — to protect your account from full liquidation.", visual: "lev_sl" },
    ],
  },
  {
    id: "risk",
    title_tn: "إدارة المخاطر",
    title_en: "Risk Management",
    icon: "M",
    lines: [
      { text_tn: "إدارة المخاطر هي الفرق الحقيقي بين المتداول الناجح على المدى البعيد والخاسر.", text_en: "Risk management is the real difference between a long-term successful trader and a loser.", visual: "risk_intro" },
      { text_tn: "لا تخاطر أبداً بأكثر من واحد إلى اثنين بالمئة من رأس مالك في أي صفقة واحدة.", text_en: "Never risk more than one to two percent of your capital on any single trade.", visual: "risk_pct" },
      { text_tn: "نسبة المكافأة للمخاطرة يجب أن تكون واحد إلى اثنين على الأقل في كل صفقة.", text_en: "Your reward-to-risk ratio should be at least one to two on every trade.", visual: "risk_rr" },
      { text_tn: "اضبط حداً أقصى للخسارة اليومية. حماية رأس المال أهم من أي صفقة واحدة.", text_en: "Set a maximum daily loss limit. Capital protection matters more than any single trade.", visual: "risk_daily" },
    ],
  },
];

/* ── Visual Scenes ────────────────────────────────────────── */
function CandleScene({ visual, bullColor, bearColor, gridColor, accentColor }: {
  visual: string; bullColor: string; bearColor: string; gridColor: string; accentColor: string;
}) {
  const W = 280; const H = 110;
  type Bar = { x: number; open: number; close: number; high: number; low: number; bull: boolean };
  const allBars: Bar[] = [
    { x: 10, open: 52, close: 68, high: 73, low: 48, bull: true },
    { x: 44, open: 68, close: 58, high: 74, low: 52, bull: false },
    { x: 78, open: 58, close: 78, high: 83, low: 54, bull: true },
    { x: 112, open: 78, close: 64, high: 84, low: 60, bull: false },
    { x: 146, open: 64, close: 84, high: 90, low: 60, bull: true },
    { x: 180, open: 84, close: 72, high: 88, low: 68, bull: false },
    { x: 214, open: 72, close: 90, high: 96, low: 68, bull: true },
  ];
  const scale = (v: number) => H - (v / 105) * H;
  const bW = 26;

  const highlighted = visual === "candle_bull" ? [0, 2, 4, 6] :
                      visual === "candle_bear" ? [1, 3, 5] :
                      visual === "candle_wick" ? [2, 4] :
                      visual === "candle_engulf" ? [3, 4] : [];

  const bars = visual === "candle_bull" ? allBars.filter(b => b.bull) :
               visual === "candle_bear" ? allBars.filter(b => !b.bull) :
               allBars;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      {[30, 55, 80].map(y => (
        <line key={y} x1={0} y1={scale(y)} x2={W} y2={scale(y)} stroke={gridColor} strokeWidth={0.7} />
      ))}
      {bars.map((b, i) => {
        const top = scale(Math.max(b.open, b.close));
        const bot = scale(Math.min(b.open, b.close));
        const h = Math.max(bot - top, 2);
        const cx = b.x + bW / 2;
        const isHl = highlighted.length === 0 || highlighted.includes(i);
        const color = b.bull ? bullColor : bearColor;
        const dimColor = b.bull ? "rgba(28,124,53,0.22)" : "rgba(192,57,43,0.18)";
        return (
          <g key={i}>
            <line x1={cx} y1={scale(b.high)} x2={cx} y2={scale(b.low)}
              stroke={isHl ? color : dimColor} strokeWidth={1.4} />
            <motion.rect x={b.x} y={top} width={bW} height={h} rx={3}
              fill={isHl ? color : dimColor}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              style={{ transformOrigin: `${cx}px ${bot}px` }}
              transition={{ duration: 0.45, delay: i * 0.07, ease: [0.34, 1.56, 0.64, 1] }}
            />
            {visual === "candle_wick" && isHl && (
              <motion.line x1={cx} y1={scale(b.high)} x2={cx} y2={scale(b.high) - 2}
                stroke={accentColor} strokeWidth={3} strokeLinecap="round"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}
              />
            )}
            {visual === "candle_engulf" && i === bars.length - 1 && (
              <motion.rect x={b.x - 3} y={top - 3} width={bW + 6} height={h + 6} rx={4}
                fill="none" stroke={accentColor} strokeWidth={1.5} strokeDasharray="4 3"
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5, duration: 0.4 }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function RSIScene({ visual, bullColor, bearColor, lineColor }: {
  visual: string; bullColor: string; bearColor: string; lineColor: string;
}) {
  const values = [35, 48, 62, 74, 80, 72, 60, 45, 28, 22, 35, 52, 65, 72, 68];
  const W = 280; const H = 110;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${H - (v / 100) * H}`).join(" ");
  const ob = H - (70 / 100) * H;
  const os = H - (30 / 100) * H;

  const hlOverbought = visual === "rsi_overbought";
  const hlOversold = visual === "rsi_oversold";

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="rsiTeachGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={bullColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={bullColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      {hlOverbought && (
        <motion.rect x={0} y={0} width={W} height={ob}
          fill={bearColor} fillOpacity={0.09}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
      )}
      {hlOversold && (
        <motion.rect x={0} y={os} width={W} height={H - os}
          fill={bullColor} fillOpacity={0.09}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
      )}
      <line x1={0} y1={ob} x2={W} y2={ob}
        stroke={bearColor} strokeWidth={0.9} strokeDasharray="4 3" opacity={0.6} />
      <line x1={0} y1={os} x2={W} y2={os}
        stroke={bullColor} strokeWidth={0.9} strokeDasharray="4 3" opacity={0.6} />
      <motion.polyline
        points={`0,${H} ${pts} ${W},${H}`}
        fill="url(#rsiTeachGrad)" stroke="none"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}
      />
      <motion.polyline
        points={pts} fill="none" stroke={lineColor} strokeWidth={2}
        strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
      />
      {visual === "rsi_divergence" && (
        <>
          <motion.line x1={0} y1={H * 0.3} x2={W * 0.55} y2={H * 0.12}
            stroke={bearColor} strokeWidth={1.4} strokeDasharray="5 3"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.8, duration: 0.5 }}
          />
          <motion.line x1={0} y1={H * 0.7} x2={W * 0.55} y2={H * 0.55}
            stroke={bullColor} strokeWidth={1.4} strokeDasharray="5 3"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1.0, duration: 0.5 }}
          />
        </>
      )}
    </svg>
  );
}

function SRScene({ visual, bullColor, bearColor, gridColor }: {
  visual: string; bullColor: string; bearColor: string; gridColor: string;
}) {
  const W = 280; const H = 110;
  type Bar2 = { x: number; open: number; close: number; high: number; low: number; bull: boolean };
  const bars: Bar2[] = [
    { x: 10, open: 42, close: 56, high: 60, low: 38, bull: true },
    { x: 48, open: 56, close: 50, high: 62, low: 46, bull: false },
    { x: 86, open: 50, close: 64, high: 68, low: 46, bull: true },
    { x: 124, open: 64, close: 58, high: 70, low: 54, bull: false },
    { x: 162, open: 58, close: 72, high: 76, low: 54, bull: true },
    { x: 200, open: 72, close: 66, high: 78, low: 62, bull: false },
  ];
  const scale = (v: number) => H - (v / 92) * H;
  const bW = 28;
  const resistance = scale(74);
  const support = scale(40);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      {[30, 55, 80].map(y => (
        <line key={y} x1={0} y1={scale(y)} x2={W} y2={scale(y)} stroke={gridColor} strokeWidth={0.7} />
      ))}
      {(visual !== "sr_support") && (
        <motion.line x1={0} y1={resistance} x2={W - 20} y2={resistance}
          stroke={bearColor} strokeWidth={1.4} strokeDasharray="5 3"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }}
        />
      )}
      {(visual !== "sr_resistance") && (
        <motion.line x1={0} y1={support} x2={W - 20} y2={support}
          stroke={bullColor} strokeWidth={1.4} strokeDasharray="5 3"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }}
        />
      )}
      {bars.map((b, i) => {
        const top = scale(Math.max(b.open, b.close));
        const bot = scale(Math.min(b.open, b.close));
        const h = Math.max(bot - top, 2);
        const cx = b.x + bW / 2;
        return (
          <g key={i}>
            <line x1={cx} y1={scale(b.high)} x2={cx} y2={scale(b.low)}
              stroke={b.bull ? bullColor : bearColor} strokeWidth={1.2} />
            <motion.rect x={b.x} y={top} width={bW} height={h} rx={3}
              fill={b.bull ? bullColor : bearColor}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              style={{ transformOrigin: `${cx}px ${bot}px` }}
              transition={{ duration: 0.4, delay: i * 0.06, ease: [0.34, 1.56, 0.64, 1] }}
            />
          </g>
        );
      })}
      {visual === "sr_flip" && (
        <motion.text x={W - 50} y={resistance - 6} fontSize={9} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
          NEW SUPPORT
        </motion.text>
      )}
    </svg>
  );
}

function LeverageScene({ visual, bullColor, bearColor, textColor }: {
  visual: string; bullColor: string; bearColor: string; textColor: string;
}) {
  const W = 280; const H = 110;
  if (visual === "lev_math") {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
        <motion.text x={14} y={28} fontSize={10} fill={textColor} fontWeight="600"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
          Capital: $1,000
        </motion.text>
        <motion.text x={14} y={44} fontSize={10} fill={textColor} fontWeight="600"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          Leverage: 10x → Position: $10,000
        </motion.text>
        <motion.rect x={14} y={56} width={0} height={14} rx={3} fill={bullColor}
          animate={{ width: 120 }} transition={{ delay: 0.5, duration: 0.6, ease: "easeOut" }} />
        <motion.text x={14} y={86} fontSize={10} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          +1% price = +$100 (+10%)
        </motion.text>
        <motion.text x={14} y={102} fontSize={10} fill={bearColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>
          -1% price = -$100 (-10%)
        </motion.text>
      </svg>
    );
  }
  if (visual === "lev_risk") {
    const levels = [1, 5, 10, 20, 50];
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
        {levels.map((lev, i) => {
          const barH = Math.min((lev / 50) * 80, 80);
          const x = 20 + i * 52;
          const color = lev <= 5 ? bullColor : lev <= 20 ? "rgba(255,159,10,0.80)" : bearColor;
          return (
            <g key={lev}>
              <motion.rect x={x} y={H - barH - 18} width={36} height={barH} rx={4}
                fill={color} fillOpacity={0.75}
                initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
                style={{ transformOrigin: `${x + 18}px ${H - 18}px` }}
                transition={{ delay: i * 0.1, duration: 0.45, ease: [0.34, 1.56, 0.64, 1] }}
              />
              <motion.text x={x + 18} y={H - 4} textAnchor="middle" fontSize={9} fill={textColor}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + i * 0.1 }}>
                {lev}x
              </motion.text>
            </g>
          );
        })}
      </svg>
    );
  }
  if (visual === "lev_sl") {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
        <motion.rect x={14} y={20} width={252} height={50} rx={8}
          fill={bullColor} fillOpacity={0.08} stroke={bullColor} strokeOpacity={0.2} strokeWidth={1}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} />
        <motion.text x={140} y={42} textAnchor="middle" fontSize={10} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          Entry Zone
        </motion.text>
        <motion.line x1={14} y1={82} x2={180} y2={82}
          stroke={bearColor} strokeWidth={2} strokeDasharray="5 3"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.5, duration: 0.5 }}
        />
        <motion.text x={185} y={86} fontSize={10} fill={bearColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          SL ← protect
        </motion.text>
      </svg>
    );
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
      <motion.text x={14} y={36} fontSize={11} fill={textColor} fontWeight="600"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
        Your capital: $100
      </motion.text>
      <motion.rect x={14} y={46} width={30} height={38} rx={4} fill={bullColor} fillOpacity={0.7}
        initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
        style={{ transformOrigin: "29px 84px" }}
        transition={{ delay: 0.3, duration: 0.4 }} />
      <motion.text x={14} y={98} fontSize={9} fill={bullColor} fontWeight="bold"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
        $100
      </motion.text>
      <motion.rect x={90} y={10} width={30} height={74} rx={4} fill={bullColor} fillOpacity={0.7}
        initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
        style={{ transformOrigin: "105px 84px" }}
        transition={{ delay: 0.5, duration: 0.5 }} />
      <motion.text x={75} y={98} fontSize={9} fill={bullColor} fontWeight="bold"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
        $1,000 (10x)
      </motion.text>
      <motion.text x={160} y={50} fontSize={10} fill={textColor}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.0 }}>
        Same capital,
      </motion.text>
      <motion.text x={160} y={66} fontSize={10} fill={textColor}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>
        10x the power.
      </motion.text>
    </svg>
  );
}

function RiskScene({ visual, bullColor, bearColor, textColor, gridColor }: {
  visual: string; bullColor: string; bearColor: string; textColor: string; gridColor: string;
}) {
  const W = 280; const H = 110;
  if (visual === "risk_pct") {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
        <motion.circle cx={55} cy={55} r={44}
          fill="none" stroke={gridColor} strokeWidth={12}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
        <motion.circle cx={55} cy={55} r={44}
          fill="none" stroke={bullColor} strokeWidth={12}
          strokeDasharray={`${2 * Math.PI * 44 * 0.02} ${2 * Math.PI * 44 * 0.98}`}
          strokeDashoffset={2 * Math.PI * 44 * 0.25}
          strokeLinecap="round"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 0.6 }} />
        <motion.text x={55} y={52} textAnchor="middle" fontSize={14} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
          2%
        </motion.text>
        <motion.text x={55} y={67} textAnchor="middle" fontSize={9} fill={textColor}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
          max risk
        </motion.text>
        <motion.text x={130} y={36} fontSize={10} fill={textColor}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
          Risk $20 max
        </motion.text>
        <motion.text x={130} y={52} fontSize={10} fill={textColor}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          on a $1,000 account.
        </motion.text>
        <motion.text x={130} y={72} fontSize={10} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.0 }}>
          Capital stays safe.
        </motion.text>
      </svg>
    );
  }
  if (visual === "risk_rr") {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
        <motion.text x={14} y={22} fontSize={10} fill={textColor} fontWeight="600"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          Risk : Reward = 1 : 2
        </motion.text>
        <motion.rect x={14} y={34} width={0} height={22} rx={4} fill={bearColor} fillOpacity={0.75}
          animate={{ width: 70 }} transition={{ delay: 0.3, duration: 0.4 }} />
        <motion.text x={87} y={50} fontSize={10} fill={bearColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
          -$50 risk
        </motion.text>
        <motion.rect x={14} y={68} width={0} height={22} rx={4} fill={bullColor} fillOpacity={0.75}
          animate={{ width: 140 }} transition={{ delay: 0.5, duration: 0.5 }} />
        <motion.text x={157} y={84} fontSize={10} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
          +$100 reward
        </motion.text>
      </svg>
    );
  }
  if (visual === "risk_daily") {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
        <motion.text x={14} y={22} fontSize={10} fill={textColor} fontWeight="600"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          Daily loss limit: 5%
        </motion.text>
        <motion.rect x={14} y={34} width={252} height={16} rx={4} fill={gridColor}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} />
        <motion.rect x={14} y={34} width={0} height={16} rx={4} fill={bearColor} fillOpacity={0.75}
          animate={{ width: 50 }} transition={{ delay: 0.4, duration: 0.5 }} />
        <motion.text x={14} y={68} fontSize={10} fill={textColor}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
          When hit → STOP trading for the day.
        </motion.text>
        <motion.text x={14} y={86} fontSize={10} fill={bullColor} fontWeight="bold"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
          Protect capital. Live to trade tomorrow.
        </motion.text>
      </svg>
    );
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
      <motion.text x={14} y={36} fontSize={11} fill={textColor} fontWeight="600"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        Smart trader = disciplined risk manager.
      </motion.text>
      <motion.rect x={14} y={50} width={252} height={2} rx={1} fill={gridColor}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} />
      {["Stop Loss on every trade", "1-2% max risk per trade", "Journal every trade"].map((txt, i) => (
        <motion.text key={txt} x={14} y={70 + i * 16} fontSize={10} fill={bullColor} fontWeight="600"
          initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + i * 0.2 }}>
          ✓ {txt}
        </motion.text>
      ))}
    </svg>
  );
}

function VisualScene({ visual, c }: { visual: string; c: ReturnType<typeof useColors> }) {
  const bullColor = c.isDark ? "rgba(100,212,132,0.90)" : "rgba(28,124,53,0.85)";
  const bearColor = c.isDark ? "rgba(220,90,80,0.85)" : "rgba(192,57,43,0.80)";
  const gridColor = c.isDark ? "rgba(255,255,255,0.06)" : "rgba(28,28,30,0.05)";
  const textColor = c.isDark ? "rgba(235,235,245,0.70)" : "rgba(28,28,30,0.60)";
  const lineColor = c.isDark ? "rgba(100,212,132,0.85)" : "rgba(28,124,53,0.80)";
  const accentColor = c.isDark ? "rgba(255,214,10,0.90)" : "rgba(176,96,0,0.85)";

  if (visual.startsWith("candle")) {
    return <CandleScene visual={visual} bullColor={bullColor} bearColor={bearColor} gridColor={gridColor} accentColor={accentColor} />;
  }
  if (visual.startsWith("rsi")) {
    return <RSIScene visual={visual} bullColor={lineColor} bearColor={bearColor} lineColor={lineColor} />;
  }
  if (visual.startsWith("sr")) {
    return <SRScene visual={visual} bullColor={bullColor} bearColor={bearColor} gridColor={gridColor} />;
  }
  if (visual.startsWith("lev")) {
    return <LeverageScene visual={visual} bullColor={bullColor} bearColor={bearColor} textColor={textColor} />;
  }
  if (visual.startsWith("risk")) {
    return <RiskScene visual={visual} bullColor={bullColor} bearColor={bearColor} textColor={textColor} gridColor={gridColor} />;
  }
  return null;
}

/* ── Main component ───────────────────────────────────────── */
interface AITeacherProps {
  isRTL: boolean;
  lang: string;
}

export function AITeacher({ isRTL, lang }: AITeacherProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [lessonIdx, setLessonIdx] = useState(0);
  const [lineIdx, setLineIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const playingRef = useRef(false);
  const lineIdxRef = useRef(0);
  const lessonIdxRef = useRef(0);
  const synthRef = useRef<SpeechSynthesis | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") synthRef.current = window.speechSynthesis;
    return () => { synthRef.current?.cancel(); };
  }, []);

  useEffect(() => { lineIdxRef.current = lineIdx; }, [lineIdx]);
  useEffect(() => { lessonIdxRef.current = lessonIdx; }, [lessonIdx]);
  useEffect(() => { playingRef.current = playing; }, [playing]);

  const lesson = TEACHER_LESSONS[lessonIdx]!;
  const line = lesson.lines[lineIdx]!;
  const isRTLLang = isRTL;

  const speakLine = useCallback((idx: number, lesIdx: number) => {
    const synth = synthRef.current;
    if (!synth) return;
    synth.cancel();
    const les = TEACHER_LESSONS[lesIdx]!;
    const ln = les.lines[idx];
    if (!ln) {
      setPlaying(false); playingRef.current = false;
      return;
    }
    const text = isRTLLang ? ln.text_tn : ln.text_en;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isRTLLang ? "ar-SA" : "en-US";
    utter.rate = isRTLLang ? 0.80 : 0.85;
    utter.pitch = 1.05;
    utter.volume = 0.9;
    utter.onstart = () => setLoading(false);
    utter.onend = () => {
      if (!playingRef.current) return;
      const nextIdx = lineIdxRef.current + 1;
      const currentLes = TEACHER_LESSONS[lessonIdxRef.current]!;
      if (nextIdx < currentLes.lines.length) {
        setLineIdx(nextIdx);
        lineIdxRef.current = nextIdx;
        setTimeout(() => speakLine(nextIdx, lessonIdxRef.current), 200);
      } else {
        setPlaying(false); playingRef.current = false;
        sounds.lessonComplete();
      }
    };
    utter.onerror = () => {
      setPlaying(false); playingRef.current = false; setLoading(false);
    };
    synth.speak(utter);
  }, [isRTLLang]);

  const handlePlay = () => {
    if (playing) {
      synthRef.current?.cancel();
      setPlaying(false); playingRef.current = false;
      sounds.tap();
    } else {
      sounds.tap();
      setPlaying(true); playingRef.current = true;
      setLoading(true);
      speakLine(lineIdx, lessonIdx);
    }
  };

  const handlePrev = () => {
    synthRef.current?.cancel();
    setPlaying(false); playingRef.current = false;
    const prev = Math.max(0, lineIdx - 1);
    setLineIdx(prev); lineIdxRef.current = prev;
    sounds.swipe();
  };

  const handleNext = () => {
    synthRef.current?.cancel();
    setPlaying(false); playingRef.current = false;
    const next = Math.min(lesson.lines.length - 1, lineIdx + 1);
    setLineIdx(next); lineIdxRef.current = next;
    sounds.swipe();
  };

  const handleLessonSelect = (idx: number) => {
    synthRef.current?.cancel();
    setPlaying(false); playingRef.current = false;
    setLessonIdx(idx); lessonIdxRef.current = idx;
    setLineIdx(0); lineIdxRef.current = 0;
    sounds.select();
  };

  const handleOpen = () => {
    setOpen(v => !v);
    sounds.modalOpen();
  };

  const progress = lesson.lines.length > 1 ? lineIdx / (lesson.lines.length - 1) : 1;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: [0.25, 0.46, 0.45, 0.94] }}
    >
      {/* Header trigger */}
      <motion.button
        onClick={handleOpen}
        whileTap={{ scale: 0.974 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className="w-full rounded-3xl px-5 py-4 flex items-center justify-between"
        style={{
          background: open
            ? (c.isDark ? "rgba(28,28,34,0.96)" : "rgba(255,255,255,0.92)")
            : (c.isDark ? "rgba(28,28,34,0.88)" : "rgba(255,255,255,0.82)"),
          backdropFilter: "blur(32px) saturate(2.0)",
          WebkitBackdropFilter: "blur(32px) saturate(2.0)",
          border: `1px solid ${c.isDark ? "rgba(255,255,255,0.085)" : "rgba(255,255,255,0.95)"}`,
          boxShadow: c.isDark
            ? "0 4px 28px rgba(0,0,0,0.55), 0 1px 0 rgba(255,255,255,0.055) inset"
            : "0 2px 20px rgba(0,0,0,0.06), 0 1px 0 rgba(255,255,255,1) inset",
        }}
      >
        <div className="flex items-center gap-3" dir={isRTL ? "rtl" : "ltr"}>
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-black"
            style={{
              background: c.isDark ? "rgba(255,255,255,0.10)" : "rgba(28,28,30,0.07)",
              color: c.text,
            }}
          >
            AI
          </div>
          <div>
            <p className="text-sm font-bold leading-tight" style={{ color: c.text }}>
              {isRTL ? "المعلم الذكي" : "AI Teacher"}
            </p>
            <p className="text-[10px] mt-0.5" style={{ color: c.textSub }}>
              {isRTL ? "تعلم بالصوت والحركة" : "Voice + live visual learning"}
            </p>
          </div>
        </div>
        <motion.div
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="text-sm font-bold"
          style={{ color: c.textSub }}
        >
          ∨
        </motion.div>
      </motion.button>

      {/* Expanded panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="teacher-panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.32, ease: [0.25, 0.46, 0.45, 0.94] }}
            style={{ overflow: "hidden" }}
          >
            <div className="pt-2 flex flex-col gap-3">

              {/* Topic selector */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5" style={{ paddingLeft: 2, paddingRight: 2 }}>
                {TEACHER_LESSONS.map((les, i) => (
                  <motion.button
                    key={les.id}
                    onClick={() => handleLessonSelect(i)}
                    whileTap={{ scale: 0.91 }}
                    className="px-3.5 py-2 rounded-2xl text-[10px] font-bold shrink-0 flex items-center gap-1.5"
                    style={{
                      background: lessonIdx === i ? c.btn : (c.isDark ? "rgba(255,255,255,0.07)" : "rgba(28,28,30,0.055)"),
                      color: lessonIdx === i ? c.btnText : c.textSub,
                      border: `1px solid ${lessonIdx === i ? "transparent" : c.sectionBorder}`,
                      boxShadow: lessonIdx === i ? c.btnShadow : "none",
                    }}
                  >
                    <span className="w-4 h-4 rounded-md flex items-center justify-center font-black text-[9px]"
                      style={{ background: lessonIdx === i ? "rgba(255,255,255,0.15)" : "rgba(28,28,30,0.08)", color: lessonIdx === i ? c.btnText : c.text }}>
                      {les.icon}
                    </span>
                    {isRTL ? les.title_tn : les.title_en}
                  </motion.button>
                ))}
                <div className="w-2 shrink-0" />
              </div>

              {/* Visual area */}
              <div
                className="rounded-2xl overflow-hidden"
                style={{
                  background: c.isDark ? "rgba(18,18,22,0.90)" : "rgba(250,250,255,0.88)",
                  border: `1px solid ${c.cardBorder}`,
                  height: 120,
                  padding: "8px 6px",
                }}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${lessonIdx}-${lineIdx}`}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.30 }}
                    className="w-full h-full"
                  >
                    <VisualScene visual={line.visual} c={c} />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Progress bar */}
              <div className="h-1 rounded-full overflow-hidden" style={{ background: c.section }}>
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: c.isDark ? "rgba(255,255,255,0.60)" : "rgba(28,28,30,0.72)" }}
                  animate={{ width: `${progress * 100}%` }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                />
              </div>

              {/* Script line text */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={`text-${lessonIdx}-${lineIdx}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.26 }}
                  className="rounded-2xl px-4 py-3.5"
                  style={{
                    background: c.isDark ? "rgba(255,255,255,0.05)" : "rgba(28,28,30,0.04)",
                    border: `1px solid ${c.sectionBorder}`,
                    minHeight: 60,
                  }}
                  dir={isRTL ? "rtl" : "ltr"}
                >
                  <p className="text-xs font-medium leading-relaxed" style={{ color: c.text }}>
                    {playing && (
                      <motion.span
                        className="inline-block w-1.5 h-1.5 rounded-full mr-2"
                        style={{ background: c.isDark ? "rgba(100,212,132,0.90)" : "rgba(28,124,53,0.80)", verticalAlign: "middle" }}
                        animate={{ opacity: [1, 0.3, 1] }}
                        transition={{ duration: 0.8, repeat: Infinity }}
                      />
                    )}
                    {isRTL ? line.text_tn : line.text_en}
                  </p>
                  <p className="text-[9px] mt-1.5 font-semibold" style={{ color: c.textSub }}>
                    {lineIdx + 1} / {lesson.lines.length}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <motion.button
                  onClick={handlePrev}
                  disabled={lineIdx === 0}
                  whileTap={{ scale: 0.90 }}
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-bold"
                  style={{
                    background: c.isDark ? "rgba(255,255,255,0.07)" : "rgba(28,28,30,0.055)",
                    color: lineIdx === 0 ? c.textMuted : c.text,
                    opacity: lineIdx === 0 ? 0.45 : 1,
                  }}
                >
                  {isRTL ? "›" : "‹"}
                </motion.button>

                <motion.button
                  onClick={handlePlay}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 500, damping: 28 }}
                  className="flex-1 h-10 rounded-2xl text-xs font-bold flex items-center justify-center gap-2"
                  style={{
                    background: playing ? "rgba(192,57,43,0.10)" : c.btn,
                    color: playing ? "#c0392b" : c.btnText,
                    border: playing ? "1px solid rgba(192,57,43,0.22)" : "none",
                    boxShadow: playing ? "none" : c.btnShadow,
                  }}
                >
                  {loading ? (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  ) : playing ? (
                    <>
                      <span className="font-black text-sm">||</span>
                      {isRTL ? "إيقاف" : "Pause"}
                    </>
                  ) : (
                    <>
                      <span className="font-black text-sm">▶</span>
                      {isRTL ? "تشغيل" : "Play"}
                    </>
                  )}
                </motion.button>

                <motion.button
                  onClick={handleNext}
                  disabled={lineIdx === lesson.lines.length - 1}
                  whileTap={{ scale: 0.90 }}
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-bold"
                  style={{
                    background: c.isDark ? "rgba(255,255,255,0.07)" : "rgba(28,28,30,0.055)",
                    color: lineIdx === lesson.lines.length - 1 ? c.textMuted : c.text,
                    opacity: lineIdx === lesson.lines.length - 1 ? 0.45 : 1,
                  }}
                >
                  {isRTL ? "‹" : "›"}
                </motion.button>
              </div>

              {/* TTS hint */}
              <p className="text-[9px] text-center font-medium pb-1" style={{ color: c.textMuted }}>
                {isRTL ? "يستخدم نظام النص إلى كلام في متصفحك" : "Uses your browser's text-to-speech engine"}
              </p>

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
