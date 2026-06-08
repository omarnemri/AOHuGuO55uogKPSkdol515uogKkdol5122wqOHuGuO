import { useState, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";

type Step = "info" | "verify" | "recovery";

export default function Register() {
  const { register } = useAuth();
  const [, setLocation] = useLocation();
  const { t, isRTL } = useLanguage();
  const c = useColors();

  const [step, setStep] = useState<Step>("info");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const infoReady = username.trim().length >= 3 && password.length >= 8 && password === confirm && termsAccepted;
  const emailReady = email.includes("@") && email.includes(".");
  const verifyReady = code.length === 6;

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!infoReady || !emailReady) return;
    setError(""); setLoading(true);
    try {
      const r = await fetch("/api/auth/send-verification", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase() }),
      });
      const data = await r.json();
      if (!r.ok) { setError(data.error ?? "خطأ في الإرسال"); return; }
      if (data.devCode) setDevCode(data.devCode);
      setStep("verify");
    } catch { setError(isRTL ? "خطأ في الاتصال" : "Connection error"); }
    finally { setLoading(false); }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyReady) return;
    setError(""); setLoading(true);
    try {
      const vr = await fetch("/api/auth/verify-code", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase(), code }),
      });
      const vData = await vr.json();
      if (!vr.ok) { setError(vData.error ?? (isRTL ? "الكود غلط" : "Wrong code")); setLoading(false); return; }

      const { recoveryCode: rc } = await register(username.trim(), password, email.toLowerCase());
      if (rc) {
        setRecoveryCode(rc);
        setStep("recovery");
      } else {
        setLocation("/");
      }
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(false); }
  };

  const handleResend = async () => {
    setCode(""); setError(""); setLoading(true);
    try {
      const r = await fetch("/api/auth/send-verification", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase() }),
      });
      const data = await r.json();
      if (data.devCode) setDevCode(data.devCode);
    } catch {}
    finally { setLoading(false); }
  };

  const handleCopy = () => {
    if (!recoveryCode) return;
    navigator.clipboard.writeText(recoveryCode).catch(() => {});
    setCopied(true);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => setCopied(false), 2500);
  };

  const inputStyle = { background: c.inputBg, border: `1px solid ${c.inputBorder}`, color: c.text, fontFamily: "inherit" };
  const btnActive = { background: c.btn, backdropFilter: "blur(12px)", color: c.btnText, border: "1px solid rgba(255,255,255,0.10)", boxShadow: "0 4px 20px rgba(0,0,0,0.22)" };
  const btnDim = { background: c.isDark ? "rgba(255,255,255,0.06)" : "rgba(28,28,30,0.28)", backdropFilter: "blur(12px)", color: c.isDark ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.70)", border: "1px solid rgba(255,255,255,0.10)" };

  const stepDone = (s: Step) => (s === "info" && (step === "verify" || step === "recovery")) || (s === "verify" && step === "recovery");
  const stepActive = (s: Step) => step === s;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col justify-end items-center" style={{ background: c.bg, position: "relative" }}>
      <div className="velora-ambient-bg" aria-hidden="true">
        <div className="orb-3" />
      </div>
      <div className="w-full max-w-[430px]" style={{ position: "relative", zIndex: 1 }}>
        <motion.div className="text-center pb-8 pt-14 px-8" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-4xl font-bold mb-2" style={{ color: c.text, letterSpacing: "-0.03em" }}>Velora</h1>
          <p className="text-sm font-medium" style={{ color: c.textSub }}>{t("register_subtitle")}</p>
        </motion.div>

        <motion.div className="rounded-t-[2.5rem] px-6 pt-7 pb-12"
          initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.45, ease: [0.25, 0.46, 0.45, 0.94] }}
          style={{ background: c.card, backdropFilter: "blur(40px)", borderTop: `1px solid ${c.cardBorder}`, boxShadow: "0 -12px 48px rgba(0,0,0,0.07)" }}>

          {step !== "recovery" && (
            <div className="flex gap-2 mb-6" dir={isRTL ? "rtl" : "ltr"}>
              {(["info", "verify"] as Step[]).map((s, i) => (
                <div key={s} className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold"
                      style={{
                        background: stepDone(s) || stepActive(s) ? c.btn : c.btnMuted,
                        color: stepDone(s) || stepActive(s) ? c.btnText : c.textSub,
                      }}>
                      {stepDone(s) ? "✓" : i + 1}
                    </div>
                    <span className="text-xs font-bold" style={{ color: stepActive(s) ? c.text : c.textSub }}>
                      {s === "info" ? t("register_step1") : t("register_step2")}
                    </span>
                  </div>
                  {i < 1 && <div className="flex-1 h-px" style={{ background: step !== "info" ? c.btnMuted : c.separator, minWidth: 16 }} />}
                </div>
              ))}
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === "info" && (
              <motion.form key="info" onSubmit={handleSendCode} className="flex flex-col gap-3"
                dir={isRTL ? "rtl" : "ltr"} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <h2 className="text-xl font-bold mb-1" style={{ color: c.text, letterSpacing: "-0.02em" }}>{t("register_title")}</h2>
                {[
                  { label: t("register_username"), value: username, setter: setUsername, ph: isRTL ? "3 أحرف على الأقل" : "Min 3 characters", type: "text", auto: "username" },
                  { label: t("register_email"), value: email, setter: setEmail, ph: "example@gmail.com", type: "email", auto: "email" },
                  { label: t("register_password"), value: password, setter: setPassword, ph: isRTL ? "8 أحرف على الأقل" : "Min 8 characters", type: "password", auto: "new-password" },
                  { label: t("register_confirm"), value: confirm, setter: setConfirm, ph: isRTL ? "أعد كتابة كلمة المرور" : "Repeat password", type: "password", auto: "new-password" },
                ].map(({ label, value, setter, ph, type, auto }) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{label}</label>
                    <input type={type} value={value} onChange={(e) => setter(e.target.value)} placeholder={ph} autoComplete={auto} required
                      className="w-full px-4 py-3.5 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                  </div>
                ))}

                <div className="flex items-start gap-2.5 pt-1" dir={isRTL ? "rtl" : "ltr"}>
                  <button type="button" onClick={() => setTermsAccepted((v) => !v)}
                    className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center mt-0.5 transition-all"
                    style={{ background: termsAccepted ? c.btn : c.btnMuted, border: `1px solid ${c.cardBorder}` }}>
                    {termsAccepted && <span className="text-[9px] font-bold" style={{ color: c.btnText }}>✓</span>}
                  </button>
                  <p className="text-xs leading-relaxed" style={{ color: c.textMuted }}>
                    {t("register_terms_agree")}{" "}
                    <Link href="/terms" className="font-bold underline" style={{ color: c.text }}>
                      {t("register_terms_link")}
                    </Link>
                  </p>
                </div>

                {error && <p className="text-sm font-medium text-center py-2 px-4 rounded-2xl" style={{ background: "rgba(255,59,48,0.08)", color: "#FF3B30" }}>{error}</p>}
                <motion.button type="submit" disabled={loading || !infoReady || !emailReady} whileTap={{ scale: 0.97 }}
                  className="w-full h-14 rounded-2xl text-sm font-bold mt-2"
                  style={infoReady && emailReady && !loading ? btnActive : btnDim}>
                  {loading ? t("register_sending") : t("register_send_code")}
                </motion.button>
                <div className="text-center">
                  <p className="text-sm" style={{ color: c.textSub }}>
                    {t("register_have_account")}{" "}
                    <Link href="/login" className="font-bold" style={{ color: c.text }}>{t("register_login")}</Link>
                  </p>
                </div>
              </motion.form>
            )}

            {step === "verify" && (
              <motion.form key="verify" onSubmit={handleVerifyAndRegister} className="flex flex-col gap-4"
                dir={isRTL ? "rtl" : "ltr"} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div>
                  <h2 className="text-xl font-bold mb-1" style={{ color: c.text }}>{t("register_step2")}</h2>
                  <p className="text-sm" style={{ color: c.textSub }}>{t("register_code_sent")}</p>
                  <p className="text-sm font-bold mt-0.5" style={{ color: c.text }}>{email}</p>
                </div>

                {devCode && (
                  <div className="rounded-2xl p-3" style={{ background: "rgba(28,124,53,0.07)", border: "1px solid rgba(28,124,53,0.20)" }}>
                    <p className="text-xs font-bold" style={{ color: "#1c7c35" }}>
                      {isRTL ? "بما أن GMAIL غير مهيأ، الكود:" : "Since GMAIL is not configured, code:"}{" "}
                      <span className="tracking-widest text-base">{devCode}</span>
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("register_enter_code")}</label>
                  <input type="text" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000" maxLength={6} inputMode="numeric" autoComplete="one-time-code"
                    className="w-full px-4 py-4 rounded-2xl text-2xl font-bold text-center tracking-[0.3em] outline-none" style={inputStyle} />
                </div>

                {error && <p className="text-sm font-medium text-center py-2 px-4 rounded-2xl" style={{ background: "rgba(255,59,48,0.08)", color: "#FF3B30" }}>{error}</p>}

                <motion.button type="submit" disabled={loading || !verifyReady} whileTap={{ scale: 0.97 }}
                  className="w-full h-14 rounded-2xl text-sm font-bold"
                  style={verifyReady && !loading ? btnActive : btnDim}>
                  {loading ? t("register_verifying") : t("register_verify")}
                </motion.button>

                <div className="flex items-center justify-between">
                  <motion.button type="button" onClick={() => setStep("info")} whileTap={{ scale: 0.95 }}
                    className="text-sm font-bold" style={{ color: c.textSub }}>{t("lesson_back")}</motion.button>
                  <motion.button type="button" onClick={handleResend} whileTap={{ scale: 0.95 }}
                    className="text-sm font-bold" style={{ color: c.text }}>{t("register_resend")}</motion.button>
                </div>
              </motion.form>
            )}

            {step === "recovery" && recoveryCode && (
              <motion.div key="recovery" className="flex flex-col gap-5"
                dir={isRTL ? "rtl" : "ltr"} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}>

                <div className="text-center">
                  <div className="w-14 h-14 rounded-3xl flex items-center justify-center mx-auto mb-4"
                    style={{ background: "rgba(28,124,53,0.10)", border: "1.5px solid rgba(28,124,53,0.25)" }}>
                    <span className="text-2xl font-bold" style={{ color: "#1c7c35" }}>✓</span>
                  </div>
                  <h2 className="text-xl font-bold mb-1" style={{ color: c.text, letterSpacing: "-0.02em" }}>
                    {isRTL ? "حسابك جاهز" : "Account Created"}
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: c.textSub }}>
                    {isRTL
                      ? "احفظ كود الاسترداد هذا في مكان آمن. ما يتعرضش مرة أخرى."
                      : "Save this recovery code in a safe place. It will never be shown again."}
                  </p>
                </div>

                <div className="rounded-2xl p-5 flex flex-col items-center gap-3"
                  style={{ background: c.inputBg, border: `1.5px solid ${c.cardBorder}` }}>
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                    {isRTL ? "كود الاسترداد" : "Recovery Code"}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {recoveryCode.split("-").map((chunk, i) => (
                      <span key={i} className="px-3 py-2 rounded-xl text-sm font-bold tracking-widest"
                        style={{ background: c.card, border: `1px solid ${c.cardBorder}`, color: c.text, fontFamily: "monospace" }}>
                        {chunk}
                      </span>
                    ))}
                  </div>
                  <motion.button
                    onClick={handleCopy}
                    whileTap={{ scale: 0.95 }}
                    className="text-xs font-bold px-4 py-2 rounded-xl"
                    style={{ background: copied ? "rgba(28,124,53,0.12)" : c.btnMuted, color: copied ? "#1c7c35" : c.textSub }}>
                    {copied ? (isRTL ? "تم النسخ ✓" : "Copied ✓") : (isRTL ? "انسخ الكود" : "Copy Code")}
                  </motion.button>
                </div>

                <div className="rounded-2xl p-4"
                  style={{ background: "rgba(255,159,10,0.07)", border: "1px solid rgba(255,159,10,0.25)" }}>
                  <p className="text-xs font-semibold leading-relaxed" style={{ color: "#b06000" }}>
                    {isRTL
                      ? "هذا الكود هو الطريقة الوحيدة لاسترداد حسابك إذا نسيت كلمة المرور وما عندكش إيميل. احفظه في مكان آمن."
                      : "This code is the only way to recover your account if you forget your password and can't access your email. Store it safely."}
                  </p>
                </div>

                <motion.button
                  onClick={() => setLocation("/")}
                  whileTap={{ scale: 0.97 }}
                  className="w-full h-14 rounded-2xl text-sm font-bold"
                  style={btnActive}>
                  {isRTL ? "حفظت الكود، ابدأ" : "I saved it — Get started"}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
