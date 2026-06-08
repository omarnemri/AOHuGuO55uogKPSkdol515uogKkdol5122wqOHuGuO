import { useEffect, useState } from "react";
import { useGetProgress } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";

interface DetailStats {
  totalAnswered: number;
  correctAnswers: number;
  accuracy: number;
  topicStats: Record<string, { correct: number; total: number; label: string }>;
  weakTopics: string[];
  strongTopics: string[];
}

export default function Progress() {
  const { data: progress, isLoading } = useGetProgress();
  const { lang } = useLanguage();
  const [detail, setDetail] = useState<DetailStats | null>(null);

  useEffect(() => {
    fetch("/api/progress/stats", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setDetail(d))
      .catch(() => {});
  }, []);

  const simAccuracy = progress?.totalSimulationsPlayed
    ? Math.round(((progress?.correctSimulationAnswers || 0) / progress.totalSimulationsPlayed) * 100)
    : 0;

  const lessonProgress = Math.min(((progress?.totalLessonsCompleted || 0) / 15) * 100, 100);

  const levelLabel = progress?.level === "beginner"
    ? (lang === "tn" ? "مبتدئ" : "Beginner")
    : progress?.level === "intermediate"
      ? (lang === "tn" ? "متوسط" : "Intermediate")
      : progress?.level === "advanced"
        ? (lang === "tn" ? "متقدم" : "Advanced")
        : (lang === "tn" ? "مبتدئ" : "Novice");

  const T = {
    title: lang === "tn" ? "تقدمي" : "Progress",
    rank: lang === "tn" ? "مستواك الحالي" : "Current Level",
    learnProg: lang === "tn" ? "تقدم التعلم" : "Learning Progress",
    lessons: lang === "tn" ? "الدروس المكتملة" : "Lessons Done",
    sims: lang === "tn" ? "تمرينات" : "Simulations",
    simAcc: lang === "tn" ? "دقة التداول" : "Sim Accuracy",
    streak: lang === "tn" ? "يوم متتالي" : "Day Streak",
    exam: lang === "tn" ? "دقة الامتحانات" : "Exam Accuracy",
    examSub: lang === "tn" ? "نتيجة من الأسئلة" : "Question score",
    strengths: lang === "tn" ? "نقاط القوة" : "Strengths",
    weaknesses: lang === "tn" ? "نقاط الضعف" : "Needs Work",
    topicBreak: lang === "tn" ? "الأداء حسب الموضوع" : "Performance by Topic",
    correct: lang === "tn" ? "صواب" : "correct",
    of: lang === "tn" ? "من" : "of",
    noData: lang === "tn" ? "أكمل بعض الأسئلة لترى تحليلك هنا" : "Complete some questions to see your analysis",
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="p-5 pt-14 flex flex-col gap-5">
          <Skeleton className="h-8 w-32 rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-3xl" />
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-28 rounded-3xl" />)}
          </div>
        </div>
      </Layout>
    );
  }

  const topicEntries = detail ? Object.entries(detail.topicStats) : [];

  return (
    <Layout>
      <PageTransition className="px-5 pt-14 pb-10 flex flex-col gap-5">

        <header>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: "#1c1c1e", letterSpacing: "-0.02em" }} dir={lang === "tn" ? "rtl" : "ltr"}>{T.title}</h1>
        </header>

        {/* Level / Rank card */}
        <motion.div className="glass-card p-6 flex flex-col"
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: "#8e8e93" }}>{T.rank}</p>
              <h2 className="text-3xl font-bold" style={{ color: "#1c1c1e", letterSpacing: "-0.03em" }}>{levelLabel}</h2>
            </div>
            <div className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: "rgba(28,28,30,0.06)", border: "1.5px solid rgba(28,28,30,0.10)" }}>
              <span className="text-xl">
                {progress?.level === "advanced" ? "🏆" : progress?.level === "intermediate" ? "📈" : "🌱"}
              </span>
            </div>
          </div>
          <div>
            <div className="flex justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: "#8e8e93" }}>{T.learnProg}</span>
              <span className="text-[10px] font-bold" style={{ color: "#1c1c1e" }}>{Math.round(lessonProgress)}%</span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.06)" }}>
              <motion.div className="h-full rounded-full" style={{ background: "#1c1c1e" }}
                initial={{ width: 0 }} animate={{ width: `${lessonProgress}%` }}
                transition={{ duration: 0.9, ease: "easeOut", delay: 0.3 }}
              />
            </div>
            <p className="text-[10px] mt-1.5" style={{ color: "#8e8e93" }}>
              {progress?.totalLessonsCompleted || 0} / 15 {lang === "tn" ? "درس" : "lessons"}
            </p>
          </div>
        </motion.div>

        {/* Stats grid */}
        <StaggerContainer className="grid grid-cols-2 gap-3">
          {[
            { label: T.lessons, value: progress?.totalLessonsCompleted || 0, sub: `/ 15 ${lang === "tn" ? "درس" : "lessons"}` },
            { label: T.sims, value: progress?.totalSimulationsPlayed || 0, sub: `${progress?.correctSimulationAnswers || 0} ${lang === "tn" ? "صواب" : "correct"}` },
            { label: T.exam, value: `${detail?.accuracy ?? 0}%`, sub: `${detail?.correctAnswers ?? 0} ${T.of} ${detail?.totalAnswered ?? 0}` },
            { label: T.streak, value: progress?.currentStreak || 0, sub: lang === "tn" ? "يوم متتالي" : "consecutive days" },
          ].map((stat) => (
            <StaggerItem key={stat.label}>
              <div className="glass-card p-5 flex flex-col justify-between" style={{ minHeight: "100px" }}>
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "#8e8e93" }}>{stat.label}</p>
                <div>
                  <p className="text-3xl font-bold mt-2" style={{ color: "#1c1c1e", letterSpacing: "-0.03em" }}>{stat.value}</p>
                  <p className="text-[10px] mt-0.5" style={{ color: "#8e8e93" }}>{stat.sub}</p>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>

        {/* Simulation accuracy bar */}
        <div className="glass-card p-5">
          <div className="flex justify-between mb-2">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "#8e8e93" }}>{T.simAcc}</p>
            <p className="text-xs font-bold" style={{ color: "#1c1c1e" }}>{simAccuracy}%</p>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.06)" }}>
            <motion.div className="h-full rounded-full" style={{ background: "#1c1c1e" }}
              initial={{ width: 0 }} animate={{ width: `${simAccuracy}%` }}
              transition={{ duration: 0.8, ease: "easeOut", delay: 0.5 }}
            />
          </div>
          <p className="text-[10px] mt-1.5" style={{ color: "#8e8e93" }}>
            {progress?.correctSimulationAnswers || 0} {T.correct} {T.of} {progress?.totalSimulationsPlayed || 0}
          </p>
        </div>

        {/* Strengths & Weaknesses */}
        {detail && (detail.strongTopics.length > 0 || detail.weakTopics.length > 0) && (
          <div className="grid grid-cols-2 gap-3">
            {detail.strongTopics.length > 0 && (
              <div className="glass-card p-4">
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: "#1c7c35" }}>{T.strengths}</p>
                <div className="flex flex-col gap-1.5">
                  {detail.strongTopics.slice(0, 3).map((t) => (
                    <div key={t} className="flex items-center gap-1.5">
                      <span className="text-xs" style={{ color: "#1c7c35" }}>✓</span>
                      <p className="text-[11px] font-medium leading-tight" style={{ color: "#1c1c1e" }}>{t}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {detail.weakTopics.length > 0 && (
              <div className="glass-card p-4">
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: "#c0392b" }}>{T.weaknesses}</p>
                <div className="flex flex-col gap-1.5">
                  {detail.weakTopics.slice(0, 3).map((t) => (
                    <div key={t} className="flex items-center gap-1.5">
                      <span className="text-xs" style={{ color: "#c0392b" }}>↑</span>
                      <p className="text-[11px] font-medium leading-tight" style={{ color: "#1c1c1e" }}>{t}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Topic breakdown */}
        <div className="glass-card p-5">
          <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#8e8e93" }}>{T.topicBreak}</p>
          {topicEntries.length === 0 ? (
            <p className="text-sm text-center py-4" style={{ color: "#8e8e93" }}>{T.noData}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {topicEntries.map(([key, stats]) => {
                const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
                const barColor = pct >= 70 ? "#1c7c35" : pct >= 40 ? "#b8860b" : "#c0392b";
                return (
                  <div key={key}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium" style={{ color: "#1c1c1e" }}>{stats.label}</span>
                      <span className="text-xs font-bold" style={{ color: barColor }}>{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.06)" }}>
                      <motion.div className="h-full rounded-full" style={{ background: barColor }}
                        initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.7, ease: "easeOut", delay: 0.2 }}
                      />
                    </div>
                    <p className="text-[10px] mt-0.5" style={{ color: "#8e8e93" }}>
                      {stats.correct} / {stats.total}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </PageTransition>
    </Layout>
  );
}
