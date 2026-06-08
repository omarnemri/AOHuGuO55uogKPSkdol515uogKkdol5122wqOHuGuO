import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";

type Screen = "login" | "forgot-email" | "forgot-otp";

interface SavedAccount {
  id: number;
  username: string;
  email: string | null;
  savedAt: number;
}

interface BiometricEntry {
  token: string;
  credentialId: string;
  username: string;
}

type BiometricAccounts = Record<number, BiometricEntry>;

function loadBiometricAccounts(): BiometricAccounts {
  try {
    const raw = localStorage.getItem("velora_biometric_accounts");
    if (raw) return JSON.parse(raw) as BiometricAccounts;
    /* migrate legacy single-account key */
    const legacy = localStorage.getItem("velora_biometric");
    if (legacy) {
      const parsed = JSON.parse(legacy) as { token: string; credentialId: string };
      /* can't know userId from legacy — keep legacy until a successful login */
      return { 0: { ...parsed, username: "" } };
    }
    return {};
  } catch { return {}; }
}

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem("velora_saved_accounts");
    if (!raw) return [];
    return JSON.parse(raw) as SavedAccount[];
  } catch { return []; }
}

function useUserCount() {
  const BASE = 2347;
  const now = new Date();
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  const dayOffset = now.getDay() * 17 + Math.floor(minutesSinceMidnight / 45);
  return BASE + dayOffset;
}

export default function Login() {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const { t, isRTL } = useLanguage();
  const c = useColors();
  const [screen, setScreen] = useState<Screen>("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [displayCount, setDisplayCount] = useState(0);
  const userCount = useUserCount();

  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotDevCode, setForgotDevCode] = useState<string | null>(null);
  const [forgotOtp, setForgotOtp] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState(false);

  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([]);
  const [biometricAccounts, setBiometricAccounts] = useState<BiometricAccounts>({});
  const [biometricLoadingId, setBiometricLoadingId] = useState<number | null>(null);

  useEffect(() => {
    let start = 0;
    const step = Math.ceil(userCount / 60);
    const timer = setInterval(() => {
      start += step;
      if (start >= userCount) { setDisplayCount(userCount); clearInterval(timer); }
      else setDisplayCount(start);
    }, 20);
    return () => clearInterval(timer);
  }, [userCount]);

  useEffect(() => {
    setSavedAccounts(loadSavedAccounts());
    setBiometricAccounts(loadBiometricAccounts());
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username.trim(), password);
      sounds.success();
      setLocation("/");
    } catch (err: any) {
      sounds.error();
      setError(err.message);
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([60, 30, 60]);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.includes("@")) return;
    setError(""); setLoading(true);
    try {
      const r = await fetch("/api/auth/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.toLowerCase() }),
      });
      const data = await r.json();
      if (!r.ok) { sounds.error(); setError(data.error ?? (isRTL ? "خطأ" : "Error")); return; }
      if (data.devCode) setForgotDevCode(data.devCode);
      sounds.tap();
      setScreen("forgot-otp");
    } catch { sounds.error(); setError(isRTL ? "خطأ في الاتصال" : "Connection error"); }
    finally { setLoading(false); }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotOtp.length !== 6) return;
    if (newPw.length < 8) {
      setError(isRTL ? "كلمة المرور يلزمها 8 أحرف على الأقل" : "Password must be at least 8 characters");
      return;
    }
    if (newPw !== confirmPw) {
      setError(isRTL ? "كلمة المرور ما تتطابقش" : "Passwords don't match");
      return;
    }
    setError(""); setLoading(true);
    try {
      const r = await fetch("/api/auth/reset-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.toLowerCase(), code: forgotOtp, newPassword: newPw }),
      });
      const data = await r.json();
      if (!r.ok) { setError(data.error ?? (isRTL ? "خطأ" : "Error")); return; }
      setForgotSuccess(true);
    } catch { setError(isRTL ? "خطأ في الاتصال" : "Connection error"); }
    finally { setLoading(false); }
  };

  const handleBiometricLogin = async (accountId: number) => {
    const entry = biometricAccounts[accountId];
    if (!entry) return;
    setBiometricLoadingId(accountId);
    sounds.biometric();
    try {
      const credIdBytes = Uint8Array.from(atob(entry.credentialId), (ch) => ch.charCodeAt(0));
      const assertion = await (navigator as any).credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rpId: window.location.hostname,
          allowCredentials: [{ type: "public-key", id: credIdBytes }],
          userVerification: "preferred",
          timeout: 60000,
        },
      });
      if (!assertion) return;
      const r = await fetch("/api/auth/biometric-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: entry.token }),
      });
      const data = await r.json();
      if (r.ok) {
        sounds.accountSwitch();
        setLocation("/");
      } else {
        sounds.error();
        setError(data.error ?? (isRTL ? "خطأ في تسجيل الدخول" : "Login failed"));
        if (data.error?.includes("Invalid")) {
          /* revoke this account's biometric entry */
          setBiometricAccounts(prev => {
            const updated = { ...prev };
            delete updated[accountId];
            /* also clean up legacy key if it was the legacy entry */
            if (accountId === 0) localStorage.removeItem("velora_biometric");
            else {
              const next = { ...updated };
              localStorage.setItem("velora_biometric_accounts", JSON.stringify(next));
            }
            return updated;
          });
        }
      }
    } catch (err: any) {
      if (err?.name !== "NotAllowedError") {
        setError(isRTL ? "خطأ في بصمة الوجه" : "Face ID failed");
        sounds.error();
      }
    } finally {
      setBiometricLoadingId(null);
    }
  };

  /* Fill username from account chip */
  const handleAccountChipTap = (acc: SavedAccount) => {
    sounds.accountTap();
    setUsername(acc.username);
    setError("");
  };

  const goBack = () => {
    sounds.tap();
    setError(""); setLoading(false); setForgotSuccess(false);
    setForgotOtp(""); setNewPw(""); setConfirmPw(""); setForgotDevCode(null);
    if (screen === "forgot-otp") setScreen("forgot-email");
    else setScreen("login");
  };

  const ready = username.trim().length >= 3 && password.length >= 6;
  const inputStyle = { background: c.inputBg, border: `1px solid ${c.inputBorder}`, color: c.text, fontFamily: "inherit" };
  const btnActive = { background: c.btn, backdropFilter: "blur(12px)", color: c.btnText, border: "1px solid rgba(255,255,255,0.10)", boxShadow: "0 4px 20px rgba(0,0,0,0.22)" };
  const btnDim = { background: c.isDark ? "rgba(255,255,255,0.06)" : "rgba(28,28,30,0.28)", backdropFilter: "blur(12px)", color: c.isDark ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.70)", border: "1px solid rgba(255,255,255,0.10)" };

  const hasSavedAccounts = savedAccounts.length > 0;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col justify-end items-center" style={{ background: c.bg, position: "relative" }}>
      {/* Cinematic ambient background */}
      <div className="velora-ambient-bg" aria-hidden="true">
        <div className="orb-3" />
      </div>
      <div className="w-full max-w-[430px]" style={{ position: "relative", zIndex: 1 }}>
        <motion.div className="text-center pb-8 pt-14 px-8" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h1 className="text-4xl font-bold mb-2" style={{ color: c.text, letterSpacing: "-0.03em" }}>Velora</h1>
          <p className="text-sm font-medium mb-4" style={{ color: c.textSub }}>{t("login_subtitle")}</p>
          <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, duration: 0.4 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full"
            style={{ background: c.card, backdropFilter: "blur(16px)", border: `1px solid ${c.cardBorder}`, boxShadow: c.cardShadow }}>
            <div className="flex -space-x-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="w-5 h-5 rounded-full border-2" style={{ background: ["#c7c7cc", "#aeaeb2", "#8e8e93"][i], marginLeft: i > 0 ? "-4px" : "0", borderColor: c.bg }} />
              ))}
            </div>
            <p className="text-xs font-semibold" style={{ color: c.text }}>
              {isRTL ? `أكثر من ` : ""}
              <span className="font-bold">{displayCount.toLocaleString(isRTL ? "ar-TN" : "en-US")}</span>
              {" "}{t("login_user_count")}
            </p>
          </motion.div>
        </motion.div>

        {/* ── Saved accounts chips ──────────────────────────────── */}
        <AnimatePresence>
          {hasSavedAccounts && screen === "login" && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.30, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="px-5 pb-3"
            >
              <p className="text-[10px] font-bold uppercase tracking-widest mb-2 px-1" style={{ color: c.textSub }}>
                {isRTL ? "الحسابات المحفوظة" : "Saved Accounts"}
              </p>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" dir="ltr">
                {savedAccounts.map((acc, i) => {
                  const biomEntry = biometricAccounts[acc.id];
                  const hasFaceId = !!biomEntry;
                  const isLoading = biometricLoadingId === acc.id;
                  return (
                    <motion.div
                      key={acc.id}
                      initial={{ opacity: 0, scale: 0.88, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ delay: i * 0.06, type: "spring", stiffness: 420, damping: 28 }}
                      className="flex-shrink-0"
                    >
                      <div
                        className="rounded-2xl overflow-hidden"
                        style={{
                          background: c.card,
                          backdropFilter: "blur(28px)",
                          WebkitBackdropFilter: "blur(28px)",
                          border: `1px solid ${c.cardBorder}`,
                          boxShadow: c.cardShadow,
                          minWidth: 120,
                        }}
                      >
                        {/* Tap to fill username */}
                        <motion.button
                          type="button"
                          onClick={() => handleAccountChipTap(acc)}
                          whileTap={{ scale: 0.95 }}
                          transition={{ type: "spring", stiffness: 500, damping: 30 }}
                          className="w-full px-3 pt-3 pb-2 text-left"
                          style={{ display: "block" }}
                        >
                          {/* Avatar circle */}
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center mb-2 text-sm font-bold"
                            style={{
                              background: c.isDark ? "rgba(255,255,255,0.09)" : "rgba(28,28,30,0.07)",
                              color: c.text,
                            }}
                          >
                            {acc.username.charAt(0).toUpperCase()}
                          </div>
                          <p className="text-xs font-bold leading-tight" style={{ color: c.text, maxWidth: 96, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {acc.username}
                          </p>
                          {acc.email && (
                            <p className="text-[10px] leading-tight mt-0.5" style={{ color: c.textSub, maxWidth: 96, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {acc.email}
                            </p>
                          )}
                        </motion.button>

                        {/* Face ID button */}
                        {hasFaceId && (
                          <div className="px-3 pb-3">
                            <motion.button
                              type="button"
                              onClick={() => handleBiometricLogin(acc.id)}
                              disabled={isLoading || biometricLoadingId !== null}
                              whileTap={{ scale: 0.90 }}
                              transition={{ type: "spring", stiffness: 500, damping: 28 }}
                              className="w-full py-2 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5"
                              style={{
                                background: isLoading
                                  ? (c.isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.09)")
                                  : (c.isDark ? "rgba(255,255,255,0.08)" : "rgba(28,28,30,0.065)"),
                                color: c.isDark ? "rgba(255,255,255,0.80)" : "rgba(28,28,30,0.72)",
                                border: `1px solid ${isLoading ? (c.isDark ? "rgba(255,255,255,0.20)" : "rgba(28,28,30,0.18)") : c.sectionBorder}`,
                                transition: "all 0.18s ease",
                              }}
                            >
                              {isLoading ? (
                                <>
                                  <motion.div
                                    className="w-3 h-3 rounded-full border border-current border-t-transparent"
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
                                  />
                                  <span>{isRTL ? "جارٍ التحقق..." : "Verifying..."}</span>
                                </>
                              ) : (
                                <>
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                    <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2v-4M9 21H5a2 2 0 0 1-2-2v-4m0 0h18" opacity="0.75" />
                                  </svg>
                                  <span>{isRTL ? "بصمة الوجه" : "Face ID"}</span>
                                </>
                              )}
                            </motion.button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div className="rounded-t-[2.5rem] px-6 pt-8 pb-12"
          initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.45, ease: [0.25, 0.46, 0.45, 0.94] }}
          style={{ background: c.card, backdropFilter: "blur(40px)", WebkitBackdropFilter: "blur(40px)", borderTop: `1px solid ${c.cardBorder}`, boxShadow: "0 -12px 48px rgba(0,0,0,0.07)" }}>

          <AnimatePresence mode="wait">

            {screen === "login" && (
              <motion.div key="login" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
                <h2 className="text-xl font-bold mb-6" style={{ color: c.text, letterSpacing: "-0.02em" }}>{t("login_title")}</h2>
                <form onSubmit={handleSubmit} className="flex flex-col gap-3" dir={isRTL ? "rtl" : "ltr"}>
                  {[
                    { label: t("login_username"), value: username, setter: setUsername, placeholder: t("login_username_ph"), type: "text", auto: "username" },
                    { label: t("login_password"), value: password, setter: setPassword, placeholder: t("login_password_ph"), type: "password", auto: "current-password" },
                  ].map(({ label, value, setter, placeholder, type, auto }) => (
                    <div key={label} className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{label}</label>
                      <input type={type} value={value} onChange={(e) => setter(e.target.value)} placeholder={placeholder} autoComplete={auto} required
                        className="w-full px-4 py-3.5 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                    </div>
                  ))}
                  {error && (
                    <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                      className="text-sm font-medium text-center py-2 px-4 rounded-2xl"
                      style={{ background: "rgba(255,59,48,0.08)", color: "#FF3B30" }}>{error}</motion.p>
                  )}
                  <motion.button type="submit" disabled={loading || !ready} whileTap={{ scale: 0.97 }}
                    className="w-full h-14 rounded-2xl text-sm font-bold mt-2"
                    style={ready && !loading ? btnActive : btnDim}>
                    {loading ? t("login_loading") : t("login_btn")}
                  </motion.button>
                </form>
                <div className="mt-4 flex items-center justify-between" dir={isRTL ? "rtl" : "ltr"}>
                  <p className="text-sm" style={{ color: c.textSub }}>
                    {t("login_no_account")}{" "}
                    <Link href="/register" className="font-bold" style={{ color: c.text }}>{t("login_register")}</Link>
                  </p>
                  <button onClick={() => { setError(""); setScreen("forgot-email"); }}
                    className="text-sm font-semibold" style={{ color: c.text }}>
                    {t("login_forgot_pw")}
                  </button>
                </div>
              </motion.div>
            )}

            {screen === "forgot-email" && (
              <motion.div key="forgot-email" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div className="flex items-center gap-3 mb-6">
                  <motion.button onClick={goBack} whileTap={{ scale: 0.92 }}
                    className="w-8 h-8 rounded-2xl flex items-center justify-center text-base font-bold"
                    style={{ background: c.btnMuted, color: c.text }}>
                    {isRTL ? "›" : "‹"}
                  </motion.button>
                  <h2 className="text-xl font-bold" style={{ color: c.text }}>{t("forgot_title")}</h2>
                </div>
                <form onSubmit={handleForgotSend} className="flex flex-col gap-3" dir={isRTL ? "rtl" : "ltr"}>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("forgot_email_label")}</label>
                    <input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder={t("forgot_email_ph")} required
                      autoComplete="email" className="w-full px-4 py-3.5 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                  </div>
                  {error && <p className="text-sm font-medium text-center py-2 px-4 rounded-2xl" style={{ background: "rgba(255,59,48,0.08)", color: "#FF3B30" }}>{error}</p>}
                  <motion.button type="submit" disabled={loading || !forgotEmail.includes("@")} whileTap={{ scale: 0.97 }}
                    className="w-full h-14 rounded-2xl text-sm font-bold mt-2"
                    style={forgotEmail.includes("@") && !loading ? btnActive : btnDim}>
                    {loading ? t("forgot_sending") : t("forgot_send")}
                  </motion.button>
                </form>
              </motion.div>
            )}

            {screen === "forgot-otp" && (
              <motion.div key="forgot-otp" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                <div className="flex items-center gap-3 mb-4">
                  <motion.button onClick={goBack} whileTap={{ scale: 0.92 }}
                    className="w-8 h-8 rounded-2xl flex items-center justify-center text-base font-bold"
                    style={{ background: c.btnMuted, color: c.text }}>
                    {isRTL ? "›" : "‹"}
                  </motion.button>
                  <h2 className="text-xl font-bold" style={{ color: c.text }}>{t("forgot_otp_title")}</h2>
                </div>

                {forgotSuccess ? (
                  <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-4 py-6">
                    <div className="w-14 h-14 rounded-3xl flex items-center justify-center text-2xl" style={{ background: "rgba(28,124,53,0.10)" }}>✓</div>
                    <p className="text-sm font-semibold text-center" style={{ color: "#1c7c35" }}>{t("forgot_success")}</p>
                    <motion.button onClick={() => { setScreen("login"); setForgotSuccess(false); setForgotEmail(""); }} whileTap={{ scale: 0.97 }}
                      className="w-full h-12 rounded-2xl text-sm font-bold" style={btnActive}>
                      {t("forgot_back_login")}
                    </motion.button>
                  </motion.div>
                ) : (
                  <form onSubmit={handleForgotReset} className="flex flex-col gap-3" dir={isRTL ? "rtl" : "ltr"}>
                    <p className="text-sm" style={{ color: c.textSub }}>{t("forgot_otp_sent")} <strong style={{ color: c.text }}>{forgotEmail}</strong></p>
                    {forgotDevCode && (
                      <div className="rounded-2xl p-3" style={{ background: "rgba(28,124,53,0.07)", border: "1px solid rgba(28,124,53,0.20)" }}>
                        <p className="text-xs font-bold" style={{ color: "#1c7c35" }}>Dev code: <span className="tracking-widest text-base">{forgotDevCode}</span></p>
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>OTP</label>
                      <input type="text" value={forgotOtp} onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000" maxLength={6} inputMode="numeric" autoComplete="one-time-code"
                        className="w-full px-4 py-3.5 rounded-2xl text-xl font-bold text-center tracking-[0.3em] outline-none" style={inputStyle} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("forgot_new_pw")}</label>
                      <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} required autoComplete="new-password"
                        className="w-full px-4 py-3.5 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>{t("forgot_confirm_pw")}</label>
                      <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required autoComplete="new-password"
                        className="w-full px-4 py-3.5 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                    </div>
                    {error && <p className="text-sm font-medium text-center py-2 px-4 rounded-2xl" style={{ background: "rgba(255,59,48,0.08)", color: "#FF3B30" }}>{error}</p>}
                    <motion.button type="submit"
                      disabled={loading || forgotOtp.length !== 6 || newPw.length < 8 || newPw !== confirmPw}
                      whileTap={{ scale: 0.97 }} className="w-full h-14 rounded-2xl text-sm font-bold mt-1"
                      style={!loading && forgotOtp.length === 6 && newPw.length >= 8 && newPw === confirmPw ? btnActive : btnDim}>
                      {loading ? t("forgot_resetting") : t("forgot_reset")}
                    </motion.button>
                  </form>
                )}
              </motion.div>
            )}

          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
