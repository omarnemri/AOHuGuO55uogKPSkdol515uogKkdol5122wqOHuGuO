import { Router, type IRouter } from "express";
import { db, questionsTable, questionAnswersTable, usersTable } from "@workspace/db";
import { eq, desc, count, and } from "drizzle-orm";
import { FALLBACK_QUESTIONS } from "../fallback-questions.js";
import { callOpenRouter, type ChatMessage } from "../lib/openrouter.js";

const router: IRouter = Router();

function getSession(req: any): { userId: number | null } {
  const session = req.session as any;
  return { userId: session?.userId ?? null };
}

async function generateQuestionBatch(
  batchNumber: number,
  startIndex: number,
  batchCount: number,
  types: string[],
  level: string
): Promise<any[]> {
  const typeDescriptions: Record<string, string> = {
    scenario: "سيناريو تداول حقيقي في السوق",
    market_decision: "قرار في لحظة معينة في السوق",
    risk: "موقف إدارة مخاطر",
    chart: "تفسير رسم بياني أو مؤشر",
    profit_loss: "حساب ربح أو خسارة مع رافعة مالية",
  };
  const typeList = types.map((t) => `- نوع "${t}": ${typeDescriptions[t] ?? t}`).join("\n");
  const levelAr = level === "beginner" ? "مبتدئ" : level === "intermediate" ? "متوسط" : "متقدم";

  const prompt = `أنشئ ${batchCount} سؤالاً تعليمياً في التداول بمستوى ${levelAr}. الأسئلة من هذه الأنواع:\n${typeList}\n\nيجب أن تكون الأسئلة مكتوبة بالدارجة التونسية، مختلفة، عملية وواقعية.\n\nأجب بـ JSON مصفوفة فقط، كل عنصر:\n{"type":"...","question":"...","optionA":"...","optionB":"...","optionC":"...","correctOption":"a أو b أو c","explanation":"..."}`;

  const messages: ChatMessage[] = [
    { role: "system", content: "أنت مدرّب تداول تونسي متخصص. تنشئ أسئلة تعليمية في التداول بالدارجة التونسية." },
    { role: "user", content: prompt },
  ];

  console.log(`[OpenRouter] Generating question batch — batch=${batchNumber} count=${batchCount} level=${level}`);

  const raw = await callOpenRouter(messages, { maxTokens: 4096, temperature: 0.7 });
  if (!raw) {
    console.warn(`[OpenRouter] No response for question batch — batch=${batchNumber} level=${level}`);
    return [];
  }

  const clean = raw.replace(/```json\n?|\n?```/g, "").trim();
  try {
    const arr = JSON.parse(clean);
    const result = Array.isArray(arr) ? arr : [];
    console.log(`[OpenRouter] Question batch generated — count=${result.length}`);
    return result;
  } catch (err) {
    console.error("[OpenRouter] Failed to parse question batch JSON:", err);
    return [];
  }
}

function getFallbackBatch(): any[] {
  const shuffled = [...FALLBACK_QUESTIONS].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 50);
}

async function computeAndSaveLevel(userId: number): Promise<string> {
  const answers = await db
    .select()
    .from(questionAnswersTable)
    .where(eq(questionAnswersTable.userId, userId));

  if (answers.length < 5) return "beginner";

  const correct = answers.filter((a) => a.isCorrect).length;
  const pct = correct / answers.length;

  let level = "beginner";
  if (pct >= 0.75 && answers.length >= 15) level = "advanced";
  else if (pct >= 0.55 && answers.length >= 8) level = "intermediate";
  else if (pct < 0.35 && answers.length >= 10) level = "beginner";

  await db.update(usersTable).set({ level }).where(eq(usersTable.id, userId));
  return level;
}

async function insertQuestionsFromBatches(userId: number, batchNumber: number): Promise<void> {
  const batches = [
    { count: 10, types: ["scenario", "market_decision"], level: "beginner" },
    { count: 10, types: ["risk", "market_decision"], level: "beginner" },
    { count: 10, types: ["scenario", "chart"], level: "intermediate" },
    { count: 10, types: ["risk", "profit_loss"], level: "intermediate" },
    { count: 10, types: ["profit_loss", "scenario", "chart"], level: "advanced" },
  ];

  let orderIndex = 0;
  let aiSuccess = false;

  for (const batch of batches) {
    try {
      const questions = await generateQuestionBatch(batchNumber, orderIndex, batch.count, batch.types, batch.level);
      if (questions.length > 0) {
        aiSuccess = true;
        for (const q of questions) {
          if (!q.question || !q.optionA || !q.optionB || !q.optionC || !q.correctOption) continue;
          await db.insert(questionsTable).values({
            userId,
            batchNumber,
            orderIndex: orderIndex++,
            type: q.type ?? batch.types[0],
            level: batch.level,
            question: q.question,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            correctOption: (q.correctOption ?? "a").toLowerCase().replace(/[^abc]/g, "a"),
            explanation: q.explanation ?? "",
          });
        }
      }
    } catch (err) {
      console.error(`[OpenRouter] Question batch insert error — level=${batch.level}:`, err);
    }
  }

  if (!aiSuccess) {
    console.warn("[OpenRouter] AI unavailable for questions — using fallback batch");
    const fallback = getFallbackBatch();
    for (const q of fallback) {
      await db.insert(questionsTable).values({
        userId,
        batchNumber,
        orderIndex: orderIndex++,
        type: q.type,
        level: q.level,
        question: q.question,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        correctOption: q.correctOption,
        explanation: q.explanation,
      });
    }
  }
}

router.post("/questions/init-batch", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const existing = await db
    .select({ cnt: count() })
    .from(questionsTable)
    .where(eq(questionsTable.userId, userId));
  const existingCount = Number(existing[0]?.cnt ?? 0);

  if (existingCount >= 50) {
    res.json({ generating: 0, total: existingCount, message: "Questions already initialized" });
    return;
  }

  const latestBatch = await db
    .select({ batchNumber: questionsTable.batchNumber })
    .from(questionsTable)
    .where(eq(questionsTable.userId, userId))
    .orderBy(desc(questionsTable.batchNumber))
    .limit(1);

  const batchNumber = (latestBatch[0]?.batchNumber ?? 0) + 1;

  res.json({ generating: 50, message: "Question batch generation started", batchNumber });

  insertQuestionsFromBatches(userId, batchNumber).catch((err) => {
    console.error("[OpenRouter] insertQuestionsFromBatches error:", err);
  });
});

router.get("/questions", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const questions = await db
    .select()
    .from(questionsTable)
    .where(eq(questionsTable.userId, userId))
    .orderBy(questionsTable.orderIndex);

  const answers = await db
    .select()
    .from(questionAnswersTable)
    .where(eq(questionAnswersTable.userId, userId));

  const answeredMap = new Map(answers.map((a) => [a.questionId, a]));

  const result = questions.map((q) => {
    const ans = answeredMap.get(q.id);
    return {
      ...q,
      answered: !!ans,
      userAnswer: ans?.userAnswer ?? null,
      isCorrect: ans?.isCorrect ?? null,
    };
  });

  res.json(result);
});

router.get("/questions/answered", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const answers = await db
    .select()
    .from(questionAnswersTable)
    .where(eq(questionAnswersTable.userId, userId))
    .orderBy(desc(questionAnswersTable.answeredAt));

  res.json(answers);
});

router.post("/questions/:id/answer", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const id = parseInt(req.params.id ?? "0", 10);
  const { answer } = req.body ?? {};

  if (!id || !answer || !["a", "b", "c"].includes(answer)) {
    res.status(400).json({ error: "Invalid question id or answer" });
    return;
  }

  const [question] = await db
    .select()
    .from(questionsTable)
    .where(and(eq(questionsTable.id, id), eq(questionsTable.userId, userId)));

  if (!question) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  const existing = await db
    .select()
    .from(questionAnswersTable)
    .where(and(eq(questionAnswersTable.questionId, id), eq(questionAnswersTable.userId, userId)));

  if (existing.length > 0) {
    res.json({
      isCorrect: existing[0]!.isCorrect,
      correctOption: question.correctOption,
      explanation: question.explanation,
      alreadyAnswered: true,
    });
    return;
  }

  const isCorrect = answer === question.correctOption;
  await db.insert(questionAnswersTable).values({ userId, questionId: id, userAnswer: answer, isCorrect });

  const level = await computeAndSaveLevel(userId);

  const allAnswered = await db
    .select({ cnt: count() })
    .from(questionAnswersTable)
    .where(eq(questionAnswersTable.userId, userId));
  const totalAnswered = Number(allAnswered[0]?.cnt ?? 0);

  const totalQuestions = await db
    .select({ cnt: count() })
    .from(questionsTable)
    .where(eq(questionsTable.userId, userId));
  const total = Number(totalQuestions[0]?.cnt ?? 0);

  if (totalAnswered >= total && total >= 50) {
    const newBatchNumber = Date.now();
    await db.delete(questionAnswersTable).where(eq(questionAnswersTable.userId, userId));
    await db.delete(questionsTable).where(eq(questionsTable.userId, userId));
    insertQuestionsFromBatches(userId, newBatchNumber).catch((err) => {
      console.error("[OpenRouter] Refresh batch error:", err);
    });
  }

  res.json({ isCorrect, correctOption: question.correctOption, explanation: question.explanation, alreadyAnswered: false, level });
});

export default router;
