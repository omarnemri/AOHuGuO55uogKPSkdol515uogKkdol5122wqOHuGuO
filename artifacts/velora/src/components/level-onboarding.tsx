import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";

interface PlacementQuestion {
  id: string;
  level: string;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  correctOption: string;
  explanation: string;
}

interface EvalResult {
  level: string;
  score: number;
  total: number;
  percentage: number;
  feedback: string;
  breakdown: {
    beginner: { correct: number; total: number };
    intermediate: { correct: number; total: number };
    advanced: { correct: number; total: number };
  };
}

interface Props {
  onSelect: (level: "beginner" | "intermediate" | "advanced") => void;
}

const LEVEL_LABELS: Record<string, Record<string, { label: string; badge: string }>> = {
  tn: {
    beginner: { label: "مبتدئ", badge: "المستوى 1" },
    intermediate: { label: "متوسط", badge: "المستوى 3" },
    advanced: { label: "متقدم", badge: "المستوى 5" },
  },
  en: {
    beginner: { label: "Beginner", badge: "Level 1" },
    intermediate: { label: "Intermediate", badge: "Level 3" },
    advanced: { label: "Advanced", badge: "Level 5" },
  },
};

const OPTIONS_TN = [
  { key: "a" as const, label: "أ" },
  { key: "b" as const, label: "ب" },
  { key: "c" as const, label: "ج" },
] as const;

const OPTIONS_EN = [
  { key: "a" as const, label: "A" },
  { key: "b" as const, label: "B" },
  { key: "c" as const, label: "C" },
] as const;

export function LevelOnboarding({ onSelect }: Props) {
  const { lang, isRTL } = useLanguage();
  const [phase, setPhase] = useState<"intro" | "loading" | "quiz" | "evaluating" | "result">("intro");
  const [questions, setQuestions] = useState<PlacementQuestion[]>([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [selectedThis, setSelectedThis] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [result, setResult] = useState<EvalResult | null>(null);
  const [done, setDone] = useState(false);
  const OPTIONS = lang === "tn" ? OPTIONS_TN : OPTIONS_EN;

  const startTest = async () => {
    setPhase("loading");
    try {
      const r = await fetch("/api/placement/generate", { method: "POST", credentials: "include" });
      const data = await r.json();
      setQuestions(data.questions ?? []);
      setCurrent(0);
      setAnswers({});
      setSelectedThis(null);
      setShowExplanation(false);
      setPhase("quiz");
    } catch {
      setPhase("intro");
    }
  };

  const selectAnswer = (opt: string) => {
    if (selectedThis) return;
    setSelectedThis(opt);
    setShowExplanation(true);
  };

  const next = () => {
    if (!selectedThis) return;
    const q = questions[current]!;
    const newAnswers = { ...answers, [q.id]: selectedThis };
    setAnswers(newAnswers);
    setSelectedThis(null);
    setShowExplanation(false);

    if (current + 1 >= questions.length) {
      submitEvaluation(newAnswers);
    } else {
      setCurrent((c) => c + 1);
    }
  };

  const submitEvaluation = async (finalAnswers: Record<string, string>) => {
    setPhase("evaluating");
    try {
      const r = await fetch("/api/placement/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ answers: finalAnswers }),
      });
      const data: EvalResult = await r.json();
      setResult(data);
      setPhase("result");
    } catch {
      setResult({ level: "beginner", score: 0, total: 10, percentage: 0, feedback: "تم تحديد مستواك كمبتدئ. سنبني أساسك بشكل صحيح.", breakdown: { beginner: { correct: 0, total: 3 }, intermediate: { correct: 0, total: 4 }, advanced: { correct: 0, total: 3 } } });
      setPhase("result");
    }
  };

  const confirm = () => {
    if (!result) return;
    setDone(true);
    setTimeout(() => onSelect(result.level as "beginner" | "intermediate" | "advanced"), 350);
  };

  const q = questions[current];
  const levelInfo = result ? (LEVEL_LABELS[lang]?.[result.level] ?? LEVEL_LABELS.tn!.beginner!) : null;
  const progress = questions.length > 0 ? ((current + (selectedThis ? 1 : 0)) / questions.length) * 100 : 0;

  const optionText = (opt: "a" | "b" | "c") =>
    opt === "a" ? q?.optionA : opt === "b" ? q?.optionB : q?.optionC;

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-end"
          style={{ background: "rgba(0,0,0,0.35)", backdropFilter: "blur(8px)" }}
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 280 }}
            className="w-full max-w-[430px] rounded-t-[2.5rem] px-6 pt-7 pb-14"
            dir={isRTL ? "rtl" : "ltr"}
            style={{ background: "rgba(255,255,255,0.98)", backdropFilter: "blur(40px)", borderTop: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 -20px 80px rgba(0,0,0,0.14)", maxHeight: "90dvh", overflowY: "auto" }}
          >

            {/* INTRO */}
            {phase === "intro" && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: "#8e8e93" }}>
                    {lang === "tn" ? "ڤيلورا — التقييم الأولي" : "Velora — Level Assessment"}
                  </p>
                  <h2 className="text-2xl font-bold" style={{ color: "#1c1c1e", letterSpacing: "-0.02em" }}>
                    {lang === "tn" ? "اختبار تحديد المستوى" : "Placement Test"}
                  </h2>
                  <p className="text-sm mt-2 leading-relaxed" style={{ color: "#3c3c43" }}>
                    {lang === "tn"
                      ? "قبل ما نبدأوا رحلة التعلم، خليني نعرف مستواك الحقيقي. 10 أسئلة موضوعية — تستغرق 3 دقائق فقط."
                      : "Before we start your learning journey, let's find your true level. 10 objective questions — takes only 3 minutes."}
                  </p>
                </div>
                <div className="flex flex-col gap-2.5">
                  {(lang === "tn"
                    ? [
                        { icon: "10", label: "أسئلة شاملة من مبتدئ لمتقدم" },
                        { icon: "3", label: "دقائق فقط لإتمام الاختبار" },
                        { icon: "✓", label: "مسار تعلم مخصص لمستواك تماماً" },
                      ]
                    : [
                        { icon: "10", label: "Questions covering beginner to advanced" },
                        { icon: "3", label: "Minutes to complete the test" },
                        { icon: "✓", label: "A learning path tailored to your exact level" },
                      ]
                  ).map((item) => (
                    <div key={item.icon} className="flex items-center gap-3 p-3.5 rounded-2xl" style={{ background: "rgba(0,0,0,0.03)", border: "1px solid rgba(0,0,0,0.05)" }}>
                      <span className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: "rgba(28,28,30,0.08)", color: "#1c1c1e" }}>{item.icon}</span>
                      <p className="text-sm font-medium" style={{ color: "#1c1c1e" }}>{item.label}</p>
                    </div>
                  ))}
                </div>
                <motion.button
                  onClick={startTest}
                  whileTap={{ scale: 0.97 }}
                  className="w-full h-14 rounded-2xl text-sm font-bold"
                  style={{ background: "rgba(28,28,30,0.92)", color: "white", border: "1px solid rgba(255,255,255,0.10)", boxShadow: "0 4px 24px rgba(0,0,0,0.22)" }}
                >
                  {lang === "tn" ? "ابدأ الاختبار ←" : "Start Test →"}
                </motion.button>
              </motion.div>
            )}

            {/* LOADING */}
            {phase === "loading" && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center py-10 gap-4">
                <div className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "rgba(28,28,30,0.15)", borderTopColor: "#1c1c1e" }} />
                <p className="text-sm font-medium" style={{ color: "#8e8e93" }}>{lang === "tn" ? "نجهز أسئلتك..." : "Preparing your questions..."}</p>
              </motion.div>
            )}

            {/* QUIZ */}
            {phase === "quiz" && q && (
              <motion.div key={current} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }} className="flex flex-col gap-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "#8e8e93" }}>
                    {current + 1} / {questions.length}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(0,0,0,0.06)", color: "#8e8e93" }}>
                    {LEVEL_LABELS[lang]?.[q.level]?.label ?? q.level}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.06)" }}>
                  <motion.div className="h-full rounded-full" style={{ background: "#1c1c1e" }}
                    initial={{ width: `${((current) / questions.length) * 100}%` }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.35 }}
                  />
                </div>

                <p className="text-base font-bold leading-snug" style={{ color: "#1c1c1e" }}>{q.question}</p>

                <div className="flex flex-col gap-2.5">
                  {OPTIONS.map(({ key, label }) => {
                    const text = optionText(key);
                    const isSelected = selectedThis === key;
                    const isCorrect = showExplanation && key === q.correctOption;
                    const isWrong = showExplanation && isSelected && key !== q.correctOption;

                    let bg = "rgba(0,0,0,0.025)";
                    let border = "1px solid rgba(0,0,0,0.06)";
                    let color = "#1c1c1e";

                    if (isCorrect) { bg = "rgba(28,124,53,0.08)"; border = "1.5px solid rgba(28,124,53,0.30)"; color = "#1c7c35"; }
                    else if (isWrong) { bg = "rgba(192,57,43,0.08)"; border = "1.5px solid rgba(192,57,43,0.30)"; color = "#c0392b"; }
                    else if (isSelected) { bg = "rgba(28,28,30,0.06)"; border = "1.5px solid rgba(28,28,30,0.20)"; }

                    return (
                      <motion.button key={key} onClick={() => selectAnswer(key)} whileTap={!selectedThis ? { scale: 0.98 } : {}}
                        disabled={!!selectedThis}
                        className="w-full rounded-2xl p-3.5 text-right flex items-center gap-3"
                        style={{ background: bg, border, transition: "all 0.2s" }}
                      >
                        <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: "rgba(0,0,0,0.06)", color: "#8e8e93" }}>{label}</span>
                        <p className="text-sm font-medium flex-1" style={{ color }}>{text}</p>
                        {isCorrect && <span className="text-base shrink-0">✓</span>}
                        {isWrong && <span className="text-base shrink-0">✗</span>}
                      </motion.button>
                    );
                  })}
                </div>

                <AnimatePresence>
                  {showExplanation && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="rounded-2xl p-3.5 overflow-hidden"
                      style={{ background: "rgba(28,28,30,0.04)", border: "1px solid rgba(28,28,30,0.08)" }}
                    >
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: "#8e8e93" }}>{lang === "tn" ? "الشرح" : "Explanation"}</p>
                      <p className="text-xs leading-relaxed" style={{ color: "#3c3c43" }}>{q.explanation}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.button
                  onClick={next}
                  disabled={!selectedThis}
                  whileTap={selectedThis ? { scale: 0.97 } : {}}
                  className="w-full h-13 rounded-2xl text-sm font-bold py-3.5"
                  style={{
                    background: selectedThis ? "rgba(28,28,30,0.92)" : "rgba(28,28,30,0.20)",
                    color: selectedThis ? "white" : "rgba(28,28,30,0.40)",
                    border: "1px solid rgba(255,255,255,0.10)",
                    boxShadow: selectedThis ? "0 4px 20px rgba(0,0,0,0.18)" : "none",
                  }}
                >
                  {lang === "tn"
                    ? (current + 1 >= questions.length ? "إنهاء الاختبار" : "السؤال التالي")
                    : (current + 1 >= questions.length ? "Finish Test" : "Next Question")} →
                </motion.button>
              </motion.div>
            )}

            {/* EVALUATING */}
            {phase === "evaluating" && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center py-10 gap-4">
                <div className="w-10 h-10 rounded-full border-2 animate-spin" style={{ borderColor: "rgba(28,28,30,0.10)", borderTopColor: "#1c1c1e" }} />
                <p className="text-sm font-medium" style={{ color: "#8e8e93" }}>{lang === "tn" ? "نحلل نتائجك..." : "Analyzing your results..."}</p>
              </motion.div>
            )}

            {/* RESULT */}
            {phase === "result" && result && levelInfo && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
                <div className="text-center">
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "#8e8e93" }}>
                    {lang === "tn" ? "نتيجة الاختبار" : "Test Result"}
                  </p>
                  <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-3" style={{ background: "rgba(28,28,30,0.06)", border: "2px solid rgba(28,28,30,0.12)" }}>
                    <span className="text-2xl font-bold" style={{ color: "#1c1c1e" }}>{result.percentage}%</span>
                  </div>
                  <h2 className="text-xl font-bold" style={{ color: "#1c1c1e", letterSpacing: "-0.02em" }}>
                    {result.score} / {result.total} {lang === "tn" ? "صواب" : "correct"}
                  </h2>
                  <p className="text-sm mt-1 leading-relaxed" style={{ color: "#3c3c43" }}>{result.feedback}</p>
                </div>

                <div className="rounded-2xl p-4" style={{ background: "rgba(0,0,0,0.03)", border: "1px solid rgba(0,0,0,0.07)" }}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: "#8e8e93" }}>
                    {lang === "tn" ? "تفاصيل الأداء" : "Performance Breakdown"}
                  </p>
                  {(["beginner", "intermediate", "advanced"] as const).map((lvl) => {
                    const label = LEVEL_LABELS[lang]?.[lvl]?.label ?? lvl;
                    const b = result.breakdown[lvl];
                    const pct = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
                    return (
                      <div key={lvl} className="flex items-center gap-3 mb-2.5 last:mb-0">
                        <span className="text-xs font-medium w-12 shrink-0" style={{ color: "#8e8e93" }}>{label}</span>
                        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.06)" }}>
                          <motion.div className="h-full rounded-full" style={{ background: pct >= 70 ? "#1c7c35" : pct >= 40 ? "#b8860b" : "#c0392b" }}
                            initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7, delay: 0.2 }}
                          />
                        </div>
                        <span className="text-xs font-bold w-8 text-left shrink-0" style={{ color: "#1c1c1e" }}>{b.correct}/{b.total}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl p-4 flex items-center gap-3" style={{ background: "rgba(28,28,30,0.04)", border: "1.5px solid rgba(28,28,30,0.10)" }}>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(28,28,30,0.08)" }}>
                    <span className="text-sm font-bold" style={{ color: "#1c1c1e" }}>{levelInfo.badge}</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: "#8e8e93" }}>{lang === "tn" ? "مستواك المحدد" : "Your Level"}</p>
                    <p className="text-base font-bold" style={{ color: "#1c1c1e" }}>{levelInfo.label}</p>
                  </div>
                </div>

                <motion.button
                  onClick={confirm}
                  whileTap={{ scale: 0.97 }}
                  className="w-full h-14 rounded-2xl text-sm font-bold"
                  style={{ background: "rgba(28,28,30,0.92)", color: "white", border: "1px solid rgba(255,255,255,0.10)", boxShadow: "0 4px 24px rgba(0,0,0,0.22)" }}
                >
                  {lang === "tn" ? "ابدأ رحلة التعلم ←" : "Start Learning Journey →"}
                </motion.button>
              </motion.div>
            )}

          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
