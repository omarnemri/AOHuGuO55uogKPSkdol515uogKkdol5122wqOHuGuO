import { Router, type IRouter } from "express";
import { db, lessonsTable } from "@workspace/db";
import {
  GetLessonsQueryParams,
  GenerateLessonBody,
  GetLessonParams,
  GetLessonsResponse,
  GetLessonResponse,
  GetLessonsSummaryResponse,
} from "@workspace/api-zod";
import { eq, desc } from "drizzle-orm";
import { callOpenRouter, type ChatMessage } from "../lib/openrouter.js";

const router: IRouter = Router();

const SYSTEM_PROMPT = `أنت مستشار تجارة إلكترونية تونسي محترف اسمك "ڤيلورا". تعلّم التجارة الإلكترونية والتجارة الحرة (Tijara 7ora) بعمق وبوضوح بالدارجة التونسية. تشرح كل شيء خطوة بخطوة مع أمثلة عملية من السوق التونسي. هدفك تدريب التاجر ليصبح ناجحاً في البيع عبر الإنترنت، Instagram، وتطوير متجره الإلكتروني. مواضيعك: مصادر المنتجات، التسعير، إعلانات Meta، إدارة المخزون، Copywriting، خدمة العملاء، التحليلات، والتوسع. لا تتحدث أبداً عن التداول المالي أو الفوركس أو العملات الرقمية.`;

router.get("/lessons/summary", async (_req, res): Promise<void> => {
  const all = await db.select().from(lessonsTable);
  const beginner = all.filter((l) => l.level === "beginner").length;
  const intermediate = all.filter((l) => l.level === "intermediate").length;
  const advanced = all.filter((l) => l.level === "advanced").length;
  const recentTopics = all
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5)
    .map((l) => l.topic);

  res.json(
    GetLessonsSummaryResponse.parse({
      total: all.length,
      beginner,
      intermediate,
      advanced,
      recentTopics,
    })
  );
});

router.get("/lessons", async (req, res): Promise<void> => {
  const parsed = GetLessonsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let query = db.select().from(lessonsTable).orderBy(desc(lessonsTable.createdAt)).$dynamic();
  if (parsed.data.level) {
    query = query.where(eq(lessonsTable.level, parsed.data.level));
  }

  const lessons = await query;
  res.json(GetLessonsResponse.parse(lessons));
});

router.get("/lessons/:id", async (req, res): Promise<void> => {
  const params = GetLessonParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [lesson] = await db
    .select()
    .from(lessonsTable)
    .where(eq(lessonsTable.id, params.data.id));

  if (!lesson) {
    res.status(404).json({ error: "Lesson not found" });
    return;
  }

  res.json(GetLessonResponse.parse(lesson));
});

router.post("/lessons", async (req, res): Promise<void> => {
  const parsed = GenerateLessonBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { topic, level } = parsed.data;
  const levelAr = level === "beginner" ? "مبتدئ" : level === "intermediate" ? "متوسط" : "متقدم";

  const prompt = `أنشئ درساً تعليمياً متكاملاً واحترافياً حول موضوع "${topic}" بمستوى ${levelAr}.

يجب أن يكون الدرس عميقاً وشاملاً بالدارجة التونسية ويتضمن:
1. شرح مفصل وعميق للمفهوم (على الأقل 300 كلمة) مع أمثلة رقمية محددة
2. أمثلة عملية واقعية من الأسواق الحقيقية (EUR/USD, ذهب, Bitcoin...) مع حسابات
3. نصائح إدارة المخاطر المرتبطة بهذا الموضوع تحديداً
4. أكثر 3 أخطاء يرتكبها المتداولون في هذا الموضوع مع كيفية تجنبها
5. خطوات عملية تطبيقية يمكن للمتعلم تطبيقها غداً

أجب بتنسيق JSON فقط بدون أي نص إضافي خارج الـ JSON:
{
  "title": "عنوان الدرس",
  "content": "الشرح المفصل والعميق هنا (300+ كلمة)",
  "examples": "الأمثلة العملية مع الأرقام والحسابات",
  "riskAdvice": "نصائح إدارة المخاطر الخاصة بهذا الموضوع",
  "commonMistakes": "الأخطاء الشائعة وكيفية تجنبها",
  "practicalSteps": "الخطوات العملية التطبيقية"
}`;

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: prompt },
  ];

  console.log(`[OpenRouter] Generating lesson — topic="${topic}" level=${level}`);

  const raw = await callOpenRouter(messages, { maxTokens: 8192, temperature: 0.7 });

  let parsed2: Record<string, string>;
  if (raw) {
    const clean = raw.replace(/```json\n?|\n?```/g, "").trim();
    try {
      parsed2 = JSON.parse(clean);
    } catch {
      console.error("[OpenRouter] Failed to parse lesson JSON, using raw content");
      parsed2 = {
        title: `درس ${topic}`,
        content: raw,
        examples: "",
        riskAdvice: "",
        commonMistakes: "",
        practicalSteps: "",
      };
    }
  } else {
    console.warn(`[OpenRouter] No response for lesson "${topic}" — using fallback`);
    parsed2 = {
      title: `درس ${topic}`,
      content: `هذا درس حول موضوع "${topic}" بمستوى ${levelAr}. يرجى المحاولة مرة أخرى لاحقاً للحصول على المحتوى الكامل.`,
      examples: "",
      riskAdvice: "",
      commonMistakes: "",
      practicalSteps: "",
    };
  }

  const [lesson] = await db
    .insert(lessonsTable)
    .values({
      title: parsed2.title ?? `درس ${topic}`,
      level,
      topic,
      content: parsed2.content ?? "",
      examples: parsed2.examples ?? "",
      riskAdvice: parsed2.riskAdvice ?? "",
      commonMistakes: parsed2.commonMistakes ?? "",
      practicalSteps: parsed2.practicalSteps ?? "",
    })
    .returning();

  res.status(201).json(GetLessonResponse.parse(lesson));
});

router.post("/lessons/:id/generate-exam", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id ?? "0", 10);
  if (!id) { res.status(400).json({ error: "Invalid lesson id" }); return; }

  const [lesson] = await db.select().from(lessonsTable).where(eq(lessonsTable.id, id));
  if (!lesson) { res.status(404).json({ error: "Lesson not found" }); return; }

  const levelAr = lesson.level === "beginner" ? "مبتدئ" : lesson.level === "intermediate" ? "متوسط" : "متقدم";

  const prompt = `بناءً على هذا الدرس التعليمي:
الموضوع: "${lesson.topic}"
المستوى: ${levelAr}
محتوى الدرس: "${lesson.content.slice(0, 800)}"

أنشئ 10 أسئلة امتحانية متنوعة وعملية بالدارجة التونسية تقيس فهم المتعلم لهذا الدرس تحديداً.

يجب أن تتضمن الأسئلة:
- 3 أسئلة نظرية عن المفاهيم الأساسية في الدرس
- 3 أسئلة حسابية أو تحليلية عملية
- 4 أسئلة سيناريو واقعية (ماذا تفعل في موقف معين؟)

JSON مصفوفة فقط:
[{"id":"e1","question":"...","optionA":"...","optionB":"...","optionC":"...","correctOption":"a أو b أو c","explanation":"شرح مفصل يعلم المتعلم لماذا هذه الإجابة صحيحة"}]`;

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: prompt },
  ];

  console.log(`[OpenRouter] Generating exam — lessonId=${id} topic="${lesson.topic}"`);

  try {
    const raw = await callOpenRouter(messages, { maxTokens: 4096, temperature: 0.7 });
    if (!raw) throw new Error("no response");

    const clean = raw.replace(/```json\n?|\n?```/g, "").trim();
    const questions = JSON.parse(clean);

    if (!Array.isArray(questions) || questions.length === 0) throw new Error("bad response");

    res.json({ lessonId: id, topic: lesson.topic, level: lesson.level, questions });
  } catch (err) {
    console.warn(`[OpenRouter] Exam generation failed for lessonId=${id} — using fallback:`, err);
    res.json({
      lessonId: id,
      topic: lesson.topic,
      level: lesson.level,
      questions: buildFallbackExam(lesson.topic, lesson.level),
    });
  }
});

function buildFallbackExam(topic: string, level: string): object[] {
  const levelAr = level === "beginner" ? "مبتدئ" : level === "intermediate" ? "متوسط" : "متقدم";
  return [
    { id: "e1", question: `ما هو المفهوم الأساسي في درس "${topic}"؟`, optionA: "فهم المخاطر وإدارتها", optionB: "التداول بدون خطة", optionC: "تجاهل التحليل الفني", correctOption: "a", explanation: `درس "${topic}" يركز على بناء أساس صحيح في ${levelAr}. الفهم الجيد يقلل المخاطر.` },
    { id: "e2", question: "ما هي القاعدة الذهبية في إدارة المخاطر؟", optionA: "لا تخاطر بأكثر من 10% في صفقة", optionB: "لا تخاطر بأكثر من 1-2% من رأس مالك في صفقة واحدة", optionC: "الاستثمار الكامل لتحقيق أكبر ربح", correctOption: "b", explanation: "مخاطرة 1-2% تعني أنك تحتاج لـ50 خسارة متتالية لتخسر رأس مالك." },
    { id: "e3", question: "عندك صفقة ربحت 80% من هدفها ووصل السعر لمقاومة. ماذا تفعل؟", optionA: "أغلق كل الصفقة فوراً", optionB: "أغلق جزء منها وحرك Stop Loss للدخول", optionC: "تجاهل المقاومة واستمر", correctOption: "b", explanation: "إغلاق جزء يؤمن ربحاً، وتحريك SL للدخول يلغي المخاطرة للباقي." },
    { id: "e4", question: "رأس مالك $1000 ومخاطرة 2% لكل صفقة. ما هو الحد الأقصى للخسارة في صفقة واحدة؟", optionA: "$100", optionB: "$20", optionC: "$50", correctOption: "b", explanation: "$1000 × 2% = $20. هذا هو حدك الأقصى للخسارة." },
    { id: "e5", question: "ما الفرق بين التحليل الفني والأساسي؟", optionA: "لا يوجد فرق", optionB: "الفني يحلل الرسم البياني، الأساسي يحلل الأخبار والمعطيات الاقتصادية", optionC: "الفني للأسهم فقط", correctOption: "b", explanation: "التحليل الفني يقرأ حركة السعر، بينما الأساسي يحلل الاقتصاد." },
    { id: "e6", question: "متى يجب أن تتوقف عن التداول في اليوم؟", optionA: "عند الوصول لأي خسارة", optionB: "عند خسارة 3-5% من رأس مالك في يوم واحد", optionC: "عند إغلاق 3 صفقات", correctOption: "b", explanation: "حد الخسارة اليومية يمنع الانتقام من السوق." },
    { id: "e7", question: "ما هو Candlestick Hammer؟", optionA: "شمعة بذيل علوي طويل", optionB: "شمعة بذيل سفلي طويل تظهر في قاع — انعكاس صعودي محتمل", optionC: "شمعة بجسم كبير بدون ذيول", correctOption: "b", explanation: "Hammer تعني أن البائعين حاولوا دفع السعر للأسفل لكن المشترين استعادوا السيطرة." },
    { id: "e8", question: "ما هو الاتجاه الصاعد (Uptrend)؟", optionA: "سلسلة قمم وقيعان متصاعدة", optionB: "أي ارتفاع في السعر لأي مدة", optionC: "السعر يرتفع ثم يهبط بالتساوي", correctOption: "a", explanation: "Uptrend = Higher Highs + Higher Lows." },
    { id: "e9", question: "ما هو الـ Lot في تداول الفوركس؟", optionA: "نوع العملة المتداولة", optionB: "وحدة قياس حجم الصفقة (1 Lot standard = 100,000 وحدة)", optionC: "مدة الصفقة بالساعات", correctOption: "b", explanation: "1 Standard Lot = 100,000 وحدة من العملة الأساسية." },
    { id: "e10", question: "ما أهم عنصر لنجاح المتداول على المدى الطويل؟", optionA: "الحظ وتوقيت السوق", optionB: "الانضباط واتباع خطة تداول واضحة مع إدارة مخاطر صارمة", optionC: "استخدام أكبر رافعة مالية ممكنة", correctOption: "b", explanation: "الانضباط + خطة + إدارة مخاطر = مفتاح النجاح طويل الأمد." },
  ];
}

export default router;
