import { useState, useRef, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useGetLesson, useMarkLessonComplete, getGetLessonQueryKey } from "@workspace/api-client-react";
import { PageTransition } from "@/components/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";

interface ExamQuestion {
  id: string;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  correctOption: string;
  explanation: string;
}

function ScoreRing({ pct, correct, total, lang, c }: {
  pct: number;
  correct: number;
  total: number;
  lang: string;
  c: ReturnType<typeof import("@/hooks/use-colors").useColors>;
}) {
  const [display, setDisplay] = useState(0);
  const R = 52;
  const circumference = 2 * Math.PI * R;
  const pass = pct >= 70;
  const strokeColor = pass ? "#1c7c35" : "#c0392b";
  const offset = circumference - (pct / 100) * circumference;

  useEffect(() => {
    let start = 0;
    const step = () => {
      start += 2;
      if (start >= pct) { setDisplay(pct); return; }
      setDisplay(start);
      requestAnimationFrame(step);
    };
    const raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [pct]);

  return (
    <div className="flex flex-col items-center text-center py-4">
      <div className="relative mb-4" style={{ width: 128, height: 128 }}>
        <svg width={128} height={128} style={{ transform: "rotate(-90deg)" }}>
          <circle cx={64} cy={64} r={R} fill="none" strokeWidth={10}
            stroke={c.isDark ? "rgba(255,255,255,0.07)" : "rgba(28,28,30,0.07)"} />
          <motion.circle cx={64} cy={64} r={R} fill="none" strokeWidth={10}
            stroke={strokeColor}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1.1, ease: "easeOut", delay: 0.15 }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold leading-none" style={{ color: c.text }}>
            {display}%
          </span>
          <span className="text-[10px] font-semibold mt-0.5" style={{ color: c.textSub }}>
            {correct}/{total}
          </span>
        </div>
      </div>

      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
        <h2 className="text-lg font-bold mb-1" style={{ color: c.text }}>
          {lang === "tn"
            ? pass ? "أداء ممتاز — الدرس متقن" : "كمّل تمرّن، النجاح قريب"
            : pass ? "Excellent — Lesson mastered" : "Keep practicing!"}
        </h2>
        <p className="text-sm" style={{ color: c.textSub }}>
          {lang === "tn"
            ? `أجبت على ${correct} من ${total} سؤال صح`
            : `You answered ${correct} of ${total} correctly`}
        </p>

        <div className="flex justify-center gap-3 mt-4">
          {Array.from({ length: total }, (_, i) => (
            <motion.div
              key={i}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.7 + i * 0.08, type: "spring", stiffness: 400, damping: 20 }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold"
              style={{
                background: i < correct
                  ? (pass ? "rgba(28,124,53,0.12)" : "rgba(28,124,53,0.10)")
                  : "rgba(192,57,43,0.08)",
                border: `1.5px solid ${i < correct ? "rgba(28,124,53,0.30)" : "rgba(192,57,43,0.20)"}`,
                color: i < correct ? "#1c7c35" : "#c0392b",
              }}
            >
              {i < correct ? "✓" : "✗"}
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

type Phase = "reading" | "exam-ready" | "exam-loading" | "exam" | "result";

const OPTIONS = [
  { key: "a" as const, label: "أ" },
  { key: "b" as const, label: "ب" },
  { key: "c" as const, label: "ج" },
] as const;

export default function LessonDetail() {
  const { id } = useParams<{ id: string }>();
  const lessonId = parseInt(id || "0", 10);
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { lang } = useLanguage();
  const c = useColors();

  const { data: lesson, isLoading } = useGetLesson(lessonId, {
    query: { enabled: !!lessonId, queryKey: getGetLessonQueryKey(lessonId) },
  });

  const markComplete = useMarkLessonComplete({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["getProgress"] });
        setLocation("/lessons");
      },
    },
  });

  const [phase, setPhase] = useState<Phase>("reading");
  const [examQuestions, setExamQuestions] = useState<ExamQuestion[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [examAnswers, setExamAnswers] = useState<Record<string, string>>({});
  const [selectedThis, setSelectedThis] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [examScore, setExamScore] = useState<{ correct: number; total: number } | null>(null);

  const [showAskAI, setShowAskAI] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiHistory, setAiHistory] = useState<Array<{ q: string; a: string }>>([]);
  const aiInputRef = useRef<HTMLInputElement>(null);

  const goBack = () => {
    if (phase !== "reading") setPhase("reading");
    else setLocation("/lessons");
  };

  const handleAskAI = async () => {
    if (!aiQuestion.trim() || aiLoading || !lesson) return;
    const q = aiQuestion.trim();
    setAiQuestion("");
    setAiLoading(true);
    try {
      const r = await fetch("/api/openai/lesson-ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          topic: lesson.topic,
          userLevel: lesson.level,
          question: q,
          lessonContent: lesson.content,
          lessonTitle: lesson.title,
          lessonExample: lesson.examples,
          lang,
        }),
      });
      const data = await r.json();
      const answer = data.answer ?? (lang === "tn" ? "ما جاتش الإجابة، حاول مرة أخرى" : "No answer received, please try again");
      setAiHistory(prev => [...prev, { q, a: answer }]);
    } catch {
      setAiHistory(prev => [...prev, { q, a: lang === "tn" ? "خطأ في الاتصال، تأكد من الإنترنت" : "Connection error, check your internet" }]);
    } finally {
      setAiLoading(false);
      setTimeout(() => aiInputRef.current?.focus(), 100);
    }
  };

  const loadExam = async () => {
    setPhase("exam-loading");
    try {
      const r = await fetch(`/api/lessons/${lessonId}/generate-exam`, { method: "POST", credentials: "include" });
      const data = await r.json();
      setExamQuestions(data.questions ?? []);
      setCurrentQ(0);
      setExamAnswers({});
      setSelectedThis(null);
      setShowExplanation(false);
      setPhase("exam");
    } catch {
      setPhase("reading");
    }
  };

  const selectAnswer = (opt: string) => {
    if (selectedThis) return;
    setSelectedThis(opt);
    setShowExplanation(true);
  };

  const nextExamQ = () => {
    if (!selectedThis) return;
    const q = examQuestions[currentQ]!;
    const newAnswers = { ...examAnswers, [q.id]: selectedThis };
    setExamAnswers(newAnswers);
    setSelectedThis(null);
    setShowExplanation(false);

    if (currentQ + 1 >= examQuestions.length) {
      const correct = examQuestions.filter((eq) => newAnswers[eq.id] === eq.correctOption).length;
      setExamScore({ correct, total: examQuestions.length });
      setPhase("result");
    } else {
      setCurrentQ((c) => c + 1);
    }
  };

  const completeLesson = () => {
    const score = examScore ? Math.round((examScore.correct / examScore.total) * 100) : 100;
    markComplete.mutate({ lessonId, data: { score } });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen p-6" style={{ background: c.bg }}>
        <Skeleton className="w-12 h-9 rounded-2xl mb-8" />
        <Skeleton className="h-7 w-3/4 mb-3 rounded-2xl" />
        <Skeleton className="h-4 w-1/3 mb-10 rounded-xl" />
        <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-4 w-full rounded-xl" />)}</div>
      </div>
    );
  }

  if (!lesson) return null;

  const levelLabel = lesson.level === "beginner"
    ? (lang === "tn" ? "مبتدئ" : "Beginner")
    : lesson.level === "intermediate"
      ? (lang === "tn" ? "متوسط" : "Intermediate")
      : (lang === "tn" ? "متقدم" : "Advanced");

  const q = examQuestions[currentQ];
  const examProgress = examQuestions.length > 0 ? ((currentQ + (selectedThis ? 1 : 0)) / examQuestions.length) * 100 : 0;

  const optionText = (opt: "a" | "b" | "c") =>
    opt === "a" ? q?.optionA : opt === "b" ? q?.optionB : q?.optionC;

  const backLabel = lang === "tn"
    ? (phase === "reading" ? "← رجع" : "← الدرس")
    : (phase === "reading" ? "← Back" : "← Lesson");

  const primaryBtnStyle = (active: boolean) => ({
    background: active ? (c.isDark ? "rgba(255,255,255,0.14)" : "rgba(28,28,30,0.90)") : (c.isDark ? "rgba(255,255,255,0.05)" : "rgba(28,28,30,0.22)"),
    backdropFilter: "blur(12px)",
    color: active ? (c.isDark ? "#f2f2f7" : "white") : (c.isDark ? "rgba(255,255,255,0.25)" : "rgba(28,28,30,0.40)"),
    border: "1px solid rgba(255,255,255,0.10)",
    boxShadow: active ? "0 4px 20px rgba(0,0,0,0.20)" : "none",
  });

  return (
    <div className="min-h-[100dvh] w-full flex justify-center" style={{ background: c.bg }}>
      <div className="w-full max-w-[430px] relative flex flex-col h-[100dvh]" style={{ background: c.bg }}>

        {/* Header */}
        <header className="px-5 py-3 flex items-center justify-between sticky top-0 z-50"
          style={{ background: c.header, backdropFilter: "blur(24px)", borderBottom: `1px solid ${c.headerBorder}` }}>
          <motion.button onClick={goBack} whileTap={{ scale: 0.92 }}
            className="px-3.5 py-2 rounded-2xl text-xs font-semibold"
            style={{ background: c.btnMuted, color: c.text }}>
            {backLabel}
          </motion.button>
          <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full"
            style={{ background: c.tag, color: c.textSub }}>
            {phase === "reading" || phase === "exam-ready" || phase === "exam-loading"
              ? levelLabel
              : phase === "exam" && q
                ? `${currentQ + 1}/${examQuestions.length}`
                : lang === "tn" ? "النتيجة" : "Result"
            }
          </span>
          <div className="w-16" />
        </header>

        {/* READING PHASE */}
        {(phase === "reading") && (
          <>
            <main className="flex-1 overflow-y-auto pb-32 px-5 pt-6 no-scrollbar">
              <PageTransition>
                <h1 className="text-2xl font-bold mb-1 leading-snug" style={{ color: c.text, letterSpacing: "-0.02em" }}>{lesson.title}</h1>
                <p className="text-sm font-medium mb-6" style={{ color: c.textSub }}>{lesson.topic}</p>
                {/* Level badge */}
                <div className="flex items-center gap-2 mb-4">
                  <span className="px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase tracking-widest"
                    style={{
                      background: lesson.level === "beginner" ? "rgba(28,124,53,0.10)" : lesson.level === "intermediate" ? "rgba(255,159,10,0.10)" : "rgba(192,57,43,0.10)",
                      color: lesson.level === "beginner" ? "#1c7c35" : lesson.level === "intermediate" ? "#b06000" : "#c0392b",
                      border: `1px solid ${lesson.level === "beginner" ? "rgba(28,124,53,0.25)" : lesson.level === "intermediate" ? "rgba(255,159,10,0.25)" : "rgba(192,57,43,0.25)"}`,
                    }}>
                    {levelLabel}
                  </span>
                  <span className="text-[10px]" style={{ color: c.textSub }}>{lesson.topic}</span>
                </div>

                <div className="flex flex-col gap-2 mb-6" dir="rtl">
                  {lesson.content.split("\n\n").filter(Boolean).map((p, i) => (
                    <p key={i} className="text-sm leading-relaxed" style={{ color: c.textMuted }}>{p}</p>
                  ))}
                </div>

                {/* CSS/SVG Diagram */}
                <LessonDiagram topic={lesson.topic} c={c} />

                <div className="flex flex-col gap-3 mt-3">
                  <DetailSection title={lang === "tn" ? "أمثلة عملية" : "Examples"} content={lesson.examples} c={c} />
                  <DetailSection title={lang === "tn" ? "إدارة المخاطر" : "Risk Advice"} content={lesson.riskAdvice} c={c} />
                  <DetailSection title={lang === "tn" ? "الأخطاء الشائعة" : "Common Mistakes"} content={lesson.commonMistakes} c={c} />
                  <DetailSection title={lang === "tn" ? "خطوات عملية" : "Practical Steps"} content={lesson.practicalSteps} c={c} />
                </div>
              </PageTransition>
            </main>
            <div className="absolute bottom-0 w-full px-5 py-4 pb-safe"
              style={{ background: c.header, backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)", borderTop: `1px solid ${c.headerBorder}` }}>
              <div className="flex gap-3">
                <motion.button
                  onClick={() => {
                    setShowAskAI(true);
                    setAiHistory([]);
                    setAiQuestion("");
                    setTimeout(() => aiInputRef.current?.focus(), 380);
                  }}
                  whileTap={{ scale: 0.97 }}
                  className="h-14 rounded-2xl text-sm font-bold flex items-center justify-center px-5 shrink-0"
                  style={{
                    background: c.isDark ? "rgba(255,255,255,0.08)" : "rgba(142,142,147,0.12)",
                    color: c.text,
                    border: `1px solid ${c.cardBorder}`,
                    backdropFilter: "blur(12px)",
                  }}>
                  {lang === "tn" ? "اسأل AI" : "Ask AI"}
                </motion.button>
                <motion.button onClick={loadExam} whileTap={{ scale: 0.97 }}
                  className="flex-1 h-14 rounded-2xl text-sm font-bold flex items-center justify-center"
                  style={primaryBtnStyle(true)}>
                  {lang === "tn" ? "ابدأ الامتحان ←" : "Take Exam ←"}
                </motion.button>
              </div>
            </div>
          </>
        )}

        {/* EXAM LOADING */}
        {phase === "exam-loading" && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4">
            <div className="w-10 h-10 rounded-full border-2 animate-spin"
              style={{ borderColor: c.section, borderTopColor: c.isDark ? "#aeaeb2" : "#1c1c1e" }} />
            <p className="text-sm font-medium" style={{ color: c.textSub }}>{lang === "tn" ? "نجهز أسئلة الامتحان..." : "Generating exam questions..."}</p>
          </div>
        )}

        {/* EXAM PHASE */}
        {phase === "exam" && q && (
          <>
            <main className="flex-1 overflow-y-auto pb-32 px-5 pt-6 no-scrollbar">
              <AnimatePresence mode="wait">
                <motion.div key={currentQ} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.22 }} className="flex flex-col gap-4" dir="rtl">

                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: c.section }}>
                    <motion.div className="h-full rounded-full"
                      style={{ background: c.isDark ? "#aeaeb2" : "#1c1c1e" }}
                      animate={{ width: `${examProgress}%` }} transition={{ duration: 0.35 }}
                    />
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>
                      {lang === "tn" ? "امتحان الدرس" : "Lesson Exam"} — {lesson.topic}
                    </p>
                    <p className="text-base font-bold leading-snug" style={{ color: c.text }}>{q.question}</p>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {OPTIONS.map(({ key, label }) => {
                      const text = optionText(key);
                      const isSelected = selectedThis === key;
                      const isCorrect = showExplanation && key === q.correctOption;
                      const isWrong = showExplanation && isSelected && key !== q.correctOption;

                      let bg = c.section;
                      let border = `1px solid ${c.sectionBorder}`;
                      let color = c.text;

                      if (isCorrect) { bg = "rgba(28,124,53,0.08)"; border = "1.5px solid rgba(28,124,53,0.30)"; color = "#1c7c35"; }
                      else if (isWrong) { bg = "rgba(192,57,43,0.08)"; border = "1.5px solid rgba(192,57,43,0.30)"; color = "#c0392b"; }
                      else if (isSelected) { bg = c.isDark ? "rgba(255,255,255,0.08)" : "rgba(28,28,30,0.06)"; border = `1.5px solid ${c.isDark ? "rgba(255,255,255,0.20)" : "rgba(28,28,30,0.20)"}`; }

                      return (
                        <motion.button key={key} onClick={() => selectAnswer(key)} whileTap={!selectedThis ? { scale: 0.98 } : {}}
                          disabled={!!selectedThis}
                          className="w-full rounded-2xl p-3.5 text-right flex items-center gap-3"
                          style={{ background: bg, border, transition: "all 0.2s" }}>
                          <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                            style={{ background: c.tag, color: c.textSub }}>{label}</span>
                          <p className="text-sm font-medium flex-1" style={{ color }}>{text}</p>
                          {isCorrect && <span className="text-base shrink-0">✓</span>}
                          {isWrong && <span className="text-base shrink-0">✗</span>}
                        </motion.button>
                      );
                    })}
                  </div>

                  <AnimatePresence>
                    {showExplanation && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                        className="rounded-2xl p-3.5 overflow-hidden"
                        style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                        <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>الشرح</p>
                        <p className="text-xs leading-relaxed" style={{ color: c.textMuted }}>{q.explanation}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                </motion.div>
              </AnimatePresence>
            </main>
            <div className="absolute bottom-0 w-full px-5 py-4 pb-safe"
              style={{ background: c.header, backdropFilter: "blur(24px)", borderTop: `1px solid ${c.headerBorder}` }}>
              <motion.button onClick={nextExamQ} disabled={!selectedThis} whileTap={selectedThis ? { scale: 0.97 } : {}}
                className="w-full h-14 rounded-2xl text-sm font-bold flex items-center justify-center"
                style={primaryBtnStyle(!!selectedThis)}>
                {currentQ + 1 >= examQuestions.length
                  ? (lang === "tn" ? "إنهاء الامتحان" : "Finish Exam")
                  : (lang === "tn" ? "السؤال التالي →" : "Next →")}
              </motion.button>
            </div>
          </>
        )}

        {/* RESULT PHASE */}
        {phase === "result" && examScore && (
          <>
            <main className="flex-1 overflow-y-auto pb-32 px-5 pt-6 no-scrollbar">
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5" dir="rtl">

                <ScoreRing
                  pct={Math.round((examScore.correct / examScore.total) * 100)}
                  correct={examScore.correct}
                  total={examScore.total}
                  lang={lang}
                  c={c}
                />

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                    {lang === "tn" ? "مراجعة الإجابات" : "Answer Review"}
                  </p>
                  <div className="flex flex-col gap-2">
                    {examQuestions.map((eq, i) => {
                      const userAns = examAnswers[eq.id];
                      const isCorrect = userAns === eq.correctOption;
                      const correctText = eq.correctOption === "a" ? eq.optionA : eq.correctOption === "b" ? eq.optionB : eq.optionC;
                      return (
                        <div key={eq.id} className="rounded-2xl p-3.5"
                          style={{ background: isCorrect ? "rgba(28,124,53,0.06)" : "rgba(192,57,43,0.06)", border: `1px solid ${isCorrect ? "rgba(28,124,53,0.15)" : "rgba(192,57,43,0.15)"}` }}>
                          <div className="flex items-start gap-2 mb-1.5">
                            <span className="text-sm shrink-0 mt-0.5">{isCorrect ? "✓" : "✗"}</span>
                            <p className="text-xs font-semibold leading-snug flex-1" style={{ color: c.text }}>{i + 1}. {eq.question}</p>
                          </div>
                          {!isCorrect && (
                            <p className="text-[11px] mr-5" style={{ color: "#1c7c35" }}>
                              {lang === "tn" ? "الإجابة الصحيحة:" : "Correct:"} {correctText}
                            </p>
                          )}
                          <p className="text-[11px] leading-relaxed mt-1 mr-5" style={{ color: c.textSub }}>{eq.explanation}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </motion.div>
            </main>
            <div className="absolute bottom-0 w-full px-5 py-4 pb-safe"
              style={{ background: c.header, backdropFilter: "blur(24px)", borderTop: `1px solid ${c.headerBorder}` }}>
              <motion.button onClick={completeLesson} disabled={markComplete.isPending} whileTap={{ scale: 0.97 }}
                className="w-full h-14 rounded-2xl text-sm font-bold flex items-center justify-center"
                style={primaryBtnStyle(!markComplete.isPending)}>
                {markComplete.isPending
                  ? (lang === "tn" ? "جاري الحفظ..." : "Saving...")
                  : (lang === "tn" ? "أكمل الدرس ✓" : "Complete Lesson ✓")}
              </motion.button>
            </div>
          </>
        )}

      {/* ─── Ask AI Drawer Overlay ─── */}
      <AnimatePresence>
        {showAskAI && (
          <>
            {/* backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-0 z-40"
              style={{ background: "rgba(0,0,0,0.42)", backdropFilter: "blur(5px)", WebkitBackdropFilter: "blur(5px)" }}
              onClick={() => setShowAskAI(false)}
            />
            {/* drawer */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 380 }}
              className="absolute bottom-0 left-0 right-0 z-50 rounded-t-3xl flex flex-col"
              style={{
                background: c.card,
                backdropFilter: "blur(36px)",
                WebkitBackdropFilter: "blur(36px)",
                borderTop: `1px solid ${c.cardBorder}`,
                boxShadow: "0 -8px 40px rgba(0,0,0,0.18)",
                maxHeight: "78vh",
              }}
            >
              {/* handle */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-9 h-1 rounded-full" style={{ background: c.sectionBorder }} />
              </div>

              {/* drawer header */}
              <div className="flex items-center justify-between px-5 pt-2 pb-4"
                style={{ borderBottom: `1px solid ${c.sectionBorder}` }}>
                <div>
                  <p className="text-[15px] font-bold" style={{ color: c.text }}>
                    {lang === "tn" ? "اسأل AI عن الدرس" : "Ask AI about this lesson"}
                  </p>
                  <p className="text-xs mt-0.5 truncate max-w-[230px]" style={{ color: c.textSub }}>
                    {lesson.title}
                  </p>
                </div>
                <motion.button
                  onClick={() => setShowAskAI(false)}
                  whileTap={{ scale: 0.86 }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                  style={{ background: c.section, color: c.textSub }}
                >✕</motion.button>
              </div>

              {/* Live visual for lesson topic — shows only when chat is new */}
              {aiHistory.length === 0 && !aiLoading && lesson?.topic && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="px-4 py-3 overflow-hidden"
                  style={{ borderBottom: `1px solid ${c.sectionBorder}` }}
                >
                  <p className="text-[9px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textMuted }}>
                    {lang === "tn" ? "الشارت التعليمي — اسأل عنه" : "Teaching Visual — Ask about it"}
                  </p>
                  <LessonDiagram topic={lesson.topic} c={c} />
                </motion.div>
              )}

              {/* messages area */}
              <div className="flex-1 overflow-y-auto px-5 py-4 no-scrollbar flex flex-col gap-3 min-h-0">
                {aiHistory.length === 0 && !aiLoading && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex flex-col items-center justify-center py-10 text-center gap-3"
                  >
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
                      style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                      <span className="text-xl font-black tracking-tighter" style={{ color: c.text }}>AI</span>
                    </div>
                    <div>
                      <p className="text-sm font-semibold mb-1" style={{ color: c.text }}>
                        {lang === "tn" ? "اسأل عن أي شيء في الدرس" : "Ask anything about this lesson"}
                      </p>
                      <p className="text-xs leading-relaxed max-w-[200px]" style={{ color: c.textSub }}>
                        {lang === "tn"
                          ? "شرح مفهوم، مثال عملي، كيفاش تطبق..."
                          : "Explain a concept, practical example, how to apply..."}
                      </p>
                    </div>
                  </motion.div>
                )}

                {aiHistory.map((item, i) => (
                  <div key={i} className="flex flex-col gap-2">
                    {/* user bubble */}
                    <div
                      className="self-end max-w-[85%] px-4 py-3 text-sm leading-relaxed"
                      dir={lang === "tn" ? "rtl" : "ltr"}
                      style={{
                        background: c.isDark ? "rgba(255,255,255,0.13)" : "rgba(28,28,30,0.88)",
                        color: c.isDark ? "#f2f2f7" : "white",
                        borderRadius: "18px 18px 4px 18px",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.14)",
                      }}>
                      {item.q}
                    </div>
                    {/* ai bubble */}
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="self-start max-w-[92%] px-4 py-3 text-sm leading-relaxed"
                      dir={lang === "tn" ? "rtl" : "ltr"}
                      style={{
                        background: c.section,
                        border: `1px solid ${c.sectionBorder}`,
                        color: c.text,
                        borderRadius: "18px 18px 18px 4px",
                      }}>
                      {item.a}
                    </motion.div>
                  </div>
                ))}

                {aiLoading && (
                  <div className="flex items-center gap-2.5 px-1 py-1">
                    <div className="flex gap-1.5 items-center">
                      {[0, 1, 2].map(idx => (
                        <motion.div key={idx} className="w-2 h-2 rounded-full"
                          style={{ background: c.textSub }}
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.8, 1, 0.8] }}
                          transition={{ duration: 1.1, repeat: Infinity, delay: idx * 0.22 }}
                        />
                      ))}
                    </div>
                    <span className="text-xs" style={{ color: c.textSub }}>
                      {lang === "tn" ? "جاري التفكير..." : "Thinking..."}
                    </span>
                  </div>
                )}
              </div>

              {/* input row */}
              <div className="px-4 pb-10 pt-3" style={{ borderTop: `1px solid ${c.sectionBorder}` }}>
                <div className="flex gap-2 items-center px-4 py-3 rounded-2xl"
                  style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                  <input
                    ref={aiInputRef}
                    type="text"
                    value={aiQuestion}
                    onChange={e => setAiQuestion(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !aiLoading) handleAskAI(); }}
                    placeholder={lang === "tn" ? "اكتب سؤالك عن الدرس..." : "Ask about this lesson..."}
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: c.text, fontFamily: "inherit" }}
                    dir={lang === "tn" ? "rtl" : "ltr"}
                  />
                  <motion.button
                    onClick={handleAskAI}
                    disabled={!aiQuestion.trim() || aiLoading}
                    whileTap={{ scale: 0.88 }}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[9px] font-bold"
                    style={{
                      background: aiQuestion.trim() && !aiLoading
                        ? (c.isDark ? "rgba(255,255,255,0.14)" : "rgba(28,28,30,0.90)")
                        : c.btnMuted,
                      color: aiQuestion.trim() && !aiLoading
                        ? (c.isDark ? "#f2f2f7" : "white")
                        : c.textSub,
                      backdropFilter: "blur(8px)",
                      transition: "all 0.18s",
                    }}
                  >
                    {lang === "tn" ? "أرسل" : "Send"}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      </div>
    </div>
  );
}

function DetailSection({ title, content, c }: { title: string; content: string; c: ReturnType<typeof useColors> }) {
  if (!content) return null;
  return (
    <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
      <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>{title}</p>
      <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: c.textMuted }}>{content}</p>
    </div>
  );
}

function LessonDiagram({ topic, c }: { topic: string; c: ReturnType<typeof useColors> }) {
  const topicLow = topic.toLowerCase();

  if (topicLow.includes("trend") || topicLow.includes("ترند") || topicLow.includes("اتجاه")) {
    return (
      <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
        <p className="text-[9px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>Trend Diagram</p>
        <svg viewBox="0 0 300 100" className="w-full" style={{ height: 80 }}>
          <polyline points="10,80 60,65 110,50 160,35 210,22 260,10" fill="none" stroke="#1c7c35" strokeWidth="2.5" strokeLinecap="round" />
          <polyline points="10,80 60,72 110,68 160,72 210,66 260,70" fill="none" stroke={c.isDark ? "rgba(255,255,255,0.20)" : "rgba(0,0,0,0.15)"} strokeWidth="1.5" strokeDasharray="4,3" />
          {[{x:10,y:80},{x:110,y:50},{x:210,y:22},{x:260,y:10}].map((p,i) => (
            <circle key={i} cx={p.x} cy={p.y} r="3.5" fill="#1c7c35" />
          ))}
          <text x="10" y="95" fontSize="8" fill={c.isDark ? "rgba(255,255,255,0.40)" : "rgba(0,0,0,0.35)"}>Start</text>
          <text x="230" y="8" fontSize="8" fill="#1c7c35">Uptrend</text>
        </svg>
      </div>
    );
  }

  if (topicLow.includes("risk") || topicLow.includes("خطر") || topicLow.includes("مخاطر")) {
    return (
      <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
        <p className="text-[9px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>Risk / Reward</p>
        <div className="flex items-end gap-2 h-16">
          <div className="flex flex-col items-center gap-1 flex-1">
            <div className="w-full rounded-t-lg" style={{ height: 28, background: "rgba(192,57,43,0.20)", border: "1px solid rgba(192,57,43,0.35)" }} />
            <p className="text-[9px] font-bold" style={{ color: "#c0392b" }}>Risk 1x</p>
          </div>
          <div className="flex flex-col items-center gap-1" style={{ flex: 2 }}>
            <div className="w-full rounded-t-lg" style={{ height: 56, background: "rgba(28,124,53,0.15)", border: "1px solid rgba(28,124,53,0.35)" }} />
            <p className="text-[9px] font-bold" style={{ color: "#1c7c35" }}>Reward 2x</p>
          </div>
          <div className="flex flex-col items-center gap-1" style={{ flex: 3 }}>
            <div className="w-full rounded-t-lg" style={{ height: 80, background: "rgba(28,124,53,0.25)", border: "1px solid rgba(28,124,53,0.45)" }} />
            <p className="text-[9px] font-bold" style={{ color: "#1c7c35" }}>Reward 3x</p>
          </div>
        </div>
      </div>
    );
  }

  if (topicLow.includes("candle") || topicLow.includes("شمعة") || topicLow.includes("chart") || topicLow.includes("رسم")) {
    const candles = [
      { o:65, c:45, h:70, l:40, dir:"down" },
      { o:45, c:55, h:60, l:42, dir:"up" },
      { o:55, c:72, h:78, l:52, dir:"up" },
      { o:72, c:60, h:76, l:55, dir:"down" },
      { o:60, c:75, h:80, l:58, dir:"up" },
    ];
    return (
      <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
        <p className="text-[9px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>Candlestick Chart</p>
        <svg viewBox="0 0 300 90" className="w-full" style={{ height: 90 }}>
          {candles.map((cd, i) => {
            const x = 25 + i * 55;
            const color = cd.dir === "up" ? "#1c7c35" : "#c0392b";
            const top = Math.min(cd.o, cd.c);
            const bot = Math.max(cd.o, cd.c);
            return (
              <g key={i}>
                <line x1={x} y1={cd.h} x2={x} y2={cd.l} stroke={color} strokeWidth="1.5" />
                <rect x={x - 10} y={top} width={20} height={Math.max(bot - top, 3)} fill={color} rx="2" />
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (topicLow.includes("support") || topicLow.includes("resistance") || topicLow.includes("دعم") || topicLow.includes("مقاومة")) {
    return (
      <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
        <p className="text-[9px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>Support & Resistance</p>
        <svg viewBox="0 0 300 90" className="w-full" style={{ height: 80 }}>
          <line x1="0" y1="20" x2="300" y2="20" stroke="#c0392b" strokeWidth="1.5" strokeDasharray="6,3" />
          <line x1="0" y1="70" x2="300" y2="70" stroke="#1c7c35" strokeWidth="1.5" strokeDasharray="6,3" />
          <polyline points="10,65 50,60 90,68 130,25 170,30 210,22 250,25 290,28" fill="none" stroke={c.isDark ? "rgba(255,255,255,0.55)" : "rgba(28,28,30,0.55)"} strokeWidth="2" />
          <text x="5" y="16" fontSize="8" fill="#c0392b" fontWeight="700">Resistance</text>
          <text x="5" y="83" fontSize="8" fill="#1c7c35" fontWeight="700">Support</text>
        </svg>
      </div>
    );
  }

  if (topicLow.includes("leverage") || topicLow.includes("رافعة") || topicLow.includes("profit") || topicLow.includes("ربح")) {
    return (
      <div className="rounded-2xl p-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
        <p className="text-[9px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>Leverage Impact</p>
        <div className="flex gap-3 items-end">
          {[{lev:"1x",gain:10,loss:5},{lev:"5x",gain:50,loss:25},{lev:"10x",gain:100,loss:50}].map(l => (
            <div key={l.lev} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full flex gap-0.5 items-end" style={{ height: 56 }}>
                <div className="flex-1 rounded-t" style={{ height: `${l.gain * 0.56}px`, background: "rgba(28,124,53,0.25)", border: "1px solid rgba(28,124,53,0.40)" }} />
                <div className="flex-1 rounded-t" style={{ height: `${l.loss * 0.56}px`, background: "rgba(192,57,43,0.20)", border: "1px solid rgba(192,57,43,0.35)" }} />
              </div>
              <p className="text-[10px] font-bold" style={{ color: c.text }}>{l.lev}</p>
              <p className="text-[8px]" style={{ color: c.textSub }}>+{l.gain}%/-{l.loss}%</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
