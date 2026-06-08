import { useEffect, useState } from "react";
import { Layout } from "@/components/layout";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";
import { BarChart, Bar, Cell, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { useFeatureLock } from "@/contexts/feature-lock-context";
import { useSubscription } from "@/hooks/use-subscription";

type QuestionData = {
  id: number; orderIndex: number; type: string; level: string;
  question: string; optionA: string; optionB: string; optionC: string;
  correctOption: string; answered: boolean; userAnswer: string | null; isCorrect: boolean | null;
};

type ExType = "calc" | "thinking" | "choice";
type Exercise = {
  id: string; type: ExType; question: string;
  expected?: number; tolerance?: number;
  keywords?: string[];
  options?: { key: string; label: string }[];
  correctKey?: string;
  explanation: string;
};
type LessonContent = {
  title: string;
  storyIntro: string;
  body: string;
  keyPoints: string[];
  visual: string;
  example: string;
  exercises: Exercise[];
};
type Phase = "list" | "lesson" | "exercises" | "result";
type ActiveTab = "lessons" | "history";

const TYPE_AR: Record<string, string> = {
  scenario: "سيناريو تجارة إلكترونية", market_decision: "قرار تسويقي",
  risk: "إدارة المخزون وسلسلة التوريد", chart: "التحليل والأداء", profit_loss: "حساب الربح والخسارة",
};
const TYPE_EN: Record<string, string> = {
  scenario: "E-commerce Scenario", market_decision: "Marketing Decision",
  risk: "Inventory & Supply Chain Mgmt", chart: "Analytics & Performance", profit_loss: "P&L & ROI Calculation",
};
const LEVEL_AR: Record<string, string> = { beginner: "مبتدئ", intermediate: "متوسط", advanced: "متقدم" };
const LEVEL_EN: Record<string, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

const LESSON_CONTENT: Record<string, LessonContent> = {
  risk: {
    title: "إدارة المخزون — الفرق بين تاجر يكسب وتاجر يحرق فلوسه",
    storyIntro: "حمزة من تونس بدأ يبيع أونلاين بـ500 دينار. أول شهر نجح. اشترى 300 وحدة فرحان. وقفت الحملة فجأة. البضاعة قعدت في البيت. الفلوس مربوطة. ما قدرش يدفع للمورد. ما عنده فلوس يطلق حملة جديدة. المشكلة مش أنو ما باعش — المشكلة أنو ما عرفش يحسب المخزون.",
    body: "إدارة المخزون هي العمود الفقري لأي تجارة إلكترونية ناجحة.\n\nالقاعدة الذهبية: لا تشتري أكثر مما اختبرت\nقبل ما تشتري بالجملة، جرّب بكميات صغيرة وتحقق من:\n• معدل البيع اليومي — كم وحدة تبيع يومياً؟\n• مدة التخزين — كم يوم يبقى المنتج عندك؟\n• تكلفة التخزين — هل تدفع إيجاراً للمخزن؟\n\nحساب الكمية الآمنة:\nكمية آمنة = (معدل البيع اليومي) × (مدة التوريد بالأيام) × 1.5\n\nمثال:\nتبيع 5 وحدات يوم، المورد يحتاج 10 أيام\nالكمية الآمنة = 5 × 10 × 1.5 = 75 وحدة\n\nأنواع المخزون التي تقتل الأرباح:\n1. المخزون الميت: منتجات ما تبيعش — تربط فلوسك\n2. الفائض: اشتريت زيادة — تكلفة تخزين إضافية\n3. النقص: طلبية ما عندكش فيها — تخسر العميل\n\nقانون 80/20 في المخزون:\n80% من أرباحك تيجي من 20% من منتجاتك\nركّز فلوسك على هذا الـ20% فقط",
    keyPoints: [
      "لا تشتري كميات كبيرة قبل ما تختبر المنتج بكميات صغيرة",
      "احسب معدل البيع اليومي قبل ما تطلب من المورد",
      "المخزون الميت يربط فلوسك ويمنعك من الفرص الجديدة",
      "80% من أرباحك تيجي من 20% من منتجاتك — ركّز عليهم",
    ],
    visual: "risk",
    example: "تطبيق عملي — كيف تحسب الكمية الصح:\n\nعندك متجر ملابس. تبيع في المتوسط 8 قميص في اليوم.\nالمورد يحتاج 7 أيام للتوريد.\nتريد احتياطي 50%.\n\nالكمية المثالية = 8 × 7 × 1.5 = 84 قميص\nسعر القميص من المورد = 35 DT\nإجمالي الاستثمار = 84 × 35 = 2,940 DT\n\nإذا كان رأس مالك 3,000 DT، هذا يعني:\n• 98% من رأس مالك في مخزون واحد — خطير!\n• الحل: اشتري 42 قميص فقط (1,470 DT) وابقى بفلوس للحملات",
    exercises: [
      { id: "inv_calc_1", type: "calc", question: "تبيع 10 وحدات يومياً. المورد يحتاج 5 أيام. تريد احتياطي 50%. احسب الكمية المثالية للطلب.", expected: 75, tolerance: 2, explanation: "الكمية = 10 × 5 × 1.5 = 75 وحدة\n\nهذا يضمن لك مخزون كافٍ حتى لو تأخر المورد أو زاد الطلب بشكل غير متوقع." },
      { id: "inv_calc_2", type: "calc", question: "عندك 200 وحدة في المخزون. تبيع 12 وحدة يومياً. كم يوم يكفيك المخزون؟", expected: 16, tolerance: 1, explanation: "أيام المخزون = 200 ÷ 12 = 16.7 يوم ≈ 16 يوم\n\nإذا المورد يحتاج 10 أيام، يلزمك تطلب الآن لأن المخزون سيخلص قبل وصول الطلبية!" },
      { id: "inv_think_1", type: "thinking", question: "منتجك يبيع بسرعة لكن المورد يتأخر دائماً 2-3 أسابيع. كيف تحمي بيزنسك؟", keywords: ["احتياطي", "مورد بديل", "backup", "مخزون", "كمية", "emergency", "plan", "second supplier", "stock"], explanation: "الحل المحترف: ① احتفظ بمخزون احتياطي = 3 أسابيع مبيعات ② ابحث عن مورد بديل حتى لو أغلى بـ5% ③ ضع تنبيه تلقائي عند وصول المخزون لمستوى معين." },
      { id: "inv_choice_1", type: "choice", question: "باقيلك 20 وحدة ومعدل مبيعاتك 10 يوم والمورد يحتاج 15 يوم. شنو تعمل؟", options: [{ key: "a", label: "انتظر — المخزون يكفي" }, { key: "b", label: "اطلب الآن فوراً وخذ كمية أكبر من المعتاد" }, { key: "c", label: "أوقف الحملات حتى يجي المخزون الجديد" }], correctKey: "b", explanation: "20 وحدة ÷ 10/يوم = يومين فقط! والمورد يحتاج 15 يوم. عندك عجز 13 يوم.\nاطلب الآن بكمية أكبر وأوقف الحملات مؤقتاً حتى يصلك المخزون." },
    ],
  },
  profit_loss: {
    title: "الربح الحقيقي — شنو تحسب قبل ما تقول 'ربحت'؟",
    storyIntro: "يوسف باع 100 وحدة بـ150 DT كل وحدة. حسب: 100 × 150 = 15,000 DT وقال 'ربحت 15 ألف!' لكن المورد خذ 6,000. الشحن 800. الإعلانات 3,200. الباكيج 400. الربح الحقيقي = 4,600 DT — مش 15,000. يوسف نسي أن الإيرادات لا تساوي الأرباح.",
    body: "الربح الحقيقي يتحسب بطريقة واحدة فقط.\n\nمعادلة الربح الصافي:\nالربح الصافي = الإيرادات - (تكلفة المنتج + تكلفة الشحن + تكلفة الإعلان + تكلفة الباكيج + تكاليف أخرى)\n\nالتكاليف الخفية اللي ينساها أغلب البائعين:\n• عمولة منصة البيع: 2-3%\n• رسوم بوابة الدفع: 1-2.5%\n• مصاريف الإرجاع (Returns): 2-8% من الطلبيات\n• وقت العمل: ساعات الخدمة وتسيير الطلبيات\n\nROI (Return on Investment):\nROI = (الربح الصافي ÷ تكلفة الاستثمار) × 100\n\nمثال:\nاستثمرت 2,000 DT في منتج وحملة إعلانية\nربحت صافي 800 DT\nROI = (800 ÷ 2,000) × 100 = 40%\n\nهامش الربح الصحي في التجارة الإلكترونية:\n• أقل من 20%: خطر — أي مشكلة تمحو ربحك\n• 20-40%: مقبول\n• أكثر من 40%: ممتاز — عندك هامش للأخطاء والنمو",
    keyPoints: [
      "الإيرادات ≠ الأرباح — دائماً احسب التكاليف الكاملة",
      "التكاليف الخفية (عمولات، إرجاع، وقت) تأكل الهامش بصمت",
      "هامش أقل من 20% يعني أي خطأ صغير يمحو ربحك كله",
      "ROI هو المقياس الحقيقي لنجاح أي منتج أو حملة إعلانية",
    ],
    visual: "profit_loss",
    example: "حساب كامل لمنتج واحد:\n\nسعر البيع: 120 DT\n(-) تكلفة المنتج من المورد: 45 DT\n(-) تكلفة الشحن للعميل: 8 DT\n(-) تكلفة الإعلان للطلبية (CPP): 22 DT\n(-) باكيج وتغليف: 4 DT\n(-) عمولة المنصة 2%: 2.4 DT\n─────────────────────\nالربح الصافي: 120 - 81.4 = 38.6 DT\nهامش الربح: 38.6 ÷ 120 = 32%\n\nROI على الحملة:\nصرفت 500 DT إعلانات → 500 ÷ 22 = 22 طلبية\n22 طلبية × 38.6 DT = 849 DT ربح صافي\nROI = 849 ÷ 500 = 1.7x أو 70%",
    exercises: [
      { id: "pl_calc_1", type: "calc", question: "سعر البيع 80 DT. تكلفة المنتج 30 DT، شحن 8 DT، إعلان 15 DT، باكيج 3 DT. احسب هامش الربح بالنسبة المئوية.", expected: 30, tolerance: 2, explanation: "التكاليف = 30 + 8 + 15 + 3 = 56 DT\nالربح = 80 - 56 = 24 DT\nالهامش = (24 ÷ 80) × 100 = 30%\n\nهامش جيد — عندك مجال لاستيعاب أي تكلفة إضافية." },
      { id: "pl_calc_2", type: "calc", question: "استثمرت 1,000 DT في حملة. حققت 2,400 DT إيرادات. تكلفة المنتجات والشحن 1,200 DT. احسب الربح الصافي.", expected: 200, tolerance: 10, explanation: "الربح الصافي = الإيرادات - تكلفة المنتجات - تكلفة الإعلان\n= 2,400 - 1,200 - 1,000 = 200 DT\n\nROI = 200 ÷ 1,000 = 20% — مقبول لكن يمكن تحسينه." },
      { id: "pl_think_1", type: "thinking", question: "منتجك يبيع بزيادة كبيرة لكن حسابك البنكي ما يزيدش. شنو يمكن يكون السبب؟", keywords: ["تكاليف", "إعلان", "شحن", "إرجاع", "مخزون", "هامش", "حسبتش", "cost", "expenses", "return", "ads", "thin margin"], explanation: "الأسباب الشائعة: ① تكلفة إعلان عالية تأكل الهامش ② نسبة إرجاع مرتفعة ③ تكاليف خفية ما حسبتهاش ④ رأس المال مربوط في مخزون. الحل: احسب الربح الصافي لكل طلبية منفردة." },
      { id: "pl_choice_1", type: "choice", question: "منتج يبيع 50 وحدة بهامش 15%. منتج ثاني يبيع 20 وحدة بهامش 40%. أيهما أفضل؟", options: [{ key: "a", label: "الأول — يبيع أكثر" }, { key: "b", label: "الثاني — هامش أعلى" }, { key: "c", label: "يلزم تحسب الربح الإجمالي للاثنين" }], correctKey: "c", explanation: "الجواب الصح هو الحساب الكامل:\nالأول: 50 × هامش 15% × سعر البيع\nالثاني: 20 × هامش 40% × سعر البيع\nيلزمك تعرف السعر لتقارن. الهامش وحده أو الكمية وحدها ما يكفيش." },
    ],
  },
  scenario: {
    title: "قراءة السيناريو — كيف تتخذ القرار الصح في التجارة",
    storyIntro: "أميرة لقت منتج رائج على TikTok. كل الناس تشتريه. دفعت 800 DT في إعلانات واشترت 150 وحدة. بعد أسبوعين — المنتج وقف. ما باعت حتى نص ما عندها. السبب: ما قرأتش السيناريو صح. المنتج كان رائج لكن ما كانش مناسب لجمهورها وسعرها ما كانش تنافسي.",
    body: "قراءة السيناريو التجاري هي قدرتك على فهم السوق قبل ما تستثمر.\n\nالأسئلة الثلاثة الإلزامية قبل أي منتج:\n① هل هناك طلب حقيقي؟ (ليس مجرد trend يموت)\n② هل أنا قادر على التنافس؟ (السعر، الجودة، الشحن)\n③ هل هامش الربح كافٍ بعد كل التكاليف؟\n\nنموذج AIDA في التجارة الإلكترونية:\nAwareness → الإعلان يوصل للجمهور\nInterest → الصورة/الفيديو يثير الاهتمام\nDesire → الوصف يخلق الرغبة\nAction → CTA واضح يحول للشراء\n\nأنواع السيناريوهات الشائعة:\n1. Trend Product: يبيع سريع لكن يموت — ادخل بكميات صغيرة\n2. Evergreen Product: طلب ثابت — يمكنك بناء بيزنس حقيقي\n3. Seasonal Product: يبيع في موسم محدد — خطط مسبقاً\n\nFunnel Breakdown — أين يخسر أغلب البائعين:\n• CTR منخفض: الإعلان ما يجذبش — راجع الكريتيف\n• CR منخفض: الصفحة ما تقنعش — راجع الوصف والسعر\n• Return مرتفع: المنتج ما يوافقش التوقعات",
    keyPoints: [
      "اسأل 3 أسئلة دائماً: طلب حقيقي؟ قادر تتنافس؟ هامش كافٍ؟",
      "Trend Products تموت بسرعة — ادخل بكميات صغيرة واختبر",
      "Funnel الخاسر: إعلان ضعيف أو صفحة غير مقنعة أو منتج غير واضح",
      "القرار الأذكى أحياناً هو عدم الدخول في سيناريو غير مناسب",
    ],
    visual: "scenario",
    example: "تحليل سيناريو كامل قبل لونش المنتج:\n\nالمنتج: حزام رياضي متعدد الاستخدامات\nالطلب: 8,000 بحث شهري — طلب حقيقي ✓\nالمنافسة: 5 بائعين محليين بسعر 65-80 DT\nسعري: 75 DT مع شحن مجاني\nتكلفة المنتج: 28 DT + 7 DT شحن + 12 DT إعلان = 47 DT\nالهامش: (75 - 47) ÷ 75 = 37% — ممتاز ✓\n\nالقرار: مناسب للدخول\nالخطوة الأولى: اختبر بـ200 DT إعلان و20 وحدة فقط\nإذا ROAS > 2.5x — ضاعف الميزانية",
    exercises: [
      { id: "sc_choice_1", type: "choice", question: "منتج رائج على TikTok لكن هامش ربحك بعد كل التكاليف = 8%. شنو الأذكى؟", options: [{ key: "a", label: "ادخل بسرعة — الـTrend ما ينتظرش" }, { key: "b", label: "راجع السعر أو قلل التكاليف قبل الدخول" }, { key: "c", label: "تجاهل المنتج تماماً" }], correctKey: "b", explanation: "8% هامش خطير — أي مشكلة صغيرة (return، تأخير شحن، زيادة CPP) تمحو كل الربح. راجع: هل تقدر تزيد السعر؟ تقلل تكلفة المنتج؟ قبل الدخول." },
      { id: "sc_calc_1", type: "calc", question: "صرفت 400 DT في إعلانات وجبت 25 طلبية. احسب CPP (تكلفة الطلبية الواحدة).", expected: 16, tolerance: 1, explanation: "CPP = الإنفاق الإعلاني ÷ عدد الطلبيات = 400 ÷ 25 = 16 DT\n\nهذا الرقم يدخل مباشرة في حساب هامش الربح لكل منتج." },
      { id: "sc_think_1", type: "thinking", question: "صفحة منتجك عندها CTR 3% لكن Conversion Rate 0.5%. أين المشكلة وكيف تحلها؟", keywords: ["صفحة", "وصف", "سعر", "صور", "landing page", "trust", "ثقة", "شهادات", "توقعات", "product page"], explanation: "CTR 3% معناها الإعلان ينجذب الناس. لكن CR 0.5% معناها الصفحة ما تقنعهمش بالشراء.\nابحث في: جودة الصور، وضوح الوصف، الأسعار، شهادات العملاء، سياسة الإرجاع." },
      { id: "sc_think_2", type: "thinking", question: "شنو الفرق بين منتج Trend ومنتج Evergreen؟ وكيف تتعامل مع كل واحد؟", keywords: ["موسمي", "ثابت", "كمية", "صغيرة", "طويل", "قصير", "trend", "evergreen", "long term", "مستدام"], explanation: "Trend: طلب عالٍ ولكن قصير المدى — ادخل بكميات صغيرة وسرعة عالية، لا تستثمر كثيراً.\nEvergreen: طلب ثابت ومستدام — ابنِ بيزنس حقيقي، استثمر في العلامة التجارية والمخزون." },
    ],
  },
  market_decision: {
    title: "قرار التسويق — متى تزيد الميزانية ومتى تقف؟",
    storyIntro: "رياض صرف 500 DT في إعلانات أول أسبوع. النتيجة: ROAS 1.2x. خسارة. لكن رياض كمّل يصرف. 'ربما تحسّن.' بعد شهر: خسر 2,800 DT. المشكلة مش الحملة — المشكلة أنو ما عرفش يقرأ الأرقام ويقرر متى يوقف.",
    body: "القرار التسويقي الصح ليس الإنفاق الأكثر — بل الإنفاق الأذكى.\n\nالأرقام التي يلزمك تعرفها كل يوم:\n• ROAS: الإيراد ÷ الإنفاق (هدفك 3x كحد أدنى)\n• CPP: تكلفة الطلبية الواحدة (يلزم يكون أقل من هامشك)\n• CTR: نسبة النقر على الإعلان (أقل من 1% = كريتيف ضعيف)\n• CR: نسبة التحويل على الصفحة (أقل من 1% = صفحة ضعيفة)\n\nقاعدة التصعيد الآمن:\n• ROAS < 2x: أوقف الحملة وراجع الكريتيف\n• ROAS 2x-3x: ثبّت الميزانية واستمر في الاختبار\n• ROAS > 3x: زد الميزانية 30% كل 3 أيام\n• ROAS > 5x: تصعيد قوي — هذا المنتج الرابح\n\nأخطاء التسويق الأكثر تكلفة:\n• الاستمرار في حملة خاسرة أملاً في التحسن\n• تصعيد ميزانية قبل الاستقرار (24-48 ساعة على الأقل)\n• اختبار 10 متغيرات في نفس الوقت — لا تعرف ما يعمل\n• مقارنة ROAS يوم بيوم — انظر للأسبوع كامل",
    keyPoints: [
      "ROAS < 2x: أوقف — ROAS 2-3x: ثبّت — ROAS > 3x: صعّد",
      "CPP يلزم يكون دائماً أقل من هامش الربح للطلبية",
      "اختبر متغير واحد في كل مرة لتعرف ما يعمل فعلاً",
      "انظر للأداء أسبوعياً ولا تتخذ قرارات بناءً على يوم واحد",
    ],
    visual: "market_decision",
    example: "تصعيد آمن خطوة بخطوة:\n\nاليوم 1-3: ميزانية 50 DT/يوم → ROAS 2.8x\nاليوم 4: أضف 30% → 65 DT/يوم → ROAS 3.2x\nاليوم 7: أضف 30% → 85 DT/يوم → ROAS 3.5x\nاليوم 10: أضف 30% → 110 DT/يوم → ROAS 4.1x\n\nهذا هو التصعيد الآمن: خطوة خطوة مع مراقبة الأرقام.\nلو ROAS وقف عند 2x في أي مرحلة — ثبّت ولا تزد.",
    exercises: [
      { id: "md_calc_1", type: "calc", question: "صرفت 300 DT في الإعلانات وحققت 900 DT إيرادات. احسب ROAS.", expected: 3, tolerance: 0.1, explanation: "ROAS = الإيرادات ÷ الإنفاق الإعلاني = 900 ÷ 300 = 3x\n\nهذا الحد الأدنى المقبول. إذا تكاليف المنتج والشحن = 50% من الإيرادات، ربحك الصافي = 150 DT." },
      { id: "md_choice_1", type: "choice", question: "حملتك عندها ROAS 1.5x بعد 5 أيام. شنو الأذكى؟", options: [{ key: "a", label: "زد الميزانية — الأرقام ستتحسن" }, { key: "b", label: "أوقف واختبر كريتيف أو جمهور جديد" }, { key: "c", label: "انتظر أسبوعين قبل القرار" }], correctKey: "b", explanation: "ROAS 1.5x بعد 5 أيام يعني تخسر فلوس. لا تزد الميزانية على حملة خاسرة. الحل: أوقف وجرب كريتيف مختلف، جمهور مختلف، أو صفحة مختلفة." },
      { id: "md_think_1", type: "thinking", question: "حملتك تشتغل بزيادة في عطلة نهاية الأسبوع وبتراجع أيام الأسبوع. شنو تعمل؟", keywords: ["جدول", "ميزانية", "وقت", "أيام", "schedule", "dayparting", "budget", "weekend", "peak", "timing"], explanation: "هذا Dayparting — تخصيص الميزانية حسب أوقات الذروة. الحل: جدول ميزانية أعلى في الجمعة-الأحد وأقل أيام الأسبوع. Meta وTikTok يتيحان هذا الخيار مباشرة." },
      { id: "md_choice_2", type: "choice", question: "عندك 3 إعلانات: الأول ROAS 4x، الثاني 2.1x، الثالث 0.9x. كيف توزع ميزانيتك؟", options: [{ key: "a", label: "وزّع الميزانية بالتساوي على الثلاثة" }, { key: "b", label: "أوقف الثالث، ثبّت الثاني، صعّد الأول" }, { key: "c", label: "أوقف الأول والثاني وركّز على الثالث لأنه يحتاج وقت" }], correctKey: "b", explanation: "المنهج الصح: ① أوقف الخاسر (0.9x) ② ثبّت المقبول (2.1x) مع اختبار تحسينات ③ صعّد الرابح (4x) — خصص 70-80% من الميزانية للإعلان الرابح." },
    ],
  },
  chart: {
    title: "قراءة الأرقام — التحليل اللي يحول البيانات لنجاح",
    storyIntro: "فريدة تبيع منتجاتها أونلاين. تفوت على الداشبورد كل يوم. ترى أرقام كثيرة. ما تفهمش شنو تعمل بيها. صديقتها تصرف نفس الميزانية تماماً. الفرق الوحيد: صديقتها تفهم الأرقام وتتخذ قرارات بناءً عليها. نهاية الشهر — فارق 40% في الأرباح.",
    body: "البيانات بدون فهم = ضجيج. البيانات مع فهم = قرارات رابحة.\n\nالمؤشرات الأساسية (KPIs) للتجارة الإلكترونية:\n\nCTR (Click-Through Rate):\n= (عدد النقرات ÷ عدد مشاهدات الإعلان) × 100\nهدفك: 2-5% على Meta — أقل من 2% يعني كريتيف ضعيف\n\nCR (Conversion Rate):\n= (عدد الشراء ÷ عدد زيارات الصفحة) × 100\nهدفك: 1-3% على الأقل. أقل من 1% = صفحة مشكلة\n\nAOV (Average Order Value):\n= إجمالي الإيرادات ÷ عدد الطلبيات\nكلما ارتفع (upsell، bundle) كلما تحسّن ROAS تلقائياً\n\nCAC (Customer Acquisition Cost):\n= إجمالي الإنفاق التسويقي ÷ عدد العملاء الجدد\nيلزم يكون أقل من قيمة العميل مدى الحياة (LTV)\n\nكيف تقرأ Dashboard بشكل احترافي:\n1. ابدأ بـROAS — هل الحملة مربحة؟\n2. إذا ROAS منخفض، انظر CTR — هل الإعلان يجذب؟\n3. إذا CTR جيد، انظر CR — هل الصفحة تقنع؟\n4. إذا CR جيد، انظر AOV — هل الأسعار كافية؟",
    keyPoints: [
      "CTR يقيس قوة الإعلان — CR يقيس قوة الصفحة — ROAS يقيس الربحية",
      "اقرأ الداشبورد بترتيب: ROAS → CTR → CR → AOV",
      "ارتفاع AOV يحسّن ROAS تلقائياً — أضف Upsell وBundle",
      "البيانات الأسبوعية أدق من اليومية — لا تتخذ قرارات بيوم واحد",
    ],
    visual: "chart",
    example: "تشخيص مشكلة حملة بالأرقام:\n\nحملتك:\n• الإنفاق: 600 DT\n• المشاهدات: 40,000\n• النقرات: 280 → CTR = 0.7% (منخفض جداً)\n• الشراء: 12 → CR على الصفحة = 4.3% (ممتاز)\n• الإيرادات: 1,200 DT → ROAS = 2x\n\nالتشخيص: CTR 0.7% = الإعلان ضعيف لا الصفحة.\nلو رفعنا CTR لـ2.5%: نقرات = 1,000 → 43 طلبية → ROAS 7.2x!\n\nالحل الواحد: راجع الكريتيف — الصورة، الفيديو، وعنوان الإعلان.",
    exercises: [
      { id: "ch_calc_1", type: "calc", question: "إعلانك حصل 50,000 مشاهدة و1,500 نقرة. احسب CTR بالنسبة المئوية.", expected: 3, tolerance: 0.1, explanation: "CTR = (1,500 ÷ 50,000) × 100 = 3%\n\nممتاز! CTR 3% يعني الكريتيف قوي ويجذب الجمهور المستهدف." },
      { id: "ch_calc_2", type: "calc", question: "صفحة منتجك حصلت 800 زيارة وأكملت 16 منها الشراء. احسب Conversion Rate.", expected: 2, tolerance: 0.1, explanation: "CR = (16 ÷ 800) × 100 = 2%\n\nمعدل مقبول جيد. إذا رفعته لـ3% بدون زيادة الإنفاق — نفس الإيرادات تزيد 50%!" },
      { id: "ch_think_1", type: "thinking", question: "ROAS حملتك 1.8x. CTR 4%. CR 0.4%. أين المشكلة وما هو الحل؟", keywords: ["صفحة", "landing page", "conversion", "وصف", "سعر", "trust", "ثقة", "صور", "page", "trust"], explanation: "CTR 4% ممتاز — الإعلان قوي. المشكلة في CR 0.4% — الصفحة لا تقنع.\nافحص: جودة الصور، وضوح الوصف، السعر مقارنة بالمنافسين، شهادات العملاء، سياسة الإرجاع." },
      { id: "ch_choice_1", type: "choice", question: "قيمة الطلبية المتوسطة AOV عندك 90 DT. تريد تحسّن ROAS. شنو أفضل خطوة؟", options: [{ key: "a", label: "زد ميزانية الإعلانات" }, { key: "b", label: "أضف منتج تكميلي كـBundle أو Upsell بـ30-40 DT" }, { key: "c", label: "خفّض السعر لتجيب زبائن أكثر" }], correctKey: "b", explanation: "رفع AOV من 90 لـ125 DT (+Upsell) يعني نفس CPP لكن إيراد أعلى → ROAS يرتفع تلقائياً.\nتخفيض السعر يقلل الهامش. زيادة الإنفاق بدون تحسين AOV لا تحل المشكلة الجذرية." },
    ],
  },
};

// AI responses that use lesson body + example content as context
const AI_CONTEXTUAL: Record<string, string[]> = {
  risk: [
    "القاعدة الذهبية في المخزون:\n\nما تشتريش بالجملة قبل ما تختبر بكميات صغيرة. تصوّر عندك 3,000 DT رأس مال — اشترى منتج واحد بكل الفلوس وما باعش. خلّصت. لكن لو جربت بـ500 DT أول — تعرف إذا المنتج يبيع قبل ما تستثمر أكثر.",
    "Reorder Point — متى بالضبط تطلب من المورد:\n\nReorder Point = (معدل البيع اليومي) × (مدة توريد المورد بالأيام)\n\nمثال: تبيع 8 يوم، المورد يحتاج 10 أيام → اطلب عند وصول المخزون لـ80 وحدة.\n\nإذا انتظرت حتى يخلص المخزون — ستخسر 10 أيام مبيعات.",
    "المخزون الميت — أسوأ عدو لرأس مالك:\n\nكل وحدة مش بتبيع هي فلوس مجمّدة.\n• ما تقدرش تطلق حملة جديدة\n• ما تقدرش تجرب منتج ثاني\n• تدفع تكلفة تخزين بلاش\n\nالحل: راقب معدل دوران المخزون شهرياً. أي منتج ما تحركش 30 يوم — خفّض سعره أو وقف الحملة.",
    "قانون 80/20 في التجارة الإلكترونية:\n\n80% من أرباحك تيجي من 20% من منتجاتك.\n\nهذا يعني: ركّز فلوسك ومجهودك على هذا الـ20%. الباقي إما يشتغل من تلقاء نفسه أو تتخلص منه بتخفيض.",
    "الفرق بين تاجر يكسب وتاجر يخسر:\n\nالخاسر: يشتري زيادة لأن المورد عطاه خصم كمية.\nالرابح: يشتري بناءً على معدل البيع الفعلي فقط.\n\nالخصم على الكمية لا يساوي شيئاً إذا المنتج قعد 3 أشهر في المخزون.",
  ],
  profit_loss: [
    "الإيرادات ≠ الأرباح — هذا الفرق يكلّف الكثيرين كل شيء:\n\nتاجر باع 100 وحدة × 150 DT = 15,000 DT.\nفرح وقال 'ربحت 15 ألف!'\nبعدها حسب: مورد 6,000 + شحن 800 + إعلان 3,200 + باكيج 400 = 10,400 DT تكاليف.\nالربح الحقيقي = 4,600 DT — مش 15,000.",
    "ROI هو المقياس الحقيقي للنجاح:\n\nROI = (الربح الصافي ÷ تكلفة الاستثمار) × 100\n\nاستثمرت 2,000 DT → ربحت 800 DT صافي → ROI = 40%\n\nهذا الرقم يخبرك بكفاءة كل دينار تستثمره. المقارنة بين المنتجات والحملات تصير دقيقة فقط بالـROI.",
    "التكاليف الخفية اللي ينساها 90% من البائعين:\n\n• عمولة المنصة: 2-3% من كل بيع\n• رسوم بوابة الدفع: 1-2.5%\n• مصاريف الإرجاع: 2-8% من الطلبيات\n• وقت التسيير: ساعات العمل اليومية\n\nاحسب كل هذا قبل ما تقرر الدخول في أي منتج.",
    "هامش الربح الصحي في التجارة الإلكترونية:\n\n• أقل من 15%: خطر — أي مشكلة تمحو ربحك\n• 15-30%: مقبول — يمكن تحسينه\n• 30-50%: جيد — عندك هامش للأخطاء\n• أكثر من 50%: ممتاز — ابنِ عليه\n\nالهامش المنخفض يجعلك تعتمد على الكمية — وهذا يتطلب إعلانات ضخمة.",
    "CPP (Cost Per Purchase) — الرقم اللي يحدد مصير حملتك:\n\nCPP = إجمالي الإنفاق الإعلاني ÷ عدد الطلبيات\n\nCPP يلزم يكون دائماً أقل من هامش ربحك للطلبية الواحدة.\n\nإذا هامش ربحك 50 DT والـCPP وصل 55 DT — تخسر 5 DT على كل بيعة.",
  ],
  scenario: [
    "سر التجار الناجحين في التجارة الإلكترونية:\n\nهم لا يطلقون منتج قبل 3 أسئلة:\n① هل هناك طلب حقيقي؟ (ليس مجرد Trend يموت)\n② هل أنا قادر على التنافس؟ (سعر، جودة، شحن)\n③ هل هامش الربح كافٍ بعد كل التكاليف؟\n\nالـ3 أسئلة يوفّروا عليك خسائر كبيرة.",
    "Trend Product vs Evergreen — الفرق الجوهري:\n\nTrend: طلب عالٍ لكن قصير — ادخل بسرعة وكميات صغيرة.\nEvergreen: طلب ثابت ومستدام — ابنِ بيزنس حقيقي.\n\nالخطأ الشائع: يشتري تاجر 300 وحدة Trend Product — يموت الـTrend قبل ما يبيع.",
    "Funnel Breakdown — أين يتسرب المال:\n\nCTR منخفض (< 1%): الإعلان ما يجذبش — راجع الكريتيف والصور.\nCR منخفض (< 1%): الصفحة ما تقنعش — راجع الوصف والسعر.\nReturn مرتفع (> 8%): المنتج ما يوافقش التوقعات.\n\nكل مشكلة لها مكان واضح في الـFunnel — ابحث فيه.",
    "قراءة السوق قبل الدخول — الخطوات العملية:\n\n① تحقق من الطلب: Google Trends، بحث Meta، مجموعات فيسبوك\n② قدّر التنافسية: شوف المنافسين، أسعارهم، تقييماتهم\n③ احسب الهامش: (سعر البيع - تكلفة المنتج - شحن - CPP متوقع) ÷ سعر البيع\n④ اختبر بكميات صغيرة: 20-30 وحدة + 200 DT إعلان أولاً",
    "الصبر سلاح التاجر الذكي:\n\nكل منتج جديد يلزمه فترة اختبار — عادةً 7-14 يوم.\nلا تحكم على الحملة من اليوم الأول أو الثاني.\n\nلكن بعد 7 أيام: إذا ROAS < 2x — راجع. إذا ROAS > 3x — صعّد الميزانية بثقة.",
  ],
  market_decision: [
    "الإنفاق الأذكى مش الإنفاق الأكثر:\n\nتاجر أول صرف 2,800 DT في حملة خاسرة لأنه استمر أملاً في التحسن.\nالقاعدة: بعد 5 أيام ROAS < 2x — أوقف وراجع. ما تكملش تصرف على حملة تخسر.",
    "ROAS — المقياس الأساسي للقرار التسويقي:\n\n• ROAS < 2x: أوقف الحملة وراجع الكريتيف\n• ROAS 2x-3x: ثبّت الميزانية واستمر في الاختبار\n• ROAS > 3x: زد الميزانية 30% كل 3 أيام\n• ROAS > 5x: تصعيد قوي — هذا المنتج الرابح\n\nلا تصعّد حملة قبل 24-48 ساعة من استقرارها.",
    "الـA/B Testing — الطريقة الصحيحة للاختبار:\n\nاختبر متغير واحد في كل مرة:\n• كريتيف A vs كريتيف B\n• جمهور A vs جمهور B\n• سعر X vs سعر X+10 DT\n\nإذا اختبرت 5 متغيرات في نفس الوقت — ما تعرفش أيهم سبب النجاح أو الفشل.",
    "Dayparting — توزيع الميزانية حسب الوقت:\n\nإذا حملتك تشتغل بزيادة في عطلة نهاية الأسبوع:\n• الجمعة-الأحد: ميزانية مرتفعة\n• الاثنين-الخميس: ميزانية أقل\n\nMeta وTikTok Ads يتيحان هذا مباشرة. تحسين بسيط يرفع ROAS بـ15-25%.",
    "توزيع الميزانية بين الإعلانات المتعددة:\n\nإعلان ROAS 4x: 70-80% من الميزانية\nإعلان ROAS 2x: 15-20% للاختبار والتحسين\nإعلان ROAS < 1x: أوقفه فوراً\n\nالمبتدئ يوزع بالتساوي. المحترف يركّز المال على الرابح.",
  ],
  chart: [
    "قراءة الداشبورد بشكل احترافي:\n\nابدأ بـROAS — هل الحملة مربحة أصلاً؟\nإذا منخفض: انظر CTR — هل الإعلان يجذب الناس؟\nإذا CTR جيد: انظر CR — هل الصفحة تقنع بالشراء؟\nإذا CR جيد: انظر AOV — هل الأسعار كافية؟\n\nهذا الترتيب يوفّر عليك ساعات من التحليل العشوائي.",
    "CTR — مقياس قوة الإعلان:\n\nCTR = (النقرات ÷ المشاهدات) × 100\n\nهدفك على Meta: 2-5%\n• CTR < 1%: كريتيف ضعيف — غيّر الصورة أو الفيديو\n• CTR 1-2%: مقبول — حسّن النص والـCTA\n• CTR > 3%: ممتاز — الكريتيف يعمل\n\nالكريتيف هو أهم متغير في أداء الإعلان.",
    "AOV (Average Order Value) — رفعه يحسّن كل شيء:\n\nAOV = إجمالي الإيرادات ÷ عدد الطلبيات\n\nإذا رفعت AOV من 90 لـ130 DT بـUpsell أو Bundle:\n• نفس CPP → إيراد أعلى → ROAS يرتفع تلقائياً\n• نفس الإنفاق الإعلاني → ربح أعلى\n\nرفع AOV هو أقوى طريقة لتحسين الربحية بدون زيادة الميزانية.",
    "Conversion Rate — الرقم اللي يحدد كفاءة صفحتك:\n\nCR = (عدد الشراء ÷ عدد الزيارات) × 100\nهدفك: 1-3% على الأقل\n\nإذا CR منخفض مع CTR جيد — المشكلة في:\n• جودة صور المنتج\n• وضوح الوصف والفوائد\n• السعر مقارنة بالمنافسين\n• غياب شهادات العملاء (Social Proof)",
    "البيانات الأسبوعية أدق من اليومية:\n\nيوم واحد يمكن يكون استثناء — عيد، حدث، مشكلة تقنية.\nالأسبوع يعطيك نمط حقيقي.\n\nالمبتدئ يتخذ قرارات بناءً على يوم واحد.\nالمحترف ينظر للـ7 أيام كوحدة قرار واحدة.",
  ],
};

function GlassCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const c = useColors();
  return (
    <div className={`rounded-3xl ${className}`} style={{ background: c.card, backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", border: `1px solid ${c.cardBorder}`, boxShadow: c.cardShadow }}>
      {children}
    </div>
  );
}

// ─── LESSON VISUAL COMPONENTS ─────────────────────────────────────────────
function RiskViz() {
  const c = useColors();
  const levels = [
    { label: "مخزون كافي", pct: 85, color: "#1c7c35", bg: "rgba(28,124,53,0.12)" },
    { label: "تحذير", pct: 32, color: "#ff9f0a", bg: "rgba(255,159,10,0.12)" },
    { label: "نفذ", pct: 5, color: "#c0392b", bg: "rgba(192,57,43,0.12)" },
  ];
  return (
    <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>مستويات المخزون — الإشارات الثلاث</p>
      <div className="flex flex-col gap-2">
        {levels.map((lv, i) => (
          <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12, duration: 0.35 }}
            className="flex items-center gap-2">
            <p className="text-[10px] font-bold w-16 shrink-0" style={{ color: lv.color }}>{lv.label}</p>
            <div className="flex-1 h-5 rounded-full overflow-hidden" style={{ background: c.sectionBorder }}>
              <motion.div initial={{ width: 0 }} animate={{ width: `${lv.pct}%` }} transition={{ delay: 0.3 + i * 0.1, duration: 0.7, ease: "easeOut" }}
                className="h-full rounded-full flex items-center justify-end pr-2"
                style={{ background: lv.bg, border: `1px solid ${lv.color}30` }}>
                <span style={{ fontSize: 9, fontWeight: 700, color: lv.color }}>{lv.pct}%</span>
              </motion.div>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="text-[9px] mt-2 text-center" style={{ color: c.textSub }}>أقل من 20% = اطلب من المورد فوراً</p>
    </div>
  );
}

function LeverageViz() {
  const c = useColors();
  const items = [
    { label: "سعر البيع", val: 120, color: "rgba(28,28,30,0.82)", pct: 100 },
    { label: "تكلفة المنتج", val: 45, color: "rgba(192,57,43,0.65)", pct: 37 },
    { label: "شحن + إعلان", val: 30, color: "rgba(255,159,10,0.65)", pct: 25 },
    { label: "الربح الصافي", val: 45, color: "rgba(28,124,53,0.80)", pct: 37 },
  ];
  return (
    <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>تحليل الربح — كيف يتوزع كل دينار</p>
      <div className="flex items-end gap-2 h-20 mb-2">
        {items.map((item, i) => (
          <div key={i} className="flex flex-col items-center justify-end flex-1 gap-1">
            <p className="text-[8px] font-bold tabular-nums text-center" style={{ color: c.textSub }}>{item.val} DT</p>
            <motion.div initial={{ height: 0 }} animate={{ height: `${(item.pct / 100) * 64}px` }}
              transition={{ duration: 0.6, delay: i * 0.12, ease: "easeOut" }}
              className="w-full rounded-t-lg" style={{ background: item.color, minHeight: 4 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        {items.map((item, i) => (
          <p key={i} className="flex-1 text-[8px] font-semibold text-center" style={{ color: c.textSub }}>{item.label}</p>
        ))}
      </div>
      <p className="text-[9px] mt-2 text-center" style={{ color: "#1c7c35" }}>هامش 37% — ممتاز، عندك مجال للخطأ</p>
    </div>
  );
}

function CandlestickViz() {
  const c = useColors();
  const stages = [
    { label: "زيارة", val: 1000, color: "rgba(28,28,30,0.75)", pct: 100 },
    { label: "نظر المنتج", val: 420, color: "rgba(90,90,200,0.65)", pct: 42 },
    { label: "أضاف للسلة", val: 130, color: "rgba(255,159,10,0.75)", pct: 13 },
    { label: "اشترى", val: 28, color: "rgba(28,124,53,0.85)", pct: 2.8 },
  ];
  return (
    <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>قمع التحويل — من زيارة لشراء</p>
      <div className="flex flex-col gap-1.5">
        {stages.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, scaleX: 0 }} animate={{ opacity: 1, scaleX: 1 }}
            transition={{ delay: i * 0.12, duration: 0.45, ease: "easeOut" }}
            style={{ transformOrigin: "right" }}
            className="flex items-center gap-2">
            <p className="text-[9px] font-semibold w-16 shrink-0 text-right" style={{ color: c.textSub }}>{s.label}</p>
            <div className="flex-1 h-5 rounded-lg overflow-hidden" style={{ background: "rgba(142,142,147,0.10)" }}>
              <div className="h-full rounded-lg flex items-center px-2"
                style={{ width: `${s.pct}%`, background: s.color, minWidth: 28 }}>
                <span style={{ fontSize: 8, fontWeight: 700, color: "white" }}>{s.val.toLocaleString()}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="text-[9px] mt-2 text-center" style={{ color: c.textSub }}>CR = 2.8% — حسّن صفحة المنتج لرفع هذا الرقم</p>
    </div>
  );
}

function MarketDecisionViz() {
  const c = useColors();
  const states = [
    { roas: "ROAS > 3x", action: "صعّد الميزانية", color: "#1c7c35", bg: "rgba(28,124,53,0.08)", border: "rgba(28,124,53,0.25)" },
    { roas: "ROAS 2x-3x", action: "ثبّت واستمر", color: "#8e5e00", bg: "rgba(200,130,0,0.08)", border: "rgba(200,130,0,0.25)" },
    { roas: "ROAS < 2x", action: "أوقف وراجع", color: "#c0392b", bg: "rgba(192,57,43,0.08)", border: "rgba(192,57,43,0.25)" },
  ];
  return (
    <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>قرارات الحملة بناءً على ROAS</p>
      <div className="flex flex-col gap-2">
        {states.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1, duration: 0.35 }}
            className="flex items-center justify-between px-3 py-2 rounded-xl"
            style={{ background: s.bg, border: `1px solid ${s.border}` }}>
            <p className="text-xs font-bold" style={{ color: s.color }}>{s.roas}</p>
            <p className="text-[10px] font-semibold" style={{ color: s.color }}>{s.action}</p>
          </motion.div>
        ))}
      </div>
      <p className="text-[9px] mt-2 text-center" style={{ color: c.textSub }}>راقب ROAS يومياً وخذ القرار بعد 3 أيام على الأقل</p>
    </div>
  );
}

function TrendViz() {
  const c = useColors();
  const weeks = ["أ1", "أ2", "أ3", "أ4", "أ5", "أ6"];
  const sales = [12, 19, 17, 31, 28, 44];
  const maxVal = 50;
  const W = 120; const H = 70;
  const pts = sales.map((v, i) => {
    const x = 10 + i * ((W - 20) / (sales.length - 1));
    const y = H - (v / maxVal) * (H - 8) - 4;
    return { x, y, v };
  });
  const polyline = pts.map(p => `${p.x},${p.y}`).join(" ");
  const areaPath = `M${pts[0]!.x},${H} ` + pts.map(p => `L${p.x},${p.y}`).join(" ") + ` L${pts[pts.length - 1]!.x},${H} Z`;
  return (
    <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>المبيعات الأسبوعية — نمو مستدام</p>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(28,124,53,0.22)" />
            <stop offset="100%" stopColor="rgba(28,124,53,0)" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#salesGrad)" />
        <motion.polyline points={polyline} fill="none" stroke="rgba(28,124,53,0.80)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: "easeInOut" }} />
        {pts.map((p, i) => (
          <motion.circle key={i} cx={p.x} cy={p.y} r="2.5"
            fill={i === pts.length - 1 ? "rgba(28,124,53,1)" : "rgba(28,124,53,0.55)"}
            initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.9 + i * 0.06 }} />
        ))}
        {pts.map((p, i) => (
          <motion.text key={`lbl-${i}`} x={p.x} y={H + 9} fontSize="5.5" textAnchor="middle"
            fill={c.textSub} fontWeight="600"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }}>
            {weeks[i]}
          </motion.text>
        ))}
      </svg>
      <p className="text-[9px] text-center mt-2" style={{ color: "#1c7c35" }}>+267% نمو خلال 6 أسابيع — بيانات حقيقية من متجر ناجح</p>
    </div>
  );
}

const LESSON_VISUALS: Record<string, () => React.JSX.Element> = {
  risk: RiskViz,
  profit_loss: LeverageViz,
  scenario: CandlestickViz,
  market_decision: MarketDecisionViz,
  chart: TrendViz,
};

function AskAI({ topic, lessonTitle, lessonBody, lessonExample, onClose, t, isRTL }: {
  topic: string; lessonTitle?: string; lessonBody: string; lessonExample: string;
  onClose: () => void; t: (k: any) => string; isRTL: boolean;
}) {
  const c = useColors();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [thinking, setThinking] = useState(false);

  const getLocalFallback = (q: string): string => {
    const lower = q.toLowerCase().trim();
    const responses = AI_CONTEXTUAL[topic] ?? AI_CONTEXTUAL["scenario"]!;
    const greetings = ["hi", "hello", "hey", "مرحبا", "هلا", "سلام", "هاي", "allo", "wlek", "يا"];
    if (greetings.some((g) => lower.includes(g)) && lower.length < 20) {
      return isRTL
        ? `مرحبا! أنا هنا نساعدك في هذا الدرس. شنوّا تبي تفهم؟`
        : `Hello! I'm here to help you with this lesson. What would you like to understand better?`;
    }
    const keywordMap: Record<string, number> = {
      "مخزون": 0, "stock": 0, "خزون": 0, "كمية": 0, "quantity": 0, "مورد": 0,
      "supplier": 0, "reorder": 0, "مخزن": 0, "وحدة": 0, "order point": 0,
      "ربح": 1, "profit": 1, "خسارة": 1, "loss": 1, "roi": 1, "هامش": 1,
      "margin": 1, "cpp": 1, "تكلفة": 1, "احسب": 1, "calculate": 1, "إيرادات": 1,
      "revenue": 1, "صافي": 1, "net": 1, "فلوس": 1, "قداش": 1, "حساب": 1,
      "منتج": 2, "product": 2, "سيناريو": 2, "scenario": 2, "trend": 2,
      "ترند": 2, "evergreen": 2, "funnel": 2, "فانيل": 2, "طلب": 2, "demand": 2,
      "إعلان": 3, "ads": 3, "roas": 3, "ctr": 3, "conversion": 3, "cr": 3,
      "داشبورد": 3, "dashboard": 3, "ميزانية": 3, "budget": 3, "حملة": 3, "campaign": 3,
      "aov": 4, "kpi": 4, "analytics": 4, "تحليل": 4, "أرقام": 4, "بيانات": 4,
      "data": 4, "metric": 4, "performance": 4, "أداء": 4,
    };
    for (const [kw, idx] of Object.entries(keywordMap)) {
      if (lower.includes(kw) && responses[idx]) return responses[idx]!;
    }
    const pick = lower.length % responses.length;
    return responses[pick] ?? responses[0]!;
  };

  const getContextualAnswer = async (q: string): Promise<string> => {
    try {
      const r = await fetch("/api/openai/lesson-ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          topic,
          userLevel: localStorage.getItem("velora_level") ?? "beginner",
          question: q,
          lessonTitle: lessonTitle ?? "",
          lessonContent: String(lessonBody ?? "").slice(0, 1200),
          lessonExample: String(lessonExample ?? "").slice(0, 400),
          lang: localStorage.getItem("velora_lang") ?? "tn",
        }),
      });
      if (r.ok) {
        const data = await r.json();
        if (data.answer && data.answer.length > 10) return data.answer;
      }
    } catch {}
    return getLocalFallback(q);
  };

  const handleSend = async () => {
    if (!question.trim()) return;
    setThinking(true);
    setAnswer("");
    const q = question;
    setQuestion("");
    const ans = await getContextualAnswer(q);
    setAnswer(ans);
    setThinking(false);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col justify-end items-center"
      style={{ background: "rgba(0,0,0,0.28)", backdropFilter: "blur(6px)" }}>
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 260 }}
        className="w-full max-w-[430px] rounded-t-[2.5rem] px-5 pt-6 pb-10"
        style={{ background: c.card, backdropFilter: "blur(40px)", borderTop: `1px solid ${c.headerBorder}`, boxShadow: "0 -20px 80px rgba(0,0,0,0.18)" }}
        dir={isRTL ? "rtl" : "ltr"}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-base font-bold" style={{ color: c.text }}>{t("ask_ai")}</p>
            <p className="text-xs mt-0.5" style={{ color: c.textSub }}>{isRTL ? "اسأل عن أي شيء في هذا الدرس" : "Ask anything about this lesson"}</p>
          </div>
          <motion.button onClick={onClose} whileTap={{ scale: 0.9 }} className="px-3 py-1.5 rounded-xl text-xs font-bold" style={{ background: c.btnMuted, color: c.textSub }}>
            {t("ask_ai_close")}
          </motion.button>
        </div>

        {answer && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl p-4 mb-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: c.textSub }}>AI</p>
            <p className="text-sm leading-relaxed" style={{ color: c.text }}>{answer}</p>
          </motion.div>
        )}
        {thinking && (
          <div className="rounded-2xl p-4 mb-4 flex items-center gap-3" style={{ background: c.section }}>
            <div className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: c.sectionBorder, borderTopColor: c.textSub }} />
            <p className="text-sm" style={{ color: c.textSub }}>{t("ask_ai_thinking")}</p>
          </div>
        )}

        <div className="flex gap-2">
          <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder={t("ask_ai_placeholder")} className="flex-1 px-4 py-3 rounded-2xl text-sm outline-none"
            style={{ background: c.inputBg, border: `1px solid ${c.inputBorder}`, color: c.text }} />
          <motion.button onClick={handleSend} disabled={!question.trim() || thinking} whileTap={{ scale: 0.93 }}
            className="px-4 py-3 rounded-2xl text-sm font-bold"
            style={{ background: question.trim() && !thinking ? c.btn : c.btnMuted, color: question.trim() && !thinking ? c.btnText : c.textSub }}>
            {t("ask_ai_send")}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

type ExerciseState = { userInput: string; submitted: boolean; correct: boolean | null };

export default function Questions() {
  const { t, isRTL, lang } = useLanguage();
  const c = useColors();
  const { triggerLock } = useFeatureLock();
  const { isActive } = useSubscription();
  const [questions, setQuestions] = useState<QuestionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [phase, setPhase] = useState<Phase>("list");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [exerciseStates, setExerciseStates] = useState<ExerciseState[]>([]);
  const [currentExerciseIdx, setCurrentExerciseIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>("lessons");
  const [showAI, setShowAI] = useState(false);
  const [examPending, setExamPending] = useState(() => {
    try { return localStorage.getItem("velora_exam_pending") === "1"; } catch { return false; }
  });
  const [examSkipsLeft, setExamSkipsLeft] = useState(() => {
    try { const v = localStorage.getItem("velora_exam_skips"); return v !== null ? parseInt(v) : 3; } catch { return 3; }
  });
  const [retryType, setRetryType] = useState<string | null>(null);
  const [evaluatingExercise, setEvaluatingExercise] = useState(false);
  const [exerciseFeedback, setExerciseFeedback] = useState<string | null>(null);

  const userLevel = localStorage.getItem("velora_level") ?? "beginner";
  const typeLabel = (type: string) => lang === "tn" ? (TYPE_AR[type] ?? type) : (TYPE_EN[type] ?? type);
  const levelLabel = (level: string) => lang === "tn" ? (LEVEL_AR[level] ?? level) : (LEVEL_EN[level] ?? level);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/questions", { credentials: "include" });
      const data = await r.json();
      if (r.ok && Array.isArray(data)) {
        setQuestions(data);
        if (data.length < 50) { setGenerating(true); fetch("/api/questions/init-batch", { method: "POST", credentials: "include" }).catch(() => {}); }
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!generating) return;
    const iv = setInterval(async () => {
      try {
        const r = await fetch("/api/questions", { credentials: "include" });
        const data = await r.json();
        if (r.ok && Array.isArray(data)) {
          setQuestions(data);
          if (data.length >= 50) { setGenerating(false); clearInterval(iv); }
        }
      } catch {}
    }, 4000);
    return () => clearInterval(iv);
  }, [generating]);

  const answered = questions.filter((q) => q.answered);
  const unanswered = questions.filter((q) => !q.answered);
  const correct = answered.filter((q) => q.isCorrect).length;
  const score = answered.length > 0 ? Math.round((correct / answered.length) * 100) : 0;

  const topicStats: Record<string, { correct: number; total: number }> = {};
  for (const q of answered) {
    if (!topicStats[q.type]) topicStats[q.type] = { correct: 0, total: 0 };
    topicStats[q.type]!.total++;
    if (q.isCorrect) topicStats[q.type]!.correct++;
  }
  const chartData = Object.entries(topicStats).map(([type, s]) => ({
    name: lang === "tn" ? (TYPE_AR[type] ?? type).slice(0, 5) : (TYPE_EN[type] ?? type).slice(0, 6),
    fullName: typeLabel(type), type,
    score: Math.round((s.correct / s.total) * 100),
    good: s.correct / s.total >= 0.6,
  }));
  const weakTopics = chartData.filter((d) => !d.good);

  const startLevelIndex = { beginner: 0, intermediate: 20, advanced: 40 }[userLevel] ?? 0;

  const getLessonContent = (type: string): LessonContent =>
    LESSON_CONTENT[type] ?? LESSON_CONTENT["scenario"]!;

  const startLesson = (index: number) => {
    if (!isActive) { triggerLock(); return; }
    const q = questions[index];
    if (!q) return;
    const lesson = getLessonContent(q.type);
    setCurrentIndex(index);
    setExerciseStates(lesson.exercises.map(() => ({ userInput: "", submitted: false, correct: null })));
    setCurrentExerciseIdx(0);
    setRetryType(null);
    setPhase("lesson");
  };

  const handleStartFirst = () => {
    const fromLevel = unanswered.filter((q) => questions.indexOf(q) >= startLevelIndex);
    const target = fromLevel[0] ?? unanswered[0];
    if (!target) return;
    startLesson(questions.indexOf(target));
  };

  const handleRetryTopic = (type: string) => {
    if (examPending) return;
    const target = questions.find((q) => q.type === type && (!q.answered || !q.isCorrect));
    if (!target) return;
    setRetryType(type);
    startLesson(questions.indexOf(target));
  };

  const LATIN_ALIASES: Record<string, string[]> = {
    "حماية": ["himaya", "protection", "protect", "7imaya"],
    "خسارة": ["khsara", "loss", "losing", "khasra"],
    "وقف": ["waqf", "stop", "wekf"],
    "محدود": ["mahdoud", "limited", "limit"],
    "تلقائي": ["auto", "automatic", "automatically", "tl9a2i"],
    "عاطفة": ["3atefa", "emotion", "emotional", "feeling"],
    "مقاومة": ["resistance", "moqawama", "mo9awama"],
    "دعم": ["support", "da3m", "d3m"],
    "تأكيد": ["confirm", "taekid", "confirmation", "t2ekid"],
    "انتظار": ["wait", "inted9ar", "waiting", "intidar"],
    "ارتداد": ["bounce", "rebound", "irtdad"],
    "صبر": ["patience", "saber", "s9ber"],
    "اغلق": ["close", "eghleg", "close it"],
    "هدف": ["target", "hadaf", "goal", "hdaf"],
    "ربح": ["profit", "rb7", "revenu"],
    "احمي": ["protect", "7mi", "sauvegarde"],
    "دخول": ["entry", "enter", "d5ul", "entree"],
    "حجم": ["size", "volume", "7ajm", "hajm"],
    "تذبذب": ["volatility", "tad9bad9", "fluctuation"],
    "خطر": ["risk", "5tar", "danger", "khatr"],
    "مخاطر": ["risk", "risks", "5atir"],
    "احتمال": ["probability", "i7timel", "chance"],
    "انعكاس": ["reversal", "in3ikas", "reverse"],
  };

  const evaluateThinkingAnswer = async (ex: Exercise, input: string, topicType: string): Promise<{ correct: boolean; feedback: string }> => {
    const kwMatch = (() => {
      const lower = input.toLowerCase().trim();
      const kws = ex.keywords ?? [];
      const expanded = [...kws, ...kws.flatMap((k) => LATIN_ALIASES[k] ?? [])];
      return expanded.filter((k) => lower.includes(k.toLowerCase())).length >= 1 && lower.length >= 15;
    })();
    if (kwMatch) return { correct: true, feedback: "" };

    try {
      const r = await fetch("/api/openai/evaluate-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          exerciseQuestion: ex.question,
          keywords: ex.keywords ?? [],
          userAnswer: input,
          topic: topicType,
          lang: localStorage.getItem("velora_lang") ?? "tn",
        }),
      });
      if (r.ok) {
        const data = await r.json();
        return { correct: !!data.correct, feedback: String(data.feedback ?? "") };
      }
    } catch {}
    return { correct: kwMatch, feedback: "" };
  };

  const gradeExercise = (ex: Exercise, input: string): boolean => {
    if (ex.type === "calc") {
      const normalized = input.replace(/,/g, ".").replace(/[^0-9.-]/g, "");
      const num = parseFloat(normalized);
      if (isNaN(num) || !ex.expected) return false;
      const tol = ex.tolerance ?? ex.expected * 0.05;
      return Math.abs(num - ex.expected) <= tol;
    }
    if (ex.type === "thinking") {
      const lower = input.toLowerCase().trim();
      const kws = ex.keywords ?? [];
      const expandedKws = [
        ...kws,
        ...kws.flatMap((k) => LATIN_ALIASES[k] ?? []),
      ];
      const matches = expandedKws.filter((k) => lower.includes(k.toLowerCase())).length;
      return matches >= 1 && lower.length >= 15;
    }
    if (ex.type === "choice") {
      return input.toLowerCase().trim() === ex.correctKey?.toLowerCase();
    }
    return false;
  };

  const submitExercise = async () => {
    const q = questions[currentIndex];
    if (!q) return;
    const lesson = getLessonContent(q.type);
    const ex = lesson.exercises[currentExerciseIdx];
    if (!ex) return;
    if (evaluatingExercise) return;

    const userInput = exerciseStates[currentExerciseIdx]?.userInput ?? "";
    setExerciseFeedback(null);

    let isCorrect: boolean;
    let aiFeedback = "";

    if (ex.type === "thinking" && userInput.trim().length >= 10) {
      setEvaluatingExercise(true);
      const result = await evaluateThinkingAnswer(ex, userInput, q.type);
      setEvaluatingExercise(false);
      isCorrect = result.correct;
      aiFeedback = result.feedback;
    } else {
      isCorrect = gradeExercise(ex, userInput);
    }

    if (aiFeedback) setExerciseFeedback(aiFeedback);

    setExerciseStates((prev) => prev.map((s, i) => i === currentExerciseIdx ? { ...s, submitted: true, correct: isCorrect } : s));

    if (currentExerciseIdx === lesson.exercises.length - 1) {
      const allStates = exerciseStates.map((s, i) =>
        i === currentExerciseIdx ? { ...s, submitted: true, correct: isCorrect } : s
      );
      const allCorrect = allStates.filter((s) => s.correct).length >= Math.ceil(lesson.exercises.length * 0.5);

      try {
        const resp = await fetch(`/api/questions/${q.id}/answer`, {
          method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
          body: JSON.stringify({ answer: allCorrect ? q.correctOption : (["a","b","c"].find(x => x !== q.correctOption) ?? "a") }),
        });
        const data = await resp.json();
        setQuestions((prev) => prev.map((item) => item.id === q.id ? { ...item, answered: true, isCorrect: allCorrect } : item));

        // Update level badge if server returns updated level
        if (data.level) {
          localStorage.setItem("velora_level", data.level);
        }

        const newAnsweredCount = answered.length + 1;
        if (newAnsweredCount > 0 && newAnsweredCount % 5 === 0) {
          setTimeout(() => { setExamPending(true); try { localStorage.setItem("velora_exam_pending", "1"); } catch {} }, 1500);
        }
      } catch {}

      setTimeout(() => setPhase("result"), 300);
    } else {
      setTimeout(() => { setCurrentExerciseIdx((i) => i + 1); setExerciseFeedback(null); }, 300);
    }
  };

  const goNext = () => {
    const remaining = retryType
      ? questions.filter((q, i) => i > currentIndex && q.type === retryType && (!q.answered || !q.isCorrect))
      : questions.filter((q, i) => i > currentIndex && !q.answered);
    if (remaining.length > 0) startLesson(questions.indexOf(remaining[0]!));
    else { setRetryType(null); setPhase("list"); }
  };

  // ─── LESSON / EXERCISES / RESULT ─────────────────────────────────────────
  if (phase !== "list") {
    const q = questions[currentIndex];
    if (!q) return null;
    const lesson = getLessonContent(q.type);
    const currentEx = lesson.exercises[currentExerciseIdx];
    const currentState = exerciseStates[currentExerciseIdx];

    const exCorrect = exerciseStates.filter((s) => s.correct).length;
    const exTotal = lesson.exercises.length;
    const passedLesson = exCorrect >= Math.ceil(exTotal * 0.5);

    const exTypeLabel = (type: ExType) => {
      if (type === "calc") return lang === "tn" ? t("exercise_calc") : t("exercise_calc");
      if (type === "thinking") return lang === "tn" ? t("exercise_thinking") : t("exercise_thinking");
      return lang === "tn" ? t("exercise_choice") : t("exercise_choice");
    };

    return (
      <div className="min-h-[100dvh] w-full flex justify-center" style={{ background: c.bg }}>
        <div className="w-full max-w-[430px] flex flex-col h-[100dvh]" style={{ background: c.bg }}>
          <header className="px-5 py-3 flex items-center justify-between" style={{ background: c.header, backdropFilter: "blur(32px)", WebkitBackdropFilter: "blur(32px)", borderBottom: `1px solid ${c.headerBorder}` }}>
            <motion.button onClick={() => setPhase("list")} whileTap={{ scale: 0.92 }} className="px-3.5 py-2 rounded-2xl text-xs font-bold" style={{ background: c.btnMuted, color: c.text }}>
              {t("lesson_back")}
            </motion.button>
            <div className="text-center" dir={isRTL ? "rtl" : "ltr"}>
              <p className="text-xs font-bold" style={{ color: c.text }}>
                {phase === "lesson" ? t("lesson_phase") : phase === "exercises" ? `${t("exercise_phase")} ${currentExerciseIdx + 1}/${exTotal}` : t("result_phase")}
              </p>
              <p className="text-[10px]" style={{ color: c.textSub }}>{currentIndex + 1} {t("lesson_of")} {questions.length}</p>
            </div>
            <div className="flex items-center gap-1.5">
              {phase === "lesson" && (
                <motion.button onClick={() => setShowAI(true)} whileTap={{ scale: 0.93 }} className="px-3 py-1.5 rounded-xl text-[10px] font-bold" style={{ background: c.btnMuted, color: c.text }}>
                  {t("ask_ai")}
                </motion.button>
              )}
            </div>
          </header>

          <div className="h-0.5" style={{ background: c.sectionBorder }}>
            <div className="h-full transition-all duration-500" style={{ background: c.text, width: phase === "lesson" ? "25%" : phase === "exercises" ? `${25 + (currentExerciseIdx + 1) / exTotal * 50}%` : "100%" }} />
          </div>

          <main className="flex-1 overflow-y-auto px-5 pt-5 pb-36 no-scrollbar" dir={isRTL ? "rtl" : "ltr"}>
            <AnimatePresence mode="wait">
              {phase === "lesson" && (
                <motion.div key="lesson" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                  <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full inline-block mb-4" style={{ background: c.tag, color: c.textSub }}>
                    {typeLabel(q.type)}
                  </span>
                  <h2 className="text-xl font-bold mb-4 leading-snug" style={{ color: c.text, letterSpacing: "-0.01em" }}>{lesson.title}</h2>

                  {/* Story intro — immersive opening */}
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                    className="rounded-2xl p-4 mb-3" style={{ background: c.isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.035)", border: `1px solid ${c.cardBorder}` }}>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>
                      {lang === "tn" ? "قصة حقيقية" : "Real Story"}
                    </p>
                    <p className="text-sm leading-relaxed" style={{ color: c.text, fontStyle: "italic" }}>{lesson.storyIntro}</p>
                  </motion.div>

                  {/* Main explanation */}
                  <GlassCard className="p-5 mb-3">
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>{t("lesson_explanation")}</p>
                    <p className="text-sm leading-relaxed" style={{ color: c.textMuted, whiteSpace: "pre-line" }}>{lesson.body}</p>
                  </GlassCard>

                  {/* Key points */}
                  {lesson.keyPoints && lesson.keyPoints.length > 0 && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mb-3">
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-2 px-1" style={{ color: c.textSub }}>
                        {lang === "tn" ? "النقاط الأساسية" : "Key Points"}
                      </p>
                      <div className="flex flex-col gap-2">
                        {lesson.keyPoints.map((kp, i) => (
                          <motion.div key={i} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.07 }}
                            className="flex items-start gap-2.5 px-3 py-2.5 rounded-2xl"
                            style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                            <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold"
                              style={{ background: c.text, color: c.bg }}>{i + 1}</span>
                            <p className="text-xs leading-relaxed flex-1" style={{ color: c.text }}>{kp}</p>
                          </motion.div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* Visual component */}
                  {lesson.visual && LESSON_VISUALS[lesson.visual] && (() => {
                    const VisualComp = LESSON_VISUALS[lesson.visual]!;
                    return (
                      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mb-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest mb-2 px-1" style={{ color: c.textSub }}>
                          {lang === "tn" ? "التوضيح البصري" : "Visual"}
                        </p>
                        <VisualComp />
                      </motion.div>
                    );
                  })()}

                  {/* Example */}
                  <GlassCard className="p-5">
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>{t("lesson_example")}</p>
                    <p className="text-sm leading-relaxed" style={{ color: c.textMuted, whiteSpace: "pre-line" }}>{lesson.example}</p>
                  </GlassCard>
                </motion.div>
              )}

              {phase === "exercises" && currentEx && currentState && (
                <motion.div key={`ex-${currentExerciseIdx}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                    {t("exercise_num")} {currentExerciseIdx + 1} / {exTotal} — {exTypeLabel(currentEx.type)}
                  </p>
                  <p className="text-base font-bold leading-snug mb-5" style={{ color: c.text }}>{currentEx.question}</p>

                  {currentEx.type === "calc" && (
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-2" style={{ color: c.textSub }}>{t("calc_label")}</label>
                      <input type="number" value={currentState.userInput}
                        onChange={(e) => !currentState.submitted && setExerciseStates((prev) => prev.map((s, i) => i === currentExerciseIdx ? { ...s, userInput: e.target.value } : s))}
                        className="w-full px-5 py-4 rounded-2xl text-xl font-bold text-center outline-none" disabled={currentState.submitted}
                        style={{ background: currentState.submitted ? (currentState.correct ? "rgba(28,124,53,0.06)" : "rgba(192,57,43,0.06)") : c.card, border: currentState.submitted ? (currentState.correct ? "1.5px solid rgba(28,124,53,0.20)" : "1.5px solid rgba(192,57,43,0.20)") : `1.5px solid ${c.cardBorder}`, color: c.text }} />
                    </div>
                  )}

                  {currentEx.type === "thinking" && (
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-2" style={{ color: c.textSub }}>{t("thinking_label")}</label>
                      <textarea value={currentState.userInput}
                        onChange={(e) => !currentState.submitted && setExerciseStates((prev) => prev.map((s, i) => i === currentExerciseIdx ? { ...s, userInput: e.target.value } : s))}
                        rows={4} disabled={currentState.submitted} placeholder={isRTL ? "اكتب إجابتك هنا..." : "Write your answer here..."}
                        className="w-full px-4 py-3.5 rounded-2xl text-sm outline-none resize-none"
                        style={{ background: currentState.submitted ? (currentState.correct ? "rgba(28,124,53,0.06)" : "rgba(192,57,43,0.06)") : c.card, border: currentState.submitted ? (currentState.correct ? "1.5px solid rgba(28,124,53,0.20)" : "1.5px solid rgba(192,57,43,0.20)") : `1.5px solid ${c.cardBorder}`, color: c.text, fontFamily: "inherit" }} />
                    </div>
                  )}

                  {currentEx.type === "choice" && (
                    <div className="flex flex-col gap-2.5">
                      {currentEx.options?.map(({ key, label }) => {
                        const isSelected = currentState.userInput === key;
                        const isCorrectChoice = currentState.submitted && key === currentEx.correctKey;
                        const isWrongSelected = currentState.submitted && isSelected && !isCorrectChoice;
                        return (
                          <motion.button key={key}
                            onClick={() => !currentState.submitted && setExerciseStates((prev) => prev.map((s, i) => i === currentExerciseIdx ? { ...s, userInput: key } : s))}
                            whileTap={{ scale: 0.98 }} className="w-full px-5 py-4 rounded-3xl text-sm font-semibold text-right transition-all"
                            style={{
                              background: isCorrectChoice ? "rgba(28,124,53,0.08)" : isWrongSelected ? "rgba(192,57,43,0.08)" : isSelected ? c.btnMuted : c.card,
                              border: isCorrectChoice ? "1.5px solid rgba(28,124,53,0.25)" : isWrongSelected ? "1.5px solid rgba(192,57,43,0.25)" : isSelected ? `1.5px solid ${c.textSub}` : `1.5px solid ${c.cardBorder}`,
                              color: isCorrectChoice ? "#155724" : isWrongSelected ? "#8b1e12" : c.text,
                            }}>
                            <span className="text-[10px] font-bold mr-2 opacity-40">{key.toUpperCase()}.</span>{label}
                          </motion.button>
                        );
                      })}
                    </div>
                  )}

                  {evaluatingExercise && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl p-4 flex items-center gap-3"
                      style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                      <div className="w-4 h-4 rounded-full border-2 animate-spin flex-shrink-0" style={{ borderColor: c.sectionBorder, borderTopColor: c.textSub }} />
                      <p className="text-sm" style={{ color: c.textSub }}>
                        {lang === "tn" ? "AI يقيّم إجابتك..." : "AI is evaluating your answer..."}
                      </p>
                    </motion.div>
                  )}

                  {currentState.submitted && (
                    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl p-4"
                      style={{ background: currentState.correct ? "rgba(28,124,53,0.06)" : "rgba(192,57,43,0.06)", border: `1px solid ${currentState.correct ? "rgba(28,124,53,0.18)" : "rgba(192,57,43,0.18)"}` }}>
                      <p className="text-sm font-bold mb-1" style={{ color: currentState.correct ? "#155724" : "#8b1e12" }}>
                        {currentState.correct ? t("lesson_correct_badge") : t("lesson_wrong_badge")}
                      </p>
                      {exerciseFeedback && (
                        <p className="text-xs leading-relaxed mb-2 italic" style={{ color: currentState.correct ? "#1c7c35" : "#c0392b" }}>{exerciseFeedback}</p>
                      )}
                      <p className="text-xs leading-relaxed" style={{ color: c.textMuted, whiteSpace: "pre-line" }}>{currentEx.explanation}</p>
                      {currentEx.type === "calc" && currentEx.expected && (
                        <p className="text-xs font-bold mt-2" style={{ color: c.textSub }}>{t("expected_answer")} {currentEx.expected}</p>
                      )}
                    </motion.div>
                  )}
                </motion.div>
              )}

              {phase === "result" && (
                <motion.div key="result" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex flex-col gap-3">
                  <div className="rounded-3xl p-5" style={{ background: passedLesson ? "rgba(28,124,53,0.07)" : "rgba(192,57,43,0.07)", border: `1px solid ${passedLesson ? "rgba(28,124,53,0.20)" : "rgba(192,57,43,0.20)"}` }}>
                    <p className="text-lg font-bold mb-1" style={{ color: passedLesson ? "#155724" : "#8b1e12" }}>
                      {passedLesson ? t("lesson_passed") : t("lesson_failed_review")}
                    </p>
                    <p className="text-sm" style={{ color: passedLesson ? "#1c7c35" : "#c0392b" }}>
                      {exCorrect} / {exTotal} {t("exercises_correct")}
                    </p>
                  </div>
                  <GlassCard className="p-5">
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>{t("lesson_learned")}</p>
                    <p className="text-sm leading-relaxed" style={{ color: c.textMuted }}>{lesson.body.split("\n")[0]}</p>
                  </GlassCard>
                  <div className="flex flex-col gap-2">
                    {exerciseStates.map((s, i) => (
                      <div key={i} className="flex items-center gap-3 px-4 py-3 rounded-2xl" style={{ background: c.card, border: `1px solid ${c.cardBorder}` }}>
                        <span className="text-sm font-bold" style={{ color: s.correct ? "#1c7c35" : "#c0392b" }}>{s.correct ? "+" : "×"}</span>
                        <p className="text-xs flex-1" style={{ color: c.textMuted }}>{lesson.exercises[i]?.question.slice(0, 55)}...</p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          <div className="absolute bottom-0 w-full px-5 py-4" style={{ background: c.header, backdropFilter: "blur(32px)", borderTop: `1px solid ${c.headerBorder}` }}>
            {phase === "lesson" && (
              <motion.button onClick={() => setPhase("exercises")} whileTap={{ scale: 0.97 }} className="w-full h-14 rounded-2xl text-sm font-bold" style={{ background: c.btn, backdropFilter: "blur(12px)", color: c.btnText, border: "1px solid rgba(255,255,255,0.10)", boxShadow: "0 4px 20px rgba(0,0,0,0.20)" }}>
                {t("lesson_confirm")}
              </motion.button>
            )}
            {phase === "exercises" && currentState && (
              <motion.button
                onClick={currentState.submitted ? () => {
                  if (currentExerciseIdx < lesson.exercises.length - 1) { setCurrentExerciseIdx((i) => i + 1); setExerciseFeedback(null); }
                  else setPhase("result");
                } : submitExercise}
                disabled={evaluatingExercise || (!currentState.submitted && !currentState.userInput.trim())}
                whileTap={{ scale: 0.97 }} className="w-full h-14 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
                style={{ background: (evaluatingExercise || currentState.submitted || currentState.userInput.trim()) ? c.btn : c.btnMuted, backdropFilter: "blur(12px)", color: (evaluatingExercise || currentState.submitted || currentState.userInput.trim()) ? c.btnText : c.textSub, border: "1px solid rgba(255,255,255,0.10)", boxShadow: (currentState.submitted || currentState.userInput.trim()) ? "0 4px 20px rgba(0,0,0,0.20)" : "none" }}>
                {evaluatingExercise ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: "rgba(255,255,255,0.3)", borderTopColor: "white" }} />
                    <span>{lang === "tn" ? "AI يقيّم..." : "Evaluating..."}</span>
                  </>
                ) : currentState.submitted
                  ? (currentExerciseIdx < lesson.exercises.length - 1 ? `${t("lesson_next")} →` : t("see_result"))
                  : t("lesson_submit")}
              </motion.button>
            )}
            {phase === "result" && (
              <motion.button onClick={goNext} whileTap={{ scale: 0.97 }} className="w-full h-14 rounded-2xl text-sm font-bold" style={{ background: c.btn, backdropFilter: "blur(12px)", color: c.btnText, border: "1px solid rgba(255,255,255,0.10)", boxShadow: "0 4px 20px rgba(0,0,0,0.20)" }}>
                {unanswered.length > 1 ? t("lesson_next") : t("lesson_finish")}
              </motion.button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {showAI && <AskAI topic={q.type} lessonTitle={lesson.title} lessonBody={lesson.body} lessonExample={lesson.example} onClose={() => setShowAI(false)} t={t} isRTL={isRTL} />}
        </AnimatePresence>
      </div>
    );
  }

  // ─── EXAM MODAL ───────────────────────────────────────────────────────────
  const ExamModal = () => (
    <AnimatePresence>
      {examPending && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center px-5"
          style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(10px)" }}>
          <motion.div initial={{ scale: 0.88, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }}
            className="w-full max-w-[360px] rounded-3xl p-7 text-center" dir={isRTL ? "rtl" : "ltr"}
            style={{ background: c.card, border: `1px solid ${c.cardBorder}`, boxShadow: "0 24px 64px rgba(0,0,0,0.28)" }}>
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: c.btnMuted }}>
              <span className="text-xl font-bold" style={{ color: c.text }}>5</span>
            </div>
            <p className="text-xl font-bold mb-2" style={{ color: c.text, letterSpacing: "-0.02em" }}>{t("exam_unlocked")}</p>
            <p className="text-sm mb-6" style={{ color: c.textSub }}>{t("exam_subtitle")}</p>
            <div className="flex gap-2">
              {examSkipsLeft > 0 && (
                <motion.button
                  onClick={() => { setExamSkipsLeft(s => { const n = s - 1; try { localStorage.setItem("velora_exam_skips", String(n)); } catch {} return n; }); setExamPending(false); try { localStorage.removeItem("velora_exam_pending"); } catch {} }}
                  whileTap={{ scale: 0.95 }} className="flex-1 h-11 rounded-2xl text-xs font-bold"
                  style={{ background: c.btnMuted, color: c.textSub }}>
                  {isRTL ? `بعدين (${examSkipsLeft - 1} باقية)` : `Later (${examSkipsLeft - 1} left)`}
                </motion.button>
              )}
              <motion.button onClick={() => { setExamPending(false); try { localStorage.removeItem("velora_exam_pending"); } catch {} handleStartFirst(); }} whileTap={{ scale: 0.95 }} className="flex-1 h-11 rounded-2xl text-sm font-bold"
                style={{ background: c.btn, color: c.btnText, backdropFilter: "blur(12px)", boxShadow: "0 4px 16px rgba(0,0,0,0.20)" }}>{t("exam_start")}</motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // ─── EXAM BLOCKING BANNER ────────────────────────────────────────────────
  const ExamBlockBanner = () => (
    examPending && examSkipsLeft === 0 ? (
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl p-4 mb-1" style={{ background: "rgba(192,57,43,0.07)", border: "1px solid rgba(192,57,43,0.20)" }}>
        <p className="text-sm font-bold" style={{ color: "#8b1e12" }}>{t("exam_blocked")}</p>
        <p className="text-xs mt-0.5" style={{ color: "#c0392b" }}>{t("exam_blocked_sub")}</p>
        <motion.button onClick={() => { setExamPending(true); handleStartFirst(); }} whileTap={{ scale: 0.97 }} className="mt-3 w-full h-10 rounded-xl text-sm font-bold" style={{ background: "rgba(28,28,30,0.90)", color: "white" }}>
          {t("exam_start")}
        </motion.button>
      </motion.div>
    ) : null
  );

  // ─── LIST VIEW ────────────────────────────────────────────────────────────
  return (
    <Layout>
      <ExamModal />
      <div className="px-5 pt-14 pb-6 flex flex-col gap-4" dir={isRTL ? "rtl" : "ltr"}>
        <header>
          <h1 className="text-2xl font-bold" style={{ color: c.text, letterSpacing: "-0.02em" }}>{t("lesson_title")}</h1>
          <p className="text-sm mt-0.5" style={{ color: c.textSub }}>{t("lesson_subtitle")}</p>
        </header>

        <ExamBlockBanner />

        {/* Tabs */}
        <div className="flex rounded-2xl p-1 gap-1" style={{ background: c.inputBg }}>
          {(["lessons", "history"] as const).map((tab) => (
            <motion.button key={tab} onClick={() => setActiveTab(tab)} whileTap={{ scale: 0.97 }} className="flex-1 py-2.5 rounded-xl text-xs font-bold transition-all"
              style={{ background: activeTab === tab ? c.card : "transparent", color: activeTab === tab ? c.text : c.textSub, boxShadow: activeTab === tab ? "0 1px 6px rgba(0,0,0,0.08)" : "none" }}>
              {tab === "lessons" ? t("lesson_lessons_tab") : t("lesson_history_tab")}
            </motion.button>
          ))}
        </div>

        {/* HISTORY TAB */}
        {activeTab === "history" && (
          <>
            {answered.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-base font-bold mb-1" style={{ color: c.text }}>{t("lesson_history_empty")}</p>
                <p className="text-sm mt-1" style={{ color: c.textSub }}>{t("lesson_start")}</p>
              </div>
            ) : (
              <>
                <GlassCard className="p-5">
                  <div className="flex justify-between mb-1">
                    <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("lesson_score")}</p>
                    <p className="text-xs font-bold" style={{ color: c.text }}>{answered.length} / {questions.length}</p>
                  </div>
                  <p className="text-4xl font-bold mb-2" style={{ color: score >= 60 ? "#1c7c35" : "#c0392b", letterSpacing: "-0.04em" }}>
                    {score}<span className="text-base font-medium mr-1" style={{ color: c.textSub }}>%</span>
                  </p>
                  <p className="text-xs font-medium" style={{ color: score >= 60 ? "#1c7c35" : "#c0392b" }}>
                    {score >= 60 ? t("analytics_good") : t("analytics_weak")}
                  </p>
                </GlassCard>
                {chartData.length > 0 && (
                  <GlassCard className="p-5">
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>{t("analytics_title")}</p>
                    <div style={{ height: 110 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} barCategoryGap="25%">
                          <XAxis dataKey="name" tick={{ fontSize: 9, fill: c.textSub, fontFamily: "inherit" }} axisLine={false} tickLine={false} />
                          <YAxis domain={[0, 100]} hide />
                          <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                            {chartData.map((entry, i) => <Cell key={i} fill={entry.good ? "rgba(28,124,53,0.75)" : "rgba(192,57,43,0.75)"} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </GlassCard>
                )}
                {weakTopics.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: "#c0392b" }}>{t("lesson_weak_topic")} ({weakTopics.length})</p>
                    <div className="flex flex-col gap-2">
                      {weakTopics.map((wt) => (
                        <div key={wt.type} className="rounded-2xl p-4 flex items-center justify-between" style={{ background: "rgba(192,57,43,0.06)", border: "1px solid rgba(192,57,43,0.18)" }}>
                          <div>
                            <p className="text-sm font-bold" style={{ color: "#8b1e12" }}>{wt.fullName}</p>
                            <p className="text-xs mt-0.5" style={{ color: "#c0392b" }}>{wt.score}{t("analytics_correct")}</p>
                          </div>
                          <motion.button onClick={() => handleRetryTopic(wt.type)} whileTap={{ scale: 0.93 }} className="px-4 py-2 rounded-xl text-xs font-bold"
                            style={{ background: "rgba(192,57,43,0.12)", color: "#8b1e12" }}>
                            {t("lesson_retry")}
                          </motion.button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5" style={{ color: c.textSub }}>{t("lesson_recent")}</p>
                  <div className="flex flex-col gap-2">
                    {answered.slice(0, 8).map((q) => (
                      <div key={q.id} className="rounded-2xl px-4 py-3 flex items-center gap-3" style={{ background: c.card, border: `1px solid ${c.cardBorder}` }}>
                        <span className="text-xs font-bold" style={{ color: q.isCorrect ? "#1c7c35" : "#c0392b" }}>{q.isCorrect ? "+" : "×"}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate" style={{ color: c.text }}>{typeLabel(q.type)}</p>
                          <p className="text-[10px]" style={{ color: c.textSub }}>{levelLabel(q.level)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* LESSONS TAB */}
        {activeTab === "lessons" && (
          <>
            {loading ? (
              <div className="flex flex-col gap-3">
                {[0,1,2].map((i) => <div key={i} className="h-16 rounded-3xl animate-pulse" style={{ background: c.inputBg }} />)}
              </div>
            ) : generating ? (
              <GlassCard className="p-5 text-center">
                <div className="w-6 h-6 rounded-full border-2 animate-spin mx-auto mb-3" style={{ borderColor: c.sectionBorder, borderTopColor: c.textSub }} />
                <p className="text-sm font-semibold" style={{ color: c.text }}>{t("lesson_loading")}</p>
                <p className="text-xs mt-1" style={{ color: c.textSub }}>{questions.length} / 50</p>
              </GlassCard>
            ) : questions.length === 0 ? (
              <GlassCard className="p-8 text-center">
                <p className="text-sm font-semibold" style={{ color: c.text }}>{t("lesson_no_questions")}</p>
              </GlassCard>
            ) : (
              <>
                {/* Progress + CTA */}
                <GlassCard className="p-5">
                  <div className="flex justify-between items-center mb-3">
                    <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("progress")}</p>
                    <p className="text-xs font-bold" style={{ color: c.text }}>{answered.length}/{questions.length}</p>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden mb-3" style={{ background: c.sectionBorder }}>
                    <motion.div className="h-full rounded-full" style={{ background: c.text }}
                      initial={{ width: 0 }} animate={{ width: `${(answered.length / questions.length) * 100}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
                  </div>
                  <motion.button onClick={handleStartFirst} disabled={examPending && examSkipsLeft === 0} whileTap={{ scale: 0.97 }}
                    className="w-full h-12 rounded-2xl text-sm font-bold"
                    style={{ background: (examPending && examSkipsLeft === 0) ? c.btnMuted : c.btn, backdropFilter: "blur(12px)", color: (examPending && examSkipsLeft === 0) ? c.textSub : c.btnText, border: "1px solid rgba(255,255,255,0.10)", boxShadow: (examPending && examSkipsLeft === 0) ? "none" : "0 4px 20px rgba(0,0,0,0.18)" }}>
                    {unanswered.length === 0 ? t("lesson_all_done") : answered.length === 0 ? t("lesson_start") : t("lesson_continue")}
                  </motion.button>
                </GlassCard>

                {/* Vocabulary flash-cards — horizontal scroll */}
                {(() => {
                  const VOCAB = lang === "tn" ? [
                    { term: "ROAS", def: "إيراد الإعلان ÷ تكلفته. ROAS 3x = كل 1 DT تصرف ترجع لك 3 DT — الحد الأدنى المقبول" },
                    { term: "CPP", def: "تكلفة الطلبية الواحدة = إنفاق الإعلان ÷ عدد الطلبيات. يلزم يكون أقل من هامشك دائماً" },
                    { term: "CTR", def: "نسبة النقر = نقرات ÷ مشاهدات × 100. أقل من 1% = كريتيف ضعيف، فوق 3% = ممتاز" },
                    { term: "CR", def: "نسبة التحويل = مشتريات ÷ زيارات الصفحة × 100. أقل من 1% = مشكلة في الصفحة" },
                    { term: "AOV", def: "متوسط قيمة الطلبية = إجمالي الإيرادات ÷ عدد الطلبيات. ارفعه بـUpsell أو Bundle" },
                    { term: "ROI", def: "عائد الاستثمار = (ربح صافي ÷ استثمار) × 100. أقل من 20% في التجارة يعني خطر" },
                    { term: "CAC", def: "تكلفة اكتساب عميل = إنفاق تسويقي ÷ عدد عملاء جدد. يلزم يكون أقل من LTV" },
                    { term: "Margin", def: "هامش الربح = (سعر البيع - التكاليف الكاملة) ÷ سعر البيع × 100. دون 20% خطر" },
                    { term: "Funnel", def: "مسار التحويل: إعلان ← نقرة ← صفحة منتج ← شراء. كل مرحلة لها مشكلتها الخاصة" },
                    { term: "Upsell", def: "عرض منتج إضافي للعميل أثناء الشراء لرفع AOV بدون إنفاق إعلاني إضافي" },
                  ] : [
                    { term: "ROAS", def: "Return On Ad Spend = Revenue ÷ Ad Cost. ROAS 3x = every 1 DT spent returns 3 DT" },
                    { term: "CPP", def: "Cost Per Purchase = Ad Spend ÷ Orders. Must always stay below your profit margin per order" },
                    { term: "CTR", def: "Click-Through Rate = Clicks ÷ Impressions × 100. Under 1% = weak creative, above 3% = strong" },
                    { term: "CR", def: "Conversion Rate = Purchases ÷ Page Visits × 100. Under 1% = product page problem" },
                    { term: "AOV", def: "Average Order Value = Total Revenue ÷ Orders. Raise it with Upsell or Bundle offers" },
                    { term: "ROI", def: "Return On Investment = (Net Profit ÷ Investment) × 100. Below 20% in e-commerce is risky" },
                    { term: "CAC", def: "Customer Acquisition Cost = Marketing Spend ÷ New Customers. Must stay below customer LTV" },
                    { term: "Margin", def: "Profit Margin = (Sale Price - All Costs) ÷ Sale Price × 100. Below 20% is dangerous" },
                    { term: "Funnel", def: "Conversion path: Ad → Click → Product Page → Purchase. Each stage has its own failure mode" },
                    { term: "Upsell", def: "Offering an additional product at checkout to increase AOV without extra ad spend" },
                  ];
                  return (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5 px-0.5" style={{ color: c.textSub }}>
                        {lang === "tn" ? "مصطلحات أساسية" : "Key Terms"}
                      </p>
                      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                        {VOCAB.map((v, i) => (
                          <motion.div key={v.term}
                            initial={{ opacity: 0, x: 12 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.04, type: "spring", stiffness: 380, damping: 34 }}
                            className="flex-shrink-0 rounded-2xl p-3.5"
                            style={{ width: 148, background: c.card, border: `1px solid ${c.cardBorder}`, boxShadow: c.cardShadow }}
                            dir={isRTL ? "rtl" : "ltr"}
                          >
                            <p className="text-xs font-bold mb-1.5 leading-tight" style={{ color: c.text, fontFamily: "monospace", letterSpacing: "0.01em" }}>{v.term}</p>
                            <p className="text-[10px] leading-relaxed" style={{ color: c.textSub, lineHeight: 1.55 }}>{v.def}</p>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Topic cards with descriptions */}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5 px-0.5" style={{ color: c.textSub }}>
                    {lang === "tn" ? "المواضيع" : "Topics"}
                  </p>
                  <div className="flex flex-col gap-2.5">
                    {(["scenario","risk","profit_loss","market_decision","chart"] as const).map((type, idx) => {
                      const typeQ = questions.filter((q) => q.type === type);
                      const typeAns = typeQ.filter((q) => q.answered);
                      const typeCorrect = typeAns.filter((q) => q.isCorrect).length;
                      const typePct = typeAns.length > 0 ? Math.round((typeCorrect / typeAns.length) * 100) : null;
                      const isWeak = typePct !== null && typePct < 60;
                      const isGood = typePct !== null && typePct >= 60;
                      const pctBar = typeQ.length > 0 ? (typeAns.length / typeQ.length) * 100 : 0;

                      const TOPIC_DESC: Record<string, { tn: string; en: string }> = {
                        scenario: { tn: "سيناريوهات تجارة إلكترونية حقيقية — تعلم الاستجابة الصحيحة", en: "Real e-commerce scenarios — master situational response" },
                        risk: { tn: "إدارة المخزون وسلسلة التوريد والتكاليف الخفية", en: "Inventory management, supply chain and hidden costs" },
                        profit_loss: { tn: "حسابات الربح الصافي والعائد على الاستثمار في التجارة", en: "E-commerce P&L calculations and ROI math" },
                        market_decision: { tn: "متى تطلق، تضاعف، أو توقف الحملة الإعلانية", en: "When to launch, scale up or kill a campaign" },
                        chart: { tn: "قراءة الأرقام والمؤشرات وتحويلها لقرارات ربحية", en: "Reading analytics and KPIs to drive profitable decisions" },
                      };
                      const desc = lang === "tn" ? TOPIC_DESC[type]?.tn : TOPIC_DESC[type]?.en;

                      return (
                        <motion.div key={type}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.06 + idx * 0.06, type: "spring", stiffness: 360, damping: 34 }}
                          whileTap={{ scale: 0.985 }}
                          onClick={() => !examPending || examSkipsLeft > 0 ? handleRetryTopic(type) : undefined}
                          className="rounded-3xl p-4 cursor-pointer"
                          style={{
                            background: isWeak ? "rgba(192,57,43,0.045)" : isGood ? "rgba(28,124,53,0.045)" : c.card,
                            border: isWeak ? "1px solid rgba(192,57,43,0.18)" : isGood ? "1px solid rgba(28,124,53,0.18)" : `1px solid ${c.cardBorder}`,
                            boxShadow: c.cardShadow,
                          }}
                          dir={isRTL ? "rtl" : "ltr"}
                        >
                          <div className="flex items-start justify-between gap-3 mb-2.5">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold leading-tight" style={{ color: isWeak ? "#8b1e12" : isGood ? "#155724" : c.text }}>
                                {typeLabel(type)}
                              </p>
                              <p className="text-[10px] mt-1 leading-snug" style={{ color: c.textSub }}>{desc}</p>
                            </div>
                            <div className="flex flex-col items-end gap-1 flex-shrink-0">
                              {typePct !== null ? (
                                <span className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ background: isWeak ? "rgba(192,57,43,0.10)" : "rgba(28,124,53,0.10)", color: isWeak ? "#c0392b" : "#1c7c35" }}>
                                  {typePct}%
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full" style={{ background: c.tag, color: c.textSub }}>
                                  {lang === "tn" ? "جديد" : "New"}
                                </span>
                              )}
                              <p className="text-[9px]" style={{ color: c.textSub }}>{typeAns.length}/{typeQ.length}</p>
                            </div>
                          </div>
                          <div className="h-1 rounded-full overflow-hidden" style={{ background: c.sectionBorder }}>
                            <motion.div className="h-full rounded-full"
                              style={{ background: isWeak ? "rgba(192,57,43,0.55)" : isGood ? "rgba(28,124,53,0.55)" : c.textSub }}
                              initial={{ width: 0 }}
                              animate={{ width: `${pctBar}%` }}
                              transition={{ duration: 0.7, delay: 0.1 + idx * 0.06, ease: "easeOut" }}
                            />
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {/* Trader Quote */}
                {(() => {
                  const QUOTES = lang === "tn" ? [
                    { q: "البيع مش في المنتج. البيع في الثقة اللي تبنيها مع العميل.", a: "Jeff Bezos" },
                    { q: "اللي ما يعرفش أرقامه ما يعرفش واش ربح أولا خسر.", a: "Sam Walton" },
                    { q: "الحملة الرابحة مش اللي تبيع — اللي تبني عميل يرجع.", a: "مبدأ تجاري" },
                    { q: "قبل ما تطلق منتج، اعرف قداش يكلف ما يشريش.", a: "Chris Do" },
                    { q: "ما فيش منتج رابح بدون سيستيم. والسيستيم يبنى خطوة خطوة.", a: "Gary Vaynerchuk" },
                  ] : [
                    { q: "Sales are not about the product. They are about the trust you build with the customer.", a: "Jeff Bezos" },
                    { q: "If you don't know your numbers, you can't know if you're winning or losing.", a: "Sam Walton" },
                    { q: "The winning campaign isn't the one that sells — it's the one that builds a returning customer.", a: "Business Principle" },
                    { q: "Before you launch a product, know exactly what it costs when it doesn't sell.", a: "Chris Do" },
                    { q: "There is no winning product without a system. And the system is built step by step.", a: "Gary Vaynerchuk" },
                  ];
                  const q = QUOTES[new Date().getDay() % QUOTES.length]!;
                  return (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.45, type: "spring", stiffness: 340, damping: 32 }}
                      className="rounded-3xl p-5"
                      style={{ background: c.card, border: `1px solid ${c.cardBorder}` }}
                      dir={isRTL ? "rtl" : "ltr"}
                    >
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                        {lang === "tn" ? "حكمة اليوم" : "Quote of the Day"}
                      </p>
                      <p className="text-sm leading-relaxed font-semibold mb-3" style={{ color: c.text, lineHeight: 1.7, fontStyle: "italic" }}>"{q.q}"</p>
                      <p className="text-[10px] font-bold" style={{ color: c.textSub }}>— {q.a}</p>
                    </motion.div>
                  );
                })()}
              </>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
