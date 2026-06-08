import { Router, type IRouter } from "express";
import { db, simulationsTable, simulationProgressTable } from "@workspace/db";
import {
  GenerateSimulationBody,
  AnswerSimulationParams,
  AnswerSimulationBody,
  GetSimulationsResponse,
  AnswerSimulationResponse,
} from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { callOpenRouter, type ChatMessage } from "../lib/openrouter.js";

const router: IRouter = Router();

const ASSETS = [
  { name: "الذهب (XAU/USD)", type: "commodity", basePrice: 2345.50 },
  { name: "EUR/USD", type: "forex", basePrice: 1.0872 },
  { name: "Bitcoin (BTC/USD)", type: "crypto", basePrice: 67240 },
  { name: "Apple (AAPL)", type: "stock", basePrice: 189.30 },
  { name: "Nasdaq 100", type: "index", basePrice: 17850 },
  { name: "النفط (WTI)", type: "commodity", basePrice: 78.45 },
  { name: "GBP/USD", type: "forex", basePrice: 1.2654 },
  { name: "USD/JPY", type: "forex", basePrice: 154.82 },
];

const LEVERAGES: Record<string, number> = { easy: 10, medium: 50, hard: 100 };
const CAPITALS: Record<string, number> = { easy: 1000, medium: 500, hard: 100 };

function generateChartData(direction: string, priceChange: number): string {
  const points = [];
  let price = 100;
  for (let i = 0; i < 30; i++) {
    const trend = direction === "up" ? priceChange / 30 : -priceChange / 30;
    const noise = (Math.random() - 0.5) * 0.4;
    price += trend + noise;
    points.push({ time: i, price: parseFloat(price.toFixed(2)) });
  }
  return JSON.stringify(points);
}

function calcLeverageMath(capital: number, leverage: number, priceChangePct: number, direction: string) {
  const exposure = capital * leverage;
  const rawPnl = exposure * (priceChangePct / 100);
  const pnl = direction === "up" ? rawPnl : -rawPnl;
  const stopLoss = parseFloat((capital * 0.02).toFixed(2));
  const takeProfit = parseFloat((capital * 0.06).toFixed(2));
  const riskPct = parseFloat(((stopLoss / capital) * 100).toFixed(1));
  return { exposure, pnl: parseFloat(pnl.toFixed(2)), stopLoss, takeProfit, riskPct };
}

function buildLocalScenario(
  asset: { name: string; type: string },
  capital: number,
  leverage: number,
  priceChange: number,
  direction: string,
  math: ReturnType<typeof calcLeverageMath>,
  difficulty: string
): { description: string; correctAction: string; explanation: string } {
  const dirAr = direction === "up" ? "يرتفع" : "يهبط";
  const dirSign = direction === "up" ? "+" : "-";
  const diffAr = difficulty === "easy" ? "سهل" : difficulty === "medium" ? "متوسط" : "صعب";

  let correctAction: string;
  let rationale: string;

  if (direction === "up" && priceChange > 1.0) {
    correctAction = "buy";
    rationale = `الاتجاه صعودي قوي بـ${priceChange}%. شراء مع الاتجاه هو القرار الصحيح. مع رافعة 1:${leverage}، ربحك المحتمل = $${Math.abs(math.pnl).toFixed(2)}.`;
  } else if (direction === "down" && priceChange > 0.8) {
    correctAction = "sell";
    rationale = `الاتجاه هبوطي قوي بـ${priceChange}%. البيع مع الاتجاه هو القرار الصحيح. وقف الخسارة المقترح: $${math.stopLoss}.`;
  } else {
    correctAction = "wait";
    rationale = `الحركة ضعيفة (${priceChange}%) والسوق غير واضح. الانتظار لإشارة أقوى هو الأحكم. مع رافعة 1:${leverage}، أي دخول خاطئ يمكن يكلّفك $${math.stopLoss}.`;
  }

  const description = `${asset.name} ${dirAr} بنسبة ${dirSign}${priceChange}% خلال الدقائق الماضية. رأس مالك $${capital} مع رافعة 1:${leverage}، يعني تعرضك الفعلي $${math.exposure.toLocaleString()}. وقف الخسارة المقترح $${math.stopLoss} (${math.riskPct}% من رأس مالك) وهدف الربح $${math.takeProfit}. الربح أو الخسارة المحتملة عند هذه الحركة: $${Math.abs(math.pnl)}. مستوى الصعوبة: ${diffAr}.`;

  return { description, correctAction, explanation: rationale };
}

router.get("/simulations", async (_req, res): Promise<void> => {
  const simulations = await db.select().from(simulationsTable).limit(20);
  res.json(GetSimulationsResponse.parse(simulations));
});

function calcEntryPrice(basePrice: number, direction: string, priceChangePct: number): { entryPrice: number; currentPrice: number } {
  const noise = 1 + (Math.random() * 0.004 - 0.002);
  const entryPrice = parseFloat((basePrice * noise).toPrecision(6));
  const multiplier = direction === "up" ? (1 + priceChangePct / 100) : (1 - priceChangePct / 100);
  const currentPrice = parseFloat((entryPrice * multiplier).toPrecision(6));
  return { entryPrice, currentPrice };
}

router.post("/simulations", async (req, res): Promise<void> => {
  const parsed = GenerateSimulationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { difficulty } = parsed.data;
  const asset = ASSETS[Math.floor(Math.random() * ASSETS.length)]!;
  const priceChange = parseFloat((Math.random() * 2.5 + 0.2).toFixed(3));
  const direction = Math.random() > 0.5 ? "up" : "down";
  const capital = CAPITALS[difficulty] ?? 500;
  const leverage = LEVERAGES[difficulty] ?? 50;
  const math = calcLeverageMath(capital, leverage, priceChange, direction);
  const { entryPrice, currentPrice } = calcEntryPrice(asset.basePrice, direction, priceChange);
  const chartData = generateChartData(direction, priceChange);

  let data: { description: string; correctAction: string; explanation: string };

  const prompt = `أنت محلل تداول محترف. أنشئ سيناريو تداول تعليمي واقعي بالدارجة التونسية.

المعطيات:
- الأصل: ${asset.name}
- رأس المال: $${capital}
- الرافعة المالية: 1:${leverage}
- حجم التعرض: $${math.exposure.toLocaleString()}
- حركة السعر: ${direction === "up" ? "+" : "-"}${priceChange}%
- الربح أو الخسارة المحتمل: $${Math.abs(math.pnl)}
- وقف الخسارة المقترح: $${math.stopLoss}
- هدف الربح المقترح: $${math.takeProfit}
- الصعوبة: ${difficulty === "easy" ? "سهل" : difficulty === "medium" ? "متوسط" : "صعب"}

أجب بـ JSON فقط بدون أي نص خارج الـ JSON:
{"description":"وصف السيناريو بالدارجة التونسية. جملتين أو ثلاث.","correctAction":"buy أو sell أو wait","explanation":"شرح الإجابة الصحيحة مع حساب الربح والخسارة بالدارجة التونسية."}`;

  const messages: ChatMessage[] = [{ role: "user", content: prompt }];

  console.log(`[OpenRouter] Generating simulation — asset="${asset.name}" difficulty=${difficulty}`);

  try {
    const raw = await callOpenRouter(messages, { maxTokens: 1024, temperature: 0.7 });
    if (!raw) throw new Error("no response");

    const clean = raw.replace(/```json\n?|\n?```/g, "").trim();
    data = JSON.parse(clean);
    if (!data.description || !data.correctAction) throw new Error("bad json");
    console.log(`[OpenRouter] Simulation generated — correctAction=${data.correctAction}`);
  } catch (err) {
    console.warn("[OpenRouter] Simulation generation failed — using local fallback:", err);
    data = buildLocalScenario(asset, capital, leverage, priceChange, direction, math, difficulty);
  }

  const [simulation] = await db
    .insert(simulationsTable)
    .values({
      assetName: asset.name,
      assetType: asset.type,
      priceChange,
      direction,
      description: data.description,
      difficulty,
      chartData,
      correctAction: data.correctAction || "wait",
      explanation: data.explanation,
    })
    .returning();

  res.status(201).json({
    id: simulation!.id,
    assetName: simulation!.assetName,
    assetType: simulation!.assetType,
    priceChange: simulation!.priceChange,
    direction: simulation!.direction,
    description: simulation!.description,
    difficulty: simulation!.difficulty,
    chartData: simulation!.chartData,
    createdAt: simulation!.createdAt.toISOString(),
    capital,
    leverage,
    exposure: math.exposure,
    potentialPnl: math.pnl,
    stopLoss: math.stopLoss,
    takeProfit: math.takeProfit,
    riskPct: math.riskPct,
    entryPrice,
    currentPrice,
  });
});

router.post("/simulations/:id/answer", async (req, res): Promise<void> => {
  const params = AnswerSimulationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = AnswerSimulationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [simulation] = await db
    .select()
    .from(simulationsTable)
    .where(eq(simulationsTable.id, params.data.id));

  if (!simulation) {
    res.status(404).json({ error: "Simulation not found" });
    return;
  }

  const isCorrect = body.data.action === simulation.correctAction;
  const score = isCorrect
    ? simulation.difficulty === "easy" ? 10 : simulation.difficulty === "medium" ? 20 : 30
    : 0;

  await db.insert(simulationProgressTable).values({
    simulationId: simulation.id,
    action: body.data.action,
    isCorrect: isCorrect ? "true" : "false",
    score,
  });

  const actionAr = { buy: "الشراء", sell: "البيع", wait: "الانتظار" };

  const lesson = isCorrect
    ? simulation.explanation
    : `القرار الصحيح كان ${actionAr[simulation.correctAction as keyof typeof actionAr] ?? simulation.correctAction}. ${simulation.explanation}`;

  res.json(
    AnswerSimulationResponse.parse({
      isCorrect,
      correctAction: simulation.correctAction,
      explanation: simulation.explanation,
      lesson,
      score,
    })
  );
});

export default router;
