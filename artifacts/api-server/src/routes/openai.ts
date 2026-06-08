import { Router, type IRouter } from "express";
import { db, conversations, messages } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { streamOpenRouter, callOpenRouter, type ChatMessage } from "../lib/openrouter.js";

const router: IRouter = Router();

function requireAuth(req: any, res: any): number | null {
  const session = req.session as any;
  if (!session?.userId) { res.status(401).json({ error: "Not authenticated" }); return null; }
  return session.userId;
}

const LESSON_TOPIC_LABELS: Record<string, string> = {
  scenario: "سيناريو تجارة إلكترونية",
  risk: "إدارة المخزون والمخاطر التجارية",
  profit_loss: "حساب الأرباح والـROI والـROAS",
  market_decision: "قرارات التسويق والإعلانات",
  chart: "تحليل البيانات وتحسين الأداء",
};

const TOPIC_CONTEXT: Record<string, string> = {
  scenario: "سيناريوهات التجارة الإلكترونية تشمل مواقف يومية حقيقية: كيف تتعامل مع عميل، كيف تختار منتجاً رائجاً، وكيف تبني علاقة ثقة مع جمهورك على Instagram.",
  risk: "إدارة المخزون هي أساس التجارة المربحة. تتضمن التحكم في الكميات، منع الخسائر من المخزون الراكد، وتحسين رأس المال المتداول في متجرك.",
  profit_loss: "حساب الربح الحقيقي يشمل: ROI = (ربح صافي ÷ تكلفة) × 100. ROAS = مبيعات الإعلانات ÷ تكلفة الإعلانات. هامش الربح = (سعر البيع - التكلفة الإجمالية) ÷ سعر البيع.",
  market_decision: "قرارات التسويق الرقمي تشمل: اختيار الجمهور المناسب، تحسين الـCreative، تحليل الـCPM والـCTR والـROAS، واستخدام الـRetargeting لتحويل الزوار لمشترين.",
  chart: "تحليل بيانات المتجر يشمل: نسبة التحويل، معدّل الارتداد، متوسط قيمة الطلب، تكلفة اكتساب العميل (CAC)، القيمة العمرية للعميل (LTV)، ومعدّل إعادة الشراء.",
};

function buildLessonFallback(topic: string, question: string, userLevel?: string, lessonTitle?: string): string {
  const lower = question.toLowerCase();
  const topicLabel = LESSON_TOPIC_LABELS[topic] ?? (topic ?? "التداول");
  const topicCtx = TOPIC_CONTEXT[topic] ?? "";
  const levelAr = userLevel === "advanced" ? "متقدم" : userLevel === "intermediate" ? "متوسط" : "مبتدئ";
  const lessonRef = lessonTitle ? ` في درس "${lessonTitle}"` : ` في درس ${topicLabel}`;

  if (lower.includes("stop") || lower.includes("وقف") || lower.includes("حماية") || lower.includes("sl")) {
    return `${lessonRef}، وقف الخسارة (Stop Loss) هو حدّك الأدنى اللي تتحمله قبل ما تخرج من الصفقة.\n\nللمستوى ${levelAr}:\n• ضع الـSL قبل ما تدخل الصفقة، مو بعدها\n• احسب أقصى خسارة مقبولة: عادة 1-2% من رأس المال\n• لا تحذفه أو تبعّده بعد ما تضعه — هذا الخطأ الأكبر\n\nمثال: رأس مال $1000، خطر 1% = $10 حد الخسارة. إذا دخلت بـ رافعة 50×، التعرض $50,000، وحركة 0.02% تكفي توقف الصفقة.`;
  }

  if (lower.includes("رافعة") || lower.includes("leverage") || lower.includes("مضاعف")) {
    return `الرافعة المالية${lessonRef} هي أداة تضخيم.\n\nكيفاش تحسبها للمستوى ${levelAr}:\n• التعرض = رأس المال × الرافعة\n• مثال: $500 × 100 = $50,000 تعرض\n• حركة 0.1% = $50 ربح أو خسارة\n\nالخطر الحقيقي: الرافعة تضخّم الخسائر بنفس ما تضخّم الأرباح. دائماً استخدم Stop Loss مع الرافعة العالية.`;
  }

  if (lower.includes("حساب") || lower.includes("كيفاش") || lower.includes("كيف") || lower.includes("how") || lower.includes("ربح") || lower.includes("profit")) {
    return `حساب الربح والخسارة${lessonRef}:\n\nالمعادلة الأساسية للمستوى ${levelAr}:\n• التعرض = رأس المال × الرافعة\n• الربح/الخسارة = التعرض × (نسبة تغير السعر / 100)\n\nمثال عملي:\n• رأس مال $500، رافعة ×50 → تعرض $25,000\n• السعر تحرك 0.4% → ربح أو خسارة $100\n\nنصيحة: احسب دائماً الربح والخسارة المحتملين قبل الدخول.`;
  }

  if (lower.includes("chart") || lower.includes("رسم") || lower.includes("مؤشر") || lower.includes("rsi") || lower.includes("macd") || lower.includes("trend") || lower.includes("اتجاه")) {
    return `قراءة الرسم البياني${lessonRef}:\n\nللمستوى ${levelAr}، ابدأ بهذه الخطوات:\n• ١) حدد الاتجاه العام (صاعد/هابط/جانبي) على الإطار الزمني الأكبر\n• ٢) ارسم مناطق الدعم والمقاومة الرئيسية\n• ٣) انتظر تأكيد الإشارة قبل الدخول\n\n${topicCtx}`;
  }

  if (lower.includes("دعم") || lower.includes("support") || lower.includes("مقاومة") || lower.includes("resistance")) {
    return `الدعم والمقاومة${lessonRef}:\n\nللمستوى ${levelAr}:\n• الدعم = سعر يصعب للسوق كسره للأسفل (المشترون يتجمعون هنا)\n• المقاومة = سعر يصعب كسره للأعلى (البائعون يتجمعون هنا)\n• إذا انكسر الدعم صار مقاومة، والعكس صحيح\n\nالاستراتيجية: اشتري قرب الدعم مع Stop Loss أسفله، وبيع قرب المقاومة مع Stop Loss فوقها.`;
  }

  if (lower.includes("فوركس") || lower.includes("forex") || lower.includes("عملة") || lower.includes("currency") || lower.includes("eur") || lower.includes("usd")) {
    return `سوق الفوركس${lessonRef}:\n\nللمستوى ${levelAr}:\n• الفوركس هو أكبر سوق مالي في العالم — $7 تريليون يومياً\n• الأزواج الرئيسية: EUR/USD، GBP/USD، USD/JPY، USD/CHF\n• يعمل 24 ساعة/5 أيام — أفضل أوقات التداول: جلسة لندن ونيويورك (تداخل 13:00-17:00 GMT)\n\n${topicCtx}`;
  }

  if (lower.includes("ذهب") || lower.includes("gold") || lower.includes("xau")) {
    return `تداول الذهب${lessonRef}:\n\nللمستوى ${levelAr}:\n• الذهب (XAU/USD) يتأثر بالتوترات الجيوسياسية، الدولار، والتضخم\n• يُعدّ ملاذاً آمناً في أوقات الأزمات — يرتفع عادة عند ضعف الدولار\n• تقلباته أكبر من معظم الأزواج، لذا قلّل الرافعة معه\n• مستويات تاريخية مهمة: $2000، $2200، $2500`;
  }

  if (lower.includes("تداول") || lower.includes("trade") || lower.includes("بداية") || lower.includes("مبتدئ") || lower.includes("تعلم")) {
    return `مرحباً بيك${lessonRef}!\n\nللمستوى ${levelAr}، أهم 5 قواعد في التداول:\n• ١) لا تخاطر بأكثر من 1-2% من رأس المال في صفقة واحدة\n• ٢) ضع دائماً Stop Loss قبل الدخول\n• ٣) النسبة المثالية: الربح المستهدف = ضعف الخسارة المحتملة (RR 1:2)\n• ٤) لا تتداول بعاطفة — الخطة أهم من المزاج\n• ٥) ابدأ بحساب تجريبي قبل ما تخاطر بفلوس حقيقية\n\n${topicCtx}`;
  }

  if (lower.includes("صفقة") || lower.includes("position") || lower.includes("دخول") || lower.includes("entry") || lower.includes("خروج") || lower.includes("exit")) {
    return `${lessonRef}:\n\nكيفاش تدير الصفقة بشكل صحيح للمستوى ${levelAr}:\n• الدخول: بعد تأكيد الإشارة + تحديد السعر الصحيح\n• وقف الخسارة: ضعه فوراً عند الدخول\n• الهدف: حدده مسبقاً — لا تغيّره بسبب الطمع\n• الإدارة: إذا وصل الربح لـ 50% من هدفك، حرّك الـSL لنقطة الدخول\n\n${topicCtx}`;
  }

  if (lower.includes("نفسي") || lower.includes("عاطفة") || lower.includes("خوف") || lower.includes("طمع") || lower.includes("psychology")) {
    return `علم النفس التداولي${lessonRef}:\n\nللمستوى ${levelAr}:\n• الخوف والطمع هما أكبر أعداء المتداول\n• بعد الخسارة: لا تحاول "استرداد" المال بصفقات متسرعة\n• بعد الربح: لا تفتح صفقات زيادة بسبب الثقة الزائدة\n• الحل: اتبع خطتك بصرامة — الانضباط يتفوق على الذكاء في التداول`;
  }

  return `سؤال ممتاز عن ${topicLabel}!\n\n${topicCtx}\n\nللمستوى ${levelAr}:\n• ابدأ بفهم السياق العام للسوق أولاً\n• طبّق قواعد إدارة المخاطر في كل صفقة\n• اصبر حتى تظهر إشارة واضحة قبل الدخول\n\nاسألني بتفصيل أكثر عن أي جانب من هذا الدرس وسأشرح لك الخطوات العملية.`;
}

router.post("/openai/lesson-ask", async (req, res): Promise<void> => {
  const { topic, userLevel, question, lessonContent, lessonTitle, lessonExample } = req.body ?? {};
  if (!question || typeof question !== "string") {
    res.status(400).json({ error: "question required" });
    return;
  }

  const levelAr = userLevel === "advanced" ? "متقدم" : userLevel === "intermediate" ? "متوسط" : "مبتدئ";
  const topicLabel = LESSON_TOPIC_LABELS[topic] ?? (topic ?? "التداول");
  const topicCtx = TOPIC_CONTEXT[topic] ?? "";

  const lang = req.body?.lang ?? "tn";
  const isEnglish = lang === "en";

  const systemContent = isEnglish
    ? [
        `You are Velora — a professional trading coach and educator on the Velora platform.`,
        `You explain trading concepts clearly, with practical examples and real market numbers.`,
        `Current student level: ${userLevel ?? "beginner"}.`,
        `Lesson topic: ${topicLabel}.`,
        `Topic context: ${topicCtx}`,
        `Reply in 3-6 clear lines. Include a numbered example with real numbers when relevant.`,
        `Do NOT repeat the question. Do NOT start with "Of course" or "Sure". Be direct and useful.`,
        `Use plain English appropriate for ${userLevel ?? "beginner"} traders.`,
      ].join(" ")
    : [
        `أنت ڤيلورا — مدرّب تداول تونسي محترف يدرّس طلاب في منصة Velora التعليمية.`,
        `تشرح المفاهيم بالدارجة التونسية الحقيقية (مو عربي فصيح) بأسلوب بسيط وعملي مع أمثلة حقيقية من السوق.`,
        `مستوى الطالب الحالي: ${levelAr}.`,
        `موضوع الدرس: ${topicLabel}.`,
        `سياق الموضوع: ${topicCtx}`,
        `أجب بـ 3-6 أسطر واضحة. إذا ناسب، أضف مثال بأرقام حقيقية ومرقّم.`,
        `لا تكرر السؤال. لا تبدأ بـ "بالطبع" أو "شكراً". كن مباشراً ومفيداً.`,
        `استخدم كلمات تونسية: "كيفاش"، "برشة"، "بالكل"، "نقدر"، "توّ" — مو عربي رسمي.`,
      ].join(" ");

  const msgs: ChatMessage[] = [
    { role: "system", content: systemContent },
  ];

  const contextParts: string[] = [];
  if (lessonTitle) contextParts.push(`عنوان الدرس: ${lessonTitle}`);
  if (topic && topicLabel) contextParts.push(`موضوع الدرس: ${topicLabel}`);
  if (lessonContent) contextParts.push(`محتوى الدرس:\n${String(lessonContent).slice(0, 1200)}`);
  if (lessonExample) contextParts.push(`مثال الدرس:\n${String(lessonExample).slice(0, 400)}`);

  if (contextParts.length > 0) {
    msgs.push({ role: "user", content: contextParts.join("\n\n") });
    msgs.push({ role: "assistant", content: "فهمت محتوى الدرس بالكامل. أنا جاهز للإجابة على أسئلة الطالب." });
  }

  msgs.push({ role: "user", content: question });

  console.log(`[OpenRouter] Lesson ask — topic="${topic}" level=${userLevel} hasContent=${!!lessonContent} hasExample=${!!lessonExample}`);

  const answer = await callOpenRouter(msgs, { maxTokens: 600, temperature: 0.65 });

  if (answer) {
    console.log(`[OpenRouter] Lesson answer received — chars=${answer.length}`);
    res.json({ answer });
  } else {
    console.warn("[OpenRouter] No answer for lesson-ask — using rich fallback");
    res.json({ answer: buildLessonFallback(topic, question, userLevel, lessonTitle) });
  }
});

router.post("/openai/evaluate-answer", async (req, res): Promise<void> => {
  const { exerciseQuestion, keywords, userAnswer, topic, lang } = req.body ?? {};
  if (!userAnswer || typeof userAnswer !== "string" || userAnswer.trim().length < 5) {
    res.json({ correct: false, feedback: "" });
    return;
  }

  const isEnglish = lang === "en";
  const systemContent = isEnglish
    ? `You are an answer evaluator for a trading education app. Evaluate if the student's free-text answer demonstrates understanding of the key trading concept. Accept answers in English, Arabic, Tunisian Darija, or Latin transliteration. Be generous — if the core idea is present, mark it correct. Reply ONLY with valid JSON on one line: {"correct": true, "feedback": "one sentence"} or {"correct": false, "feedback": "one sentence hint"}`
    : `أنت مقيّم إجابات في تطبيق تعليم التداول. قيّم إذا كانت إجابة الطالب تُظهر فهماً للمفهوم الأساسي. اقبل الإجابات بالدارجة التونسية أو العربية أو الكتابة اللاتينية أو الإنجليزية. كن متسامحاً — إذا كانت الفكرة الأساسية موجودة اعتبرها صحيحة. أجب فقط بـ JSON على سطر واحد: {"correct": true, "feedback": "جملة واحدة"} أو {"correct": false, "feedback": "تلميح قصير"}`;

  const userMsg = `Question: ${exerciseQuestion ?? ""}
Key concepts: ${Array.isArray(keywords) ? keywords.join(", ") : ""}
Student answer: "${userAnswer}"`;

  try {
    const result = await callOpenRouter(
      [{ role: "system", content: systemContent }, { role: "user", content: userMsg }],
      { maxTokens: 120, temperature: 0.2 }
    );
    if (result) {
      const match = result.match(/\{[^}]*"correct"\s*:\s*(true|false)[^}]*\}/s);
      if (match) {
        const parsed = JSON.parse(match[0]);
        console.log(`[OpenRouter] evaluate-answer — correct=${parsed.correct} topic=${topic}`);
        res.json({ correct: !!parsed.correct, feedback: String(parsed.feedback ?? "").slice(0, 200) });
        return;
      }
    }
  } catch (err) {
    console.error("[OpenRouter] evaluate-answer error:", err);
  }
  res.json({ correct: false, feedback: "" });
});

router.get("/openai/conversations", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const convs = await db
    .select()
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(conversations.createdAt);
  res.json(convs);
});

router.post("/openai/conversations", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const { title } = req.body ?? {};
  const [conv] = await db
    .insert(conversations)
    .values({ userId, title: title ?? "Chat" })
    .returning();
  res.status(201).json(conv);
});

router.get("/openai/conversations/:id", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  if (!conv) { res.status(404).json({ error: "Not found" }); return; }
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);
  res.json({ ...conv, messages: msgs });
});

router.post("/openai/conversations/:id/messages", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  if (!conv) { res.status(404).json({ error: "Not found" }); return; }

  const { content, imageBase64 } = req.body ?? {};
  if (!content || typeof content !== "string") { res.status(400).json({ error: "content required" }); return; }

  const existingMsgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id));
  const isFirstMessage = existingMsgs.length === 0;

  await db.insert(messages).values({ conversationId: id, role: "user", content });

  const history = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);

  const systemPrompt = `You are Velora, a professional AI trading coach. Always reply in the SAME LANGUAGE the user writes in: if they write in Arabic or Tunisian Darija, reply in Tunisian Darija. If they write in English, reply in English.
Explain trading concepts clearly with real market examples. Be professional, educational, and encouraging.
Topics: risk management, leverage, Forex, Gold, stocks, crypto, technical analysis, trading psychology.
Keep responses focused and practical — 3-6 sentences unless a longer explanation is clearly needed.`;

  const chatMessages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history.slice(0, -1).map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
  ];

  // Last user message — include image if provided
  const lastMsg = history[history.length - 1]!;
  if (imageBase64 && typeof imageBase64 === "string" && imageBase64.length > 0) {
    chatMessages.push({
      role: "user",
      content: [
        { type: "text", text: lastMsg.content },
        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
      ] as any,
    });
  } else {
    chatMessages.push({ role: "user" as const, content: lastMsg.content });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  console.log(`[OpenRouter] Chat message — conv=${id} userId=${userId}`);

  const fullContent = await streamOpenRouter(chatMessages, res, { maxTokens: 800, temperature: 0.7 });

  if (fullContent) {
    await db.insert(messages).values({ conversationId: id, role: "assistant", content: fullContent });
  }

  if (isFirstMessage && conv.title === "Chat") {
    try {
      const titleMsgs: ChatMessage[] = [
        { role: "system", content: "Generate a very short 2-5 word title for this conversation based on the user message. Reply with ONLY the title, no quotes or punctuation. Match the language of the message." },
        { role: "user", content: content },
      ];
      const generatedTitle = await callOpenRouter(titleMsgs, { maxTokens: 20, temperature: 0.5 });
      if (generatedTitle && generatedTitle.trim().length > 0) {
        const title = generatedTitle.trim().replace(/^["']|["']$/g, "").slice(0, 60);
        await db.update(conversations).set({ title }).where(eq(conversations.id, id));
        console.log(`[OpenRouter] Title generated — conv=${id} title="${title}"`);
      }
    } catch (err) {
      console.error("[OpenRouter] Title generation failed:", err);
    }
  }
});

router.delete("/openai/conversations/:id", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  if (!conv) { res.status(404).json({ error: "Not found" }); return; }
  await db.delete(conversations).where(eq(conversations.id, id));
  console.log(`[OpenRouter] Conversation deleted — conv=${id} userId=${userId}`);
  res.json({ ok: true });
});

export default router;
