import { Router, type IRouter } from "express";
import { db, lessonProgressTable, simulationProgressTable, questionAnswersTable, usersTable, questionsTable } from "@workspace/db";
import {
  MarkLessonCompleteParams,
  MarkLessonCompleteBody,
  MarkLessonCompleteResponse,
  GetProgressResponse,
} from "@workspace/api-zod";
import { eq, desc } from "drizzle-orm";

const router: IRouter = Router();

function getSession(req: any): { userId: number | null } {
  const session = req.session as any;
  return { userId: session?.userId ?? null };
}

router.get("/progress", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const lessonProgress = await db
    .select()
    .from(lessonProgressTable)
    .where(eq(lessonProgressTable.userId, userId))
    .orderBy(desc(lessonProgressTable.completedAt));

  const simProgress = await db
    .select()
    .from(simulationProgressTable)
    .where(eq(simulationProgressTable.userId, userId))
    .orderBy(desc(simulationProgressTable.playedAt));

  const answers = await db
    .select()
    .from(questionAnswersTable)
    .where(eq(questionAnswersTable.userId, userId));

  const [userRow] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  const level = userRow?.level ?? "beginner";
  const onboardingCompleted = userRow?.onboardingCompleted ?? false;

  const totalLessonsCompleted = lessonProgress.length;
  const totalSimulationsPlayed = simProgress.length;
  const correctSimulationAnswers = simProgress.filter((s) => s.isCorrect === "true").length;
  const completedLessonIds = lessonProgress.map((p) => p.lessonId);

  const lastActivity =
    lessonProgress[0]?.completedAt ?? simProgress[0]?.playedAt ?? null;

  const totalAnswered = answers.length;
  const correctAnswers = answers.filter((a) => a.isCorrect).length;
  const streak = Math.min(totalLessonsCompleted, 7);

  res.json({
    totalLessonsCompleted,
    totalSimulationsPlayed,
    correctSimulationAnswers,
    currentStreak: streak,
    lastActivityAt: lastActivity ? lastActivity.toISOString() : null,
    completedLessonIds,
    level,
    onboardingCompleted,
  });
});

router.get("/progress/stats", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const answers = await db
    .select()
    .from(questionAnswersTable)
    .where(eq(questionAnswersTable.userId, userId));

  if (answers.length === 0) {
    res.json({ totalAnswered: 0, correctAnswers: 0, accuracy: 0, topicStats: {}, weakTopics: [], strongTopics: [] });
    return;
  }

  const questionIds = answers.map((a) => a.questionId);
  const allQuestions = await db.select().from(questionsTable).where(eq(questionsTable.userId, userId));
  const questionMap = new Map(allQuestions.map((q) => [q.id, q]));

  const topicStats: Record<string, { correct: number; total: number; label: string }> = {};
  const TOPIC_LABELS: Record<string, string> = {
    scenario: "سيناريو تداول",
    market_decision: "قرار في السوق",
    risk: "إدارة المخاطر",
    chart: "قراءة الرسم البياني",
    profit_loss: "حساب الأرباح",
  };

  for (const answer of answers) {
    const q = questionMap.get(answer.questionId);
    if (!q) continue;
    const type = q.type ?? "scenario";
    if (!topicStats[type]) topicStats[type] = { correct: 0, total: 0, label: TOPIC_LABELS[type] ?? type };
    topicStats[type]!.total++;
    if (answer.isCorrect) topicStats[type]!.correct++;
  }

  const weakTopics: string[] = [];
  const strongTopics: string[] = [];

  for (const [type, stats] of Object.entries(topicStats)) {
    if (stats.total < 2) continue;
    const pct = stats.correct / stats.total;
    if (pct < 0.5) weakTopics.push(stats.label);
    else if (pct >= 0.7) strongTopics.push(stats.label);
  }

  const totalAnswered = answers.length;
  const correctAnswers = answers.filter((a) => a.isCorrect).length;

  res.json({
    totalAnswered,
    correctAnswers,
    accuracy: totalAnswered > 0 ? Math.round((correctAnswers / totalAnswered) * 100) : 0,
    topicStats,
    weakTopics,
    strongTopics,
  });
});

router.post("/progress/lesson/:lessonId", async (req, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const params = MarkLessonCompleteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = MarkLessonCompleteBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const existing = await db
    .select()
    .from(lessonProgressTable)
    .where(eq(lessonProgressTable.lessonId, params.data.lessonId));

  if (existing.length > 0) {
    const updated = await db
      .update(lessonProgressTable)
      .set({ score: body.data.score ?? existing[0]!.score })
      .where(eq(lessonProgressTable.lessonId, params.data.lessonId))
      .returning();

    res.json(
      MarkLessonCompleteResponse.parse({
        lessonId: updated[0]!.lessonId,
        completedAt: updated[0]!.completedAt.toISOString(),
        score: updated[0]!.score,
      })
    );
    return;
  }

  const [progress] = await db
    .insert(lessonProgressTable)
    .values({
      userId,
      lessonId: params.data.lessonId,
      score: body.data.score ?? null,
    })
    .returning();

  res.json(
    MarkLessonCompleteResponse.parse({
      lessonId: progress!.lessonId,
      completedAt: progress!.completedAt.toISOString(),
      score: progress!.score,
    })
  );
});

export default router;
