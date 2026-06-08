import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { callOpenRouter, type ChatMessage } from "../lib/openrouter.js";

const router: IRouter = Router();

function getSession(req: any): { userId: number | null } {
  const session = req.session as any;
  return { userId: session?.userId ?? null };
}

const FALLBACK_PLACEMENT_QUESTIONS = [
  {
    id: "p1", level: "beginner",
    question: "ما هو معنى 'رافعة مالية 1:100'؟",
    optionA: "تكسب 100 دولار لكل دولار تستثمره",
    optionB: "يمكنك التداول بـ100 ضعف رأس مالك",
    optionC: "تحتاج 100 دولار لفتح أي صفقة",
    correctOption: "b",
    explanation: "الرافعة 1:100 تعني أنه بـ$100 يمكنك التحكم في صفقة بقيمة $10,000. هذا يضخم الأرباح والخسائر بنفس القدر.",
  },
  {
    id: "p2", level: "beginner",
    question: "ما هو وقف الخسارة (Stop Loss)؟",
    optionA: "حد أقصى للربح في الصفقة",
    optionB: "أمر يغلق الصفقة تلقائياً عند خسارة محددة",
    optionC: "رسوم التداول اليومية",
    correctOption: "b",
    explanation: "Stop Loss هو أداة الحماية الأساسية. يحدد الحد الأقصى للخسارة المقبولة في الصفقة ويغلقها تلقائياً دون تدخل عاطفي.",
  },
  {
    id: "p3", level: "beginner",
    question: "ما هو الـ Spread في التداول؟",
    optionA: "الفرق بين سعر الشراء (Ask) وسعر البيع (Bid)",
    optionB: "حجم الصفقة بالأوراق المالية",
    optionC: "مدة إغلاق الصفقة",
    correctOption: "a",
    explanation: "الـ Spread هو تكلفة التداول الخفية. مثلاً إذا كان EUR/USD: Bid=1.0850 و Ask=1.0852 → الـ Spread = 2 pips.",
  },
  {
    id: "p4", level: "intermediate",
    question: "مؤشر RSI = 78. ماذا يعني هذا؟",
    optionA: "السوق في تشبع شرائي — ممكن يبدأ في الهبوط",
    optionB: "السوق في تشبع بيعي — ممكن يرتفع",
    optionC: "السوق في منطقة محايدة",
    correctOption: "a",
    explanation: "RSI فوق 70 = تشبع شرائي (Overbought). يعني السوق ارتفع بشكل مبالغ فيه وممكن يبدأ في التصحيح.",
  },
  {
    id: "p5", level: "intermediate",
    question: "السعر في اتجاه صاعد ووصل لمقاومة تاريخية قوية. ما أفضل قرار؟",
    optionA: "شراء فوري لأن الاتجاه صاعد",
    optionB: "انتظر كسر المقاومة مع حجم تداول مرتفع قبل الدخول",
    optionC: "بيع فوري لأن المقاومة قوية",
    correctOption: "b",
    explanation: "المقاومة يمكن أن تكسر أو ترتد. الصبر وانتظار تأكيد الكسر مع حجم عالي يعطيك إشارة أقوى ويقلل المخاطر.",
  },
  {
    id: "p6", level: "intermediate",
    question: "رأس مالك $500 ورافعة 1:50. تحرك السعر +1%. كم ربحك؟",
    optionA: "5$",
    optionB: "25$",
    optionC: "250$",
    correctOption: "c",
    explanation: "التعرض = $500 × 50 = $25,000. الربح = $25,000 × 1% = $250. هذا يوضح قوة الرافعة وخطرها في نفس الوقت.",
  },
  {
    id: "p7", level: "intermediate",
    question: "ما هي نسبة Risk/Reward المثالية للمتداول الاحترافي؟",
    optionA: "1:1 — متساوية",
    optionB: "1:2 على الأقل — الربح ضعف المخاطرة",
    optionC: "2:1 — المخاطرة أكبر من الربح",
    correctOption: "b",
    explanation: "R:R 1:2 يعني مقابل كل $1 تخاطر به، تستهدف $2 ربحاً. هذا يجعلك رابحاً حتى لو أصبت في 40% فقط من صفقاتك.",
  },
  {
    id: "p8", level: "advanced",
    question: "في اتجاه صاعد قوي، السعر تراجع 40% ثم عاد للارتفاع. ماذا يسمى هذا؟",
    optionA: "انعكاس نهائي للاتجاه — يجب البيع فوراً",
    optionB: "Pullback — تصحيح مؤقت داخل الاتجاه وهو فرصة شراء",
    optionC: "إشارة بيع قوية جداً",
    correctOption: "b",
    explanation: "Pullback هو تراجع مؤقت طبيعي في الاتجاه الصاعد. المحترفون ينتظرون هذه اللحظة للشراء بسعر أفضل مع احتمالية أعلى.",
  },
  {
    id: "p9", level: "advanced",
    question: "السعر في اتجاه صاعد ووصل لمستوى Fibonacci 61.8%. ماذا يتوقع المتداول المتمرس؟",
    optionA: "استمرار الهبوط بقوة لأن الاتجاه تغير",
    optionB: "ارتداد صعودي محتمل — هذا مستوى دعم ذهبي",
    optionC: "مستوى Fibonacci ليس له أهمية",
    correctOption: "b",
    explanation: "مستوى 61.8% هو 'المستوى الذهبي' في Fibonacci. في الاتجاهات القوية، يكون دعماً مهماً حيث يدخل كثير من المحترفين.",
  },
  {
    id: "p10", level: "advanced",
    question: "صفقتك حققت 75% من هدفك والسعر وصل لمقاومة قوية. ما الأذكى؟",
    optionA: "أغلق الصفقة بالكامل فوراً لتأمين الربح",
    optionB: "أغلق 50-60% من الصفقة وحرك Stop Loss للدخول لتأمين الباقي",
    optionC: "لا تفعل شيئاً وانتظر الهدف الكامل",
    correctOption: "b",
    explanation: "إدارة الصفقة المفتوحة: إغلاق جزء يؤمن ربحاً مضموناً، وتحريك Stop Loss للدخول يلغي المخاطرة للباقي.",
  },
];

async function tryGenerateAIQuestions(): Promise<typeof FALLBACK_PLACEMENT_QUESTIONS | null> {
  const prompt = `أنشئ 10 أسئلة تقييمية لمستوى المتداول المبتدئ في التداول. الأسئلة بالدارجة التونسية.

3 أسئلة للمستوى المبتدئ (مفاهيم أساسية)
4 أسئلة للمستوى المتوسط (استراتيجيات وتحليل)
3 أسئلة للمستوى المتقدم (إدارة متقدمة وأنماط)

JSON مصفوفة فقط بدون أي نص خارجها:
[{"id":"q1","level":"beginner","question":"...","optionA":"...","optionB":"...","optionC":"...","correctOption":"a أو b أو c","explanation":"..."}]`;

  const messages: ChatMessage[] = [
    { role: "system", content: "أنت مدرّب تداول تونسي متخصص في التقييم التعليمي. تنشئ أسئلة واقعية وعملية." },
    { role: "user", content: prompt },
  ];

  console.log("[OpenRouter] Generating placement questions");

  const raw = await callOpenRouter(messages, { maxTokens: 4096, temperature: 0.7 });
  if (!raw) return null;

  try {
    const clean = raw.replace(/```json\n?|\n?```/g, "").trim();
    const arr = JSON.parse(clean);
    if (Array.isArray(arr) && arr.length >= 10) {
      console.log(`[OpenRouter] Placement questions generated — count=${arr.length}`);
      return arr.slice(0, 10);
    }
    return null;
  } catch (err) {
    console.error("[OpenRouter] Failed to parse placement questions:", err);
    return null;
  }
}

router.post("/placement/generate", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const ai = await tryGenerateAIQuestions();
  const questions = ai ?? FALLBACK_PLACEMENT_QUESTIONS;
  if (!ai) console.warn("[OpenRouter] Using fallback placement questions");

  res.json({ questions, total: questions.length });
});

router.post("/placement/evaluate", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { answers } = req.body as { answers: Record<string, string> };
  if (!answers || typeof answers !== "object") {
    res.status(400).json({ error: "Answers required" });
    return;
  }

  const questions = FALLBACK_PLACEMENT_QUESTIONS;
  let correctTotal = 0;
  let correctBeginner = 0, totalBeginner = 0;
  let correctIntermediate = 0, totalIntermediate = 0;
  let correctAdvanced = 0, totalAdvanced = 0;

  for (const q of questions) {
    const userAnswer = answers[q.id];
    const isCorrect = userAnswer === q.correctOption;
    if (isCorrect) correctTotal++;
    if (q.level === "beginner") { totalBeginner++; if (isCorrect) correctBeginner++; }
    else if (q.level === "intermediate") { totalIntermediate++; if (isCorrect) correctIntermediate++; }
    else if (q.level === "advanced") { totalAdvanced++; if (isCorrect) correctAdvanced++; }
  }

  const total = questions.length;
  const pct = correctTotal / total;

  let level: string;
  let feedback: string;

  if (pct >= 0.8) {
    level = "advanced";
    feedback = "أداء ممتاز! أنت في المستوى المتقدم. سنركز على استراتيجيات التحسين وإدارة المخاطر المتقدمة.";
  } else if (pct >= 0.5) {
    level = "intermediate";
    feedback = "أداء جيد! أنت في المستوى المتوسط. سنعمل على تعميق فهمك للاستراتيجيات والتحليل.";
  } else {
    level = "beginner";
    feedback = "مرحباً بك! أنت في المستوى المبتدئ. سنبني أساسك من الصفر بشكل صحيح ومتدرج.";
  }

  await db.update(usersTable).set({ level, onboardingCompleted: true }).where(eq(usersTable.id, userId));

  res.json({
    level,
    score: correctTotal,
    total,
    percentage: Math.round(pct * 100),
    feedback,
    breakdown: {
      beginner: { correct: correctBeginner, total: totalBeginner },
      intermediate: { correct: correctIntermediate, total: totalIntermediate },
      advanced: { correct: correctAdvanced, total: totalAdvanced },
    },
  });
});

export default router;
