import { Router, type IRouter } from "express";
import { db, lessonsTable } from "@workspace/db";
import { callOpenRouter, type ChatMessage } from "../lib/openrouter.js";

const router: IRouter = Router();

const CURRICULUM: { topic: string; level: "beginner" | "intermediate" | "advanced"; order: number }[] = [
  { topic: "ما هو التداول؟ مقدمة للمبتدئين", level: "beginner", order: 1 },
  { topic: "كيف تقرأ الرسم البياني للأسعار", level: "beginner", order: 2 },
  { topic: "أنواع الأوامر في السوق: Market, Limit, Stop", level: "beginner", order: 3 },
  { topic: "مفهوم العرض والطلب في الأسواق المالية", level: "beginner", order: 4 },
  { topic: "التحليل الفني: قراءة الشمعدانات اليابانية", level: "intermediate", order: 5 },
  { topic: "مستويات الدعم والمقاومة", level: "intermediate", order: 6 },
  { topic: "المتوسطات المتحركة وكيفية استخدامها", level: "intermediate", order: 7 },
  { topic: "مؤشر RSI وكيفية قراءة التشبع الشرائي والبيعي", level: "intermediate", order: 8 },
  { topic: "إدارة رأس المال: لا تخاطر بأكثر من 2%", level: "intermediate", order: 9 },
  { topic: "وضع Stop Loss و Take Profit بشكل صحيح", level: "intermediate", order: 10 },
  { topic: "علم النفس في التداول: كيف تتحكم في العواطف", level: "advanced", order: 11 },
  { topic: "الانضباط والصبر: أساس المتداول الناجح", level: "advanced", order: 12 },
  { topic: "استراتيجية Breakout: التداول عند كسر المستويات", level: "advanced", order: 13 },
  { topic: "استراتيجية التداول مع الاتجاه العام (Trend Following)", level: "advanced", order: 14 },
  { topic: "كيف تبني خطة تداول متكاملة", level: "advanced", order: 15 },
];

const SYSTEM_PROMPT = `أنت مدرّب تداول تونسي محترف. تعلّم التداول بعمق وبوضوح بالدارجة التونسية. تشرح كل شيء خطوة بخطوة مع أمثلة وتحليلات السوق الحقيقية. هدفك تدريب المتعلم ليصبح متداولاً ناجحاً.`;

async function generateLessonContent(topic: string, level: string): Promise<Record<string, string>> {
  const levelAr = level === "beginner" ? "مبتدئ" : level === "intermediate" ? "متوسط" : "متقدم";
  const prompt = `أنشئ درساً تعليمياً متكاملاً حول موضوع "${topic}" بمستوى ${levelAr}.

يجب أن يتضمن الدرس بالدارجة التونسية:
1. عنوان الدرس
2. شرح مفصل وعميق للمفهوم (على الأقل 200 كلمة)
3. أمثلة عملية من السوق الحقيقي
4. نصائح إدارة المخاطر
5. الأخطاء الشائعة التي يرتكبها المتداولون
6. خطوات تطبيقية عملية

أجب بتنسيق JSON فقط بدون أي نص إضافي:
{
  "title": "عنوان الدرس",
  "content": "الشرح المفصل هنا",
  "examples": "الأمثلة العملية هنا",
  "riskAdvice": "نصائح إدارة المخاطر هنا",
  "commonMistakes": "الأخطاء الشائعة هنا",
  "practicalSteps": "الخطوات العملية هنا"
}`;

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: prompt },
  ];

  console.log(`[OpenRouter] Generating curriculum lesson — topic="${topic}" level=${level}`);

  const raw = await callOpenRouter(messages, { maxTokens: 4096, temperature: 0.7 });
  if (!raw) {
    console.warn(`[OpenRouter] No response for curriculum lesson "${topic}"`);
    return { title: topic, content: "", examples: "", riskAdvice: "", commonMistakes: "", practicalSteps: "" };
  }

  const clean = raw.replace(/```json\n?|\n?```/g, "").trim();
  try {
    return JSON.parse(clean);
  } catch {
    console.error(`[OpenRouter] Failed to parse lesson JSON for "${topic}"`);
    return { title: topic, content: raw, examples: "", riskAdvice: "", commonMistakes: "", practicalSteps: "" };
  }
}

router.post("/lessons/init-curriculum", async (_req, res): Promise<void> => {
  const existing = await db.select().from(lessonsTable);
  const existingTopics = new Set(existing.map((l) => l.topic));

  const toGenerate = CURRICULUM.filter((c) => !existingTopics.has(c.topic));

  if (toGenerate.length === 0) {
    res.json({ generated: 0, total: existing.length, message: "Curriculum already complete" });
    return;
  }

  res.json({
    generating: toGenerate.length,
    total: existing.length + toGenerate.length,
    message: "Curriculum generation started in background",
  });

  (async () => {
    for (const item of toGenerate) {
      try {
        const content = await generateLessonContent(item.topic, item.level);
        await db.insert(lessonsTable).values({
          title: content.title ?? item.topic,
          level: item.level,
          topic: item.topic,
          content: content.content ?? "",
          examples: content.examples ?? "",
          riskAdvice: content.riskAdvice ?? "",
          commonMistakes: content.commonMistakes ?? "",
          practicalSteps: content.practicalSteps ?? "",
        });
        console.log(`[OpenRouter] Curriculum lesson saved — "${item.topic}"`);
      } catch (err) {
        console.error(`[OpenRouter] Failed to generate curriculum lesson for "${item.topic}":`, err);
      }
    }
  })();
});

export default router;
