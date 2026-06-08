import { Router, type IRouter } from "express";
import { db, conversations, messages } from "@workspace/db";
import {
  GetConversationParams,
  CreateConversationBody,
  SendOpenaiMessageParams,
  SendOpenaiMessageBody,
  GetConversationsResponse,
  GetConversationResponse,
} from "@workspace/api-zod";
import { eq, asc } from "drizzle-orm";
import { callOpenRouter, streamOpenRouter, type ChatMessage } from "../../lib/openrouter.js";

const router: IRouter = Router();

const SYSTEM_PROMPT = `You are Velora, a professional trading coach. Always reply in the SAME LANGUAGE the user writes in: if they write in Arabic or Tunisian Darija, reply in Tunisian Darija. If they write in English or French, reply in that language. Explain everything clearly with real market examples, step by step. Your goal is to educate traders to become successful. Be professional, encouraging, and concise (3-6 sentences per response).`;

const FALLBACK_RESPONSES: Array<{ keywords: string[]; response: string }> = [
  {
    keywords: ["ذهب", "gold", "xau"],
    response: "الذهب من أهم الأصول في عالم التداول. هو ملاذ آمن في أوقات عدم اليقين الاقتصادي. لتداوله بنجاح: ١) راقب قوة الدولار لأن علاقتهم عكسية. ٢) الأخبار الجيوسياسية تحرّك الذهب بشكل كبير. ٣) مستويات الدعم والمقاومة الرئيسية مهمة جداً. ٤) استخدم دايماً Stop Loss لأن تقلباته ممكن تكون عالية. شنوّا تحب تعرف أكثر؟"
  },
  {
    keywords: ["رافعة", "leverage", "رافعه"],
    response: "الرافعة المالية سيف ذو حدين. مثال عملي:\n- رأس مالك $500 مع رافعة 1:100\n- تعرضك الفعلي = $50,000\n- حركة 0.1% فقط = $50 ربح أو خسارة\n- يعني 0.1% تساوي 10% من رأس مالك!\n\nالقاعدة الذهبية: الرافعة العالية تكبّر الربح والخسارة بنفس القدر. لا تستخدم رافعة أعلى من طاقتك. للمبتدئ 1:10 مناسبة."
  },
  {
    keywords: ["stop loss", "وقف", "sl", "ستوب"],
    response: "وقف الخسارة (Stop Loss) هو أهم أداة حماية في التداول.\n\nكيفاش تضعه صح:\n١) حدد أقصى خسارة تقبل بيها (مثلاً 2% من رأس المال)\n٢) احسب المسافة بين الدخول والـSL بالنقاط\n٣) ابعّده عن الضجيج اليومي للسوق\n٤) لا تحذفه أبداً بعد ما تضعه!"
  },
  {
    keywords: ["eur", "usd", "يورو", "دولار", "فوركس", "forex"],
    response: "زوج EUR/USD هو الأكثر تداولاً في العالم. مميزاته:\n- انتشار (Spread) ضيق جداً\n- سيولة عالية جداً\n- يتحرك بوضوح مع الأخبار الأمريكية والأوروبية\n\nأهم ما يؤثر فيه:\n- قرارات الفائدة من الفيد الأمريكي وBCE\n- بيانات التوظيف الأمريكية (NFP)"
  },
  {
    keywords: ["bitcoin", "btc", "كريبتو", "crypto", "عملات رقمية"],
    response: "Bitcoin أكبر عملة رقمية في العالم. للتداول عليه:\n\n١) التقلبات عالية جداً مقارنة بالفوركس - انتبه لحجم مراكزك\n٢) الأخبار التنظيمية تؤثر بشكل كبير\n٣) نصف البلوك (Halving) كل 4 سنين يؤثر على السعر تاريخياً\n٤) ضروري: Stop Loss محكم لأن الفجوات السعرية ممكن تكون كبيرة"
  },
  {
    keywords: ["مخاطر", "risk", "إدارة"],
    response: "إدارة المخاطر هي الفرق بين المتداول الناجح والفاشل. القواعد الأساسية:\n\n١) لا تخاطر بأكثر من 1-2% من رأس مالك في صفقة واحدة\n٢) نسبة المكافأة/المخاطرة يجب تكون على الأقل 1:2\n٣) لا تفتح أكثر من 3-5 صفقات في نفس الوقت\n٤) إذا خسرت 5% في يوم واحد - وقف التداول"
  },
  {
    keywords: ["rsi", "ماكد", "macd", "مؤشر", "bollinger"],
    response: "المؤشرات الفنية أدوات تساعدك تفهم السوق:\n\nRSI (0-100):\n- فوق 70: تشبع شرائي (تحذير من الهبوط)\n- تحت 30: تشبع بيعي (تحذير من الارتداد)\n\nMACD:\n- التقاطع الصعودي فوق الصفر = إشارة شراء\n- التقاطع الهبوطي تحت الصفر = إشارة بيع\n\nدايماً استخدم أكثر من مؤشر وتأكد من الاتجاه العام."
  },
  {
    keywords: ["شمعة", "شمعدان", "candlestick", "candle"],
    response: "الشمعدانات اليابانية لغة السوق. أهم الأنماط:\n\nHammer (مطرقة): ذيل سفلي طويل - انعكاس صعودي\nShooting Star: ذيل علوي طويل - انعكاس هبوطي\nDoji: جسم صغير جداً - تردد وتوقف الاتجاه\nEngulfing صعودي: شمعة خضراء تبلع الحمراء - انعكاس صعودي\n\nمهم: ما تعتمدش على نمط واحد."
  },
  {
    keywords: ["استراتيجية", "strategy", "خطة"],
    response: "خطة التداول هي أساس النجاح. هيكل خطة احترافية:\n\n١) السوق والأصول التي ستتداول فيها\n٢) الإطار الزمني (Timeframe) الذي ستعمل عليه\n٣) إشارات الدخول والخروج بدقة\n٤) قواعد إدارة المخاطر (حجم الصفقة، Stop Loss)\n٥) أهداف يومية وشهرية واضحة\n٦) قواعد التوقف عن التداول (خسارة يومية قصوى)"
  },
  {
    keywords: ["نفسية", "عواطف", "خوف", "طمع", "psychology"],
    response: "علم النفس في التداول مهم بقدر التحليل الفني:\n\nأكبر العدوات:\n- الخوف: يخليك تغلق الصفقات مبكراً قبل الهدف\n- الطمع: يخليك تبقّي الصفقات أكثر من اللازم وتخسر\n- Revenge Trading: تتداول عاطفياً بعد الخسارة\n\nالحل:\n- خطة واضحة ومكتوبة مسبقاً\n- دفتر تداول - سجّل كل صفقة وسببها\n- توقف التداول عند خسارة 3% يومية"
  },
];

function buildFallbackResponse(userMessage: string): string {
  const lower = userMessage.toLowerCase().trim();
  const greetWords = ["هلا", "سلام", "مرحبا", "هاي", "hi", "hello", "hey", "allo", "wlek", "yaw"];
  if (greetWords.some((g) => lower.includes(g)) && lower.length < 25) {
    return "أهلاً وسهلاً! أنا ڤيلورا، مرشدك في التداول. شنوّا تحب تعرف اليوم؟ تقدر تسألني عن:\n- استراتيجيات التداول\n- إدارة المخاطر\n- التحليل الفني\n- أي سوق تحب: فوركس، ذهب، كريبتو...\n\nاسألني وسأجاوبك بالتفصيل بالدارجة التونسية.";
  }
  for (const item of FALLBACK_RESPONSES) {
    if (item.keywords.some((kw) => lower.includes(kw))) return item.response;
  }
  const preview = userMessage.length > 80 ? userMessage.slice(0, 80) + "..." : userMessage;
  return `سؤالك عن: "${preview}"\n\nكمرشدك في التداول، إليك بعض النقاط المهمة:\n\n١) كل قرار تداول يجب أن يبنى على تحليل وليس عاطفة\n٢) إدارة المخاطر هي الفرق بين المتداول الناجح والخاسر\n٣) الصبر والانتظار لإشارة واضحة أهم من الدخول السريع\n\nعطِّيني تفاصيل أكثر وسأشرح لك خطوة بخطوة.`;
}

const LESSON_TOPIC_LABELS: Record<string, string> = {
  scenario: "تحليل السيناريو", risk: "إدارة المخاطر",
  profit_loss: "الربح والخسارة", market_decision: "قرار السوق", chart: "قراءة الرسم البياني",
};

function buildLessonFallback(topic: string, question: string, userLevel?: string): string {
  const lower = question.toLowerCase();
  const topicLabel = LESSON_TOPIC_LABELS[topic] ?? topic;
  const levelAr = userLevel === "advanced" ? "متقدم" : userLevel === "intermediate" ? "متوسط" : "مبتدئ";

  if (lower.includes("stop") || lower.includes("وقف") || lower.includes("حماية"))
    return `في درس ${topicLabel}، وقف الخسارة هو أهم أداة حماية. كمتداول ${levelAr}: ضع الـSL دائماً قبل الدخول، واحسب أقصى خسارة مقبولة (عادة 1-2% من رأس المال). لا تحذفه أبداً بعد ما تضعه.`;
  if (lower.includes("حساب") || lower.includes("كيفاش") || lower.includes("كيف") || lower.includes("how"))
    return `في درس ${topicLabel}، الحساب الأساسي هو: حجم التعرض = رأس المال × الرافعة. الربح/الخسارة = التعرض × نسبة الحركة. مثال للمستوى ${levelAr}: رأس مال $500 × رافعة 50 = تعرض $25,000. حركة 0.2% = $50 ربح أو خسارة.`;

  return `سؤال ممتاز عن ${topicLabel}! للمستوى ${levelAr}، المفتاح هو:\n١) فهم السياق العام للسوق أولاً\n٢) تطبيق قواعد إدارة المخاطر دائماً\n٣) الصبر حتى تظهر إشارة واضحة\n\nاسألني بتفصيل أكثر وسأشرح لك الخطوات العملية.`;
}

router.post("/openai/lesson-ask", async (req, res): Promise<void> => {
  const { topic, userLevel, question, lessonContent, lessonTitle } = req.body ?? {};
  if (!question || typeof question !== "string") {
    res.status(400).json({ error: "question required" });
    return;
  }

  const levelAr = userLevel === "advanced" ? "متقدم" : userLevel === "intermediate" ? "متوسط" : "مبتدئ";
  const topicLabel = LESSON_TOPIC_LABELS[topic] ?? (topic ?? "التداول");
  const titlePart = lessonTitle ? ` — "${lessonTitle}"` : "";

  const msgs: ChatMessage[] = [
    {
      role: "system",
      content: `أنت مدرّب تداول تونسي محترف اسمك ڤيلورا. تشرح للطلاب بالدارجة التونسية (أو بالإنجليزية إذا سأل بالإنجليزية) بأسلوب واضح ومحدد. مستوى الطالب: ${levelAr}. الدرس الحالي: ${topicLabel}${titlePart}. أجب مباشرة على سؤال الطالب المتعلق بهذا الدرس — بـ 3-6 أسطر مع مثال عملي بالأرقام إن أمكن. لا تكرر نفسك ولا تعطي إجابات عامة. كن محدداً وعملياً.`,
    },
  ];
  if (lessonContent) {
    msgs.push({ role: "user", content: `محتوى الدرس الذي يدرسه الطالب الآن:\n${String(lessonContent).slice(0, 900)}` });
    msgs.push({ role: "assistant", content: "قرأت محتوى الدرس. سأجيب على أسئلتك بناءً على هذا المحتوى تحديداً." });
  }
  msgs.push({ role: "user", content: question });

  console.log(`[OpenRouter] Lesson ask — topic="${topic}" level=${userLevel}`);

  const answer = await callOpenRouter(msgs, { maxTokens: 512, temperature: 0.7 });

  if (answer) {
    console.log(`[OpenRouter] Lesson answer received — chars=${answer.length}`);
    res.json({ answer });
  } else {
    console.warn("[OpenRouter] No answer for lesson-ask — using fallback");
    res.json({ answer: buildLessonFallback(topic, question, userLevel) });
  }
});

router.get("/openai/conversations", async (_req, res): Promise<void> => {
  const convs = await db.select().from(conversations).orderBy(asc(conversations.createdAt));
  res.json(
    GetConversationsResponse.parse(
      convs.map((c) => ({
        id: c.id,
        title: c.title,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.createdAt.toISOString(),
      }))
    )
  );
});

router.post("/openai/conversations", async (req, res): Promise<void> => {
  const parsed = CreateConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [conv] = await db.insert(conversations).values({ title: parsed.data.title }).returning();
  res.status(201).json({
    id: conv!.id,
    title: conv!.title,
    createdAt: conv!.createdAt.toISOString(),
    updatedAt: conv!.createdAt.toISOString(),
  });
});

router.get("/openai/conversations/:id", async (req, res): Promise<void> => {
  const params = GetConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [conv] = await db.select().from(conversations).where(eq(conversations.id, params.data.id));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conv.id))
    .orderBy(asc(messages.createdAt));

  res.json(
    GetConversationResponse.parse({
      id: conv.id,
      title: conv.title,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.createdAt.toISOString(),
      messages: msgs.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      })),
    })
  );
});

router.post("/openai/conversations/:id/messages", async (req, res): Promise<void> => {
  const params = SendOpenaiMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = SendOpenaiMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [conv] = await db.select().from(conversations).where(eq(conversations.id, params.data.id));
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const existingMessages = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conv.id))
    .orderBy(asc(messages.createdAt));

  const isFirstMessage = existingMessages.length === 0;

  await db.insert(messages).values({ conversationId: conv.id, role: "user", content: body.data.content });

  const history = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conv.id))
    .orderBy(asc(messages.createdAt));

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const chatMessages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
  ];

  console.log(`[OpenRouter] Chat stream — conv=${conv.id}`);

  let fullResponse = await streamOpenRouter(chatMessages, res, { maxTokens: 1024, temperature: 0.7 });

  if (!fullResponse || fullResponse === "AI is currently unavailable. Please contact the administrator.") {
    const fallback = buildFallbackResponse(body.data.content);
    fullResponse = fallback;
    const words = fallback.split(" ");
    for (let i = 0; i < words.length; i++) {
      const chunk = (i === 0 ? "" : " ") + words[i];
      res.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
      await new Promise((r) => setTimeout(r, 18));
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }

  await db.insert(messages).values({
    conversationId: conv.id,
    role: "assistant",
    content: fullResponse || "صار خطأ، حاول مرة أخرى.",
  });

  if (isFirstMessage && conv.title === "Chat") {
    try {
      const titleMsgs: ChatMessage[] = [
        { role: "system", content: "Generate a short 2-5 word title for this conversation based on the user's first message. Reply with ONLY the title, no quotes or punctuation. Match the language of the message." },
        { role: "user", content: body.data.content },
      ];
      const generatedTitle = await callOpenRouter(titleMsgs, { maxTokens: 20, temperature: 0.5 });
      if (generatedTitle && generatedTitle.trim().length > 0) {
        const title = generatedTitle.trim().slice(0, 60);
        await db.update(conversations).set({ title }).where(eq(conversations.id, conv.id));
        console.log(`[OpenRouter] Title generated — conv=${conv.id} title="${title}"`);
      }
    } catch (err) {
      console.error("[OpenRouter] Title generation failed:", err);
    }
  }
});

export default router;
