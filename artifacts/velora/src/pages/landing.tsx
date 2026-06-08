import { useState } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useColors } from "@/hooks/use-colors";

const FEATURES = [
  {
    title: "Professional Candlestick Charts",
    titleAr: "رسوم بيانية احترافية",
    desc: "Full candlestick charts with EMA9/21, Fibonacci retracements, support/resistance, and volume bars.",
    descAr: "رسوم شموع يابانية مع EMA وفيبوناتشي ومستويات الدعم والمقاومة.",
  },
  {
    title: "50-Question Adaptive System",
    titleAr: "نظام 50 سؤال تكيفي",
    desc: "Questions get harder as you improve — tailored to your exact level.",
    descAr: "الأسئلة تصعب مع تقدمك — مخصصة لمستواك بالضبط.",
  },
  {
    title: "Live Demo Trading with Leverage",
    titleAr: "تداول تجريبي مباشر بالرافعة",
    desc: "Trade with up to 100x leverage. Practice TP/SL, track win rate and P&L per session.",
    descAr: "تداول برافعة حتى 100x. تدرب على TP/SL وتابع نسبة فوزك.",
  },
  {
    title: "AI Mentor Chat",
    titleAr: "مساعد AI للتداول",
    desc: "Voice-enabled AI assistant answers your trading questions instantly.",
    descAr: "مساعد AI بالصوت يجيب على أسئلة التداول فوراً.",
  },
  {
    title: "15 Structured Lessons",
    titleAr: "15 درساً منظماً",
    desc: "From beginner to advanced — complete lessons, pass exams, track progress.",
    descAr: "من مبتدئ لمتقدم — أكمل الدروس، اجتز الامتحانات، تابع تقدمك.",
  },
  {
    title: "Real Leverage Math",
    titleAr: "حسابات الرافعة الحقيقية",
    desc: "Learn P&L, margin, stop loss, take profit — with real numbers.",
    descAr: "تعلم الربح/الخسارة، الهامش، وقف الخسارة — بأرقام حقيقية.",
  },
];

const PLANS = [
  { label: "1 Month", labelAr: "شهر واحد", price: "$1.99", note: "~6.2 TND" },
  { label: "3 Months", labelAr: "3 أشهر", price: "$4.99", note: "~15.6 TND", popular: true },
  { label: "6 Months", labelAr: "6 أشهر", price: "$9.99", note: "~31.2 TND", best: true },
];

const STATS = [
  { value: "50+", label: "Questions per user", labelAr: "سؤال لكل مستخدم" },
  { value: "15", label: "Structured lessons", labelAr: "درس منظم" },
  { value: "4", label: "Market types", labelAr: "نوع سوق" },
  { value: "3", label: "Difficulty levels", labelAr: "مستوى صعوبة" },
];

export default function Landing() {
  const [, setLocation] = useLocation();
  const c = useColors();
  const isAr = false;
  const card = {
    background: c.card,
    backdropFilter: "blur(20px)",
    border: `1px solid ${c.cardBorder}`,
    boxShadow: c.cardShadow,
  };

  return (
    <div className="min-h-[100dvh] w-full" style={{ background: c.bg }}>
      <div className="w-full max-w-[430px] mx-auto px-5 pb-20">

        {/* Nav */}
        <nav className="flex items-center justify-between py-5">
          <h1 className="text-lg font-black" style={{ color: c.text, letterSpacing: "-0.03em" }}>Velora</h1>
          <div className="flex gap-2">
            <motion.button onClick={() => setLocation("/login")} whileTap={{ scale: 0.93 }}
              className="px-4 py-2 rounded-2xl text-sm font-semibold"
              style={{ background: c.btnMuted, color: c.text }}>
              Login
            </motion.button>
            <motion.button onClick={() => setLocation("/register")} whileTap={{ scale: 0.93 }}
              className="px-4 py-2 rounded-2xl text-sm font-bold"
              style={{ background: c.btn, color: c.btnText }}>
              Start Free
            </motion.button>
          </div>
        </nav>

        {/* Hero */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="text-center pt-8 pb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-6"
            style={{ background: "rgba(28,124,53,0.10)", border: "1px solid rgba(28,124,53,0.25)" }}>
            <span className="w-1.5 h-1.5 rounded-full bg-green-600 animate-pulse" />
            <span className="text-[11px] font-bold" style={{ color: "#1c7c35" }}>3-Day Free Trial — No Card Required</span>
          </div>
          <h1 className="text-4xl font-black mb-4 leading-[1.08]" style={{ color: c.text, letterSpacing: "-0.03em" }}>
            Learn Trading.<br />
            <span style={{ color: "#1c7c35" }}>Trade Smart.</span>
          </h1>
          <p className="text-base leading-relaxed mb-8" style={{ color: c.textSub }}>
            AI-powered trading education for Arabic speakers — from your first trade to advanced strategies.
          </p>
          <motion.button onClick={() => setLocation("/register")} whileTap={{ scale: 0.96 }}
            className="w-full py-4 rounded-2xl text-base font-bold mb-3"
            style={{ background: "rgba(28,124,53,0.90)", color: "white", boxShadow: "0 8px 32px rgba(28,124,53,0.30)" }}>
            Start Learning Free — 3 Days
          </motion.button>
          <p className="text-xs" style={{ color: c.textSub }}>Then from $1.99/month · Cancel anytime</p>
        </motion.div>

        {/* Stats */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.10 }}
          className="grid grid-cols-2 gap-2 mb-8">
          {STATS.map((s, i) => (
            <div key={i} className="rounded-3xl px-4 py-4 text-center" style={card}>
              <p className="text-2xl font-black mb-0.5" style={{ color: c.text }}>{s.value}</p>
              <p className="text-[11px]" style={{ color: c.textSub }}>{isAr ? s.labelAr : s.label}</p>
            </div>
          ))}
        </motion.div>

        {/* Features */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mb-8">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: c.textSub }}>
            What You Get
          </p>
          <div className="flex flex-col gap-2.5">
            {FEATURES.map((f, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.04 }}
                className="rounded-3xl px-4 py-4" style={card}>
                <p className="text-sm font-bold mb-1" style={{ color: c.text }}>{isAr ? f.titleAr : f.title}</p>
                <p className="text-xs leading-relaxed" style={{ color: c.textSub }}>{isAr ? f.descAr : f.desc}</p>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* How it works */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.20 }} className="mb-8">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: c.textSub }}>
            How It Works
          </p>
          <div className="flex flex-col gap-2">
            {[
              { n: "1", t: "Register", d: "Create your account, no card needed. 3-day free trial starts immediately." },
              { n: "2", t: "Learn", d: "Complete adaptive lessons, answer questions, track your level progress." },
              { n: "3", t: "Practice", d: "Use the live simulator to trade Forex, Crypto, Gold with real indicators." },
              { n: "4", t: "Advance", d: "Pass exams, reach advanced level, and trade with confidence." },
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-4 px-4 py-3.5 rounded-3xl" style={card}>
                <div className="w-8 h-8 rounded-2xl flex items-center justify-center text-sm font-black shrink-0"
                  style={{ background: "rgba(28,124,53,0.12)", color: "#1c7c35" }}>
                  {step.n}
                </div>
                <div>
                  <p className="text-sm font-bold mb-0.5" style={{ color: c.text }}>{step.t}</p>
                  <p className="text-xs leading-relaxed" style={{ color: c.textSub }}>{step.d}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.section>

        {/* Pricing */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mb-8">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: c.textSub }}>
            Simple Pricing
          </p>
          <div className="flex flex-col gap-2">
            {PLANS.map((plan, i) => (
              <div key={i} className="rounded-3xl px-4 py-4 flex items-center justify-between"
                style={{ ...card, border: plan.popular ? "1.5px solid rgba(28,124,53,0.35)" : `1px solid ${c.cardBorder}` }}>
                <div className="flex items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold" style={{ color: c.text }}>{plan.label}</p>
                      {plan.popular && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold"
                          style={{ background: "rgba(28,124,53,0.12)", color: "#1c7c35" }}>Most Popular</span>
                      )}
                      {plan.best && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold"
                          style={{ background: "rgba(28,124,53,0.08)", color: "#1c7c35" }}>Best Value</span>
                      )}
                    </div>
                    <p className="text-[11px]" style={{ color: c.textSub }}>{plan.note}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-black" style={{ color: c.text }}>{plan.price}</p>
                  <p className="text-[9px]" style={{ color: "#1c7c35" }}>/ month</p>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-center mt-3" style={{ color: c.textSub }}>
            All plans include full access. Pay via Flouci, D17, CCP, Bank Transfer, or Crypto.
          </p>
        </motion.section>

        {/* Market simulator preview */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }} className="mb-8">
          <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: c.textSub }}>
            Supported Markets
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { name: "Forex", pairs: "EUR/USD · GBP/USD · USD/JPY", color: "#1c7c35" },
              { name: "Crypto", pairs: "BTC/USDT · ETH/USDT · SOL/USDT", color: "#b06000" },
              { name: "Gold", pairs: "XAU/USD · XAG/USD", color: "#c0a000" },
              { name: "Stocks", pairs: "AAPL · TSLA · NVDA · NASDAQ", color: "#8e8e93" },
            ].map((m, i) => (
              <div key={i} className="rounded-3xl p-4" style={card}>
                <p className="text-sm font-bold mb-1" style={{ color: m.color }}>{m.name}</p>
                <p className="text-[10px] leading-relaxed" style={{ color: c.textSub }}>{m.pairs}</p>
              </div>
            ))}
          </div>
        </motion.section>


        {/* CTA */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.33 }}
          className="rounded-3xl p-6 text-center mb-6"
          style={{ background: "rgba(28,124,53,0.07)", border: "1px solid rgba(28,124,53,0.20)" }}>
          <h2 className="text-xl font-black mb-2" style={{ color: c.text, letterSpacing: "-0.02em" }}>
            Ready to start trading smarter?
          </h2>
          <p className="text-sm mb-5" style={{ color: c.textSub }}>
            Join now and get 3 days free access to everything — no credit card.
          </p>
          <motion.button onClick={() => setLocation("/register")} whileTap={{ scale: 0.96 }}
            className="w-full py-4 rounded-2xl text-base font-bold"
            style={{ background: "rgba(28,124,53,0.90)", color: "white", boxShadow: "0 6px 24px rgba(28,124,53,0.25)" }}>
            Create Free Account
          </motion.button>
        </motion.section>

        {/* Footer */}
        <div className="text-center py-4">
          <p className="text-[11px]" style={{ color: c.textSub }}>
            Velora Trading Education · Tunisia · {new Date().getFullYear()}
          </p>
          <button onClick={() => setLocation("/terms")} className="text-[11px] mt-1" style={{ color: c.textSub }}>
            Terms of Service
          </button>
        </div>

      </div>
    </div>
  );
}
