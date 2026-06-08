import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Layout } from "@/components/layout";
import { LevelOnboarding } from "@/components/level-onboarding";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";
import { useSubscription } from "@/hooks/use-subscription";
import { useTheme } from "@/contexts/theme-context";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";


const LEVEL_LABELS: Record<string, Record<string, string>> = {
  tn: {
    beginner: "مبتدئ — المستوى 1",
    intermediate: "متوسط — المستوى 3",
    advanced: "متقدم — المستوى 5",
  },
  en: {
    beginner: "Beginner — Level 1",
    intermediate: "Intermediate — Level 3",
    advanced: "Advanced — Level 5",
  },
};

function SectionHeader({ title, c }: { title: string; c: ReturnType<typeof useColors> }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-widest px-1 mb-2 mt-1" style={{ color: c.textSub }}>
      {title}
    </p>
  );
}

export default function Settings() {
  const { user, logout, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const { lang, setLang, t, isRTL } = useLanguage();
  const { isDark, toggleDark } = useTheme();
  const c = useColors();

  /* Password state */
  const [showPw, setShowPw] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  /* Forgot password */
  const [showForgotPw, setShowForgotPw] = useState(false);
  const [forgotStep, setForgotStep] = useState<"email" | "otp" | "newpw">("email");
  const [forgotEmail, setForgotEmail] = useState(user?.email ?? "");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPw, setForgotNewPw] = useState("");
  const [forgotConfirmPw, setForgotConfirmPw] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotDevCode, setForgotDevCode] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState(false);

  /* Username / email */
  const [showUsername, setShowUsername] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [usernameSuccess, setUsernameSuccess] = useState(false);
  const [usernameLoading, setUsernameLoading] = useState(false);

  const [showEmail, setShowEmail] = useState(false);
  const [emailStep, setEmailStep] = useState<"email" | "otp">("email");
  const [newEmail, setNewEmail] = useState("");
  const [emailConfirmPw, setEmailConfirmPw] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailDevCode, setEmailDevCode] = useState<string | null>(null);
  const [emailError, setEmailError] = useState("");
  const [emailSuccess, setEmailSuccess] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);

  /* Level */
  const [showLevelPicker, setShowLevelPicker] = useState(false);
  const [currentLevel, setCurrentLevel] = useState(localStorage.getItem("velora_level") ?? "beginner");

  /* Subscription */
  const { status: subStatus, expiresAt: subExpiresAt, isTrial, isPaidActive, refetch: refetchSub } = useSubscription();
  const [subKey, setSubKey] = useState("");
  const [subLoading, setSubLoading] = useState(false);
  const [subError, setSubError] = useState("");
  const [subSuccess, setSubSuccess] = useState(false);

  /* PIN Lock */
  const [pinLockEnabled, setPinLockEnabled] = useState(() => !!localStorage.getItem("velora_pin_hash"));
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [pinStep, setPinStep] = useState<"set" | "confirm">("set");
  const [pinValue, setPinValue] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [pinError, setPinError] = useState("");

  /* Biometric — multi-account keyed by userId */
  const getBiomAccounts = () => {
    try {
      const raw = localStorage.getItem("velora_biometric_accounts");
      if (raw) return JSON.parse(raw) as Record<number, { token: string; credentialId: string; username: string }>;
      /* migrate legacy single-account key */
      const legacy = localStorage.getItem("velora_biometric");
      if (legacy && user?.id) {
        const parsed = JSON.parse(legacy) as { token: string; credentialId: string };
        const migrated = { [user.id]: { ...parsed, username: user.username } };
        localStorage.setItem("velora_biometric_accounts", JSON.stringify(migrated));
        localStorage.removeItem("velora_biometric");
        return migrated as Record<number, { token: string; credentialId: string; username: string }>;
      }
      return {} as Record<number, { token: string; credentialId: string; username: string }>;
    } catch { return {} as Record<number, { token: string; credentialId: string; username: string }>; }
  };
  const [biometricEnabled, setBiometricEnabled] = useState(() => {
    try {
      /* Check both new and legacy formats on initial render */
      const raw = localStorage.getItem("velora_biometric_accounts");
      if (raw) {
        const accounts = JSON.parse(raw) as Record<string, unknown>;
        const uid = user?.id;
        if (uid && accounts[uid]) return true;
      }
      /* fallback: any legacy key counts as enabled */
      return !!localStorage.getItem("velora_biometric");
    } catch { return false; }
  });

  /* Re-sync after user data resolves */
  useEffect(() => {
    if (!user?.id) return;
    try {
      const accounts = getBiomAccounts();
      setBiometricEnabled(!!accounts[user.id]);
    } catch {}
  }, [user?.id]);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [biometricMsg, setBiometricMsg] = useState("");
  const biometricAvailable = typeof window !== "undefined" && !!(window as any).PublicKeyCredential;

  /* Account switch */
  const [showAccountSwitch, setShowAccountSwitch] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<{ id: number; username: string; email: string | null } | null>(null);
  const [switchPassword, setSwitchPassword] = useState("");
  const [switchError, setSwitchError] = useState("");
  const [switchLoading, setSwitchLoading] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<{ id: number; username: string; email: string | null; savedAt: number }[]>(() => {
    try { return JSON.parse(localStorage.getItem("velora_saved_accounts") ?? "[]"); } catch { return []; }
  });

  const connErr = lang === "tn" ? "خطأ في الاتصال" : "Connection error";

  const inputStyle = {
    background: c.inputBg,
    border: `1px solid ${c.inputBorder}`,
    color: c.text,
    fontFamily: "inherit",
  };

  const saveBtnStyle = (active: boolean) => ({
    background: active ? c.btn : c.btnMuted,
    backdropFilter: "blur(12px)",
    color: active ? c.btnText : c.textSub,
    border: "1px solid rgba(255,255,255,0.10)",
    boxShadow: active ? c.btnShadow : "none",
    transition: "all 0.18s cubic-bezier(0.34,1.56,0.64,1)",
  });

  const cardStyle = {
    background: c.card,
    backdropFilter: "blur(28px)",
    WebkitBackdropFilter: "blur(28px)",
    border: `1px solid ${c.cardBorder}`,
    boxShadow: c.cardShadow,
  };

  const rowBorderStyle = {
    borderBottom: c.isDark ? "1px solid rgba(255,255,255,0.048)" : "1px solid rgba(0,0,0,0.040)",
  };

  const handleEnableBiometric = async () => {
    if (!biometricAvailable) {
      setBiometricMsg(t("settings_biometric_unsupported"));
      setTimeout(() => setBiometricMsg(""), 2500);
      return;
    }
    setBiometricLoading(true);
    try {
      const cred = await (navigator as any).credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "Velora", id: window.location.hostname },
          user: {
            id: new TextEncoder().encode(String(user?.id ?? "0")),
            name: user?.username ?? "user",
            displayName: user?.username ?? "user",
          },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "preferred" },
          timeout: 60000,
        },
      });
      if (!cred) throw new Error("No credential");
      const credentialId = btoa(String.fromCharCode(...new Uint8Array((cred as any).rawId)));
      const r = await fetch("/api/auth/biometric-token", { method: "POST", credentials: "include" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Server error");
      /* Store in multi-account dict keyed by userId */
      const uid = user?.id;
      if (uid) {
        const existing = getBiomAccounts();
        const updated = { ...existing, [uid]: { token: data.token, credentialId, username: user?.username ?? "" } };
        localStorage.setItem("velora_biometric_accounts", JSON.stringify(updated));
        /* Remove legacy key if present */
        localStorage.removeItem("velora_biometric");
      }
      setBiometricEnabled(true);
      sounds.keyActivate();
      setBiometricMsg(t("settings_biometric_success"));
      setTimeout(() => setBiometricMsg(""), 3000);
    } catch (err: any) {
      if (err?.name !== "NotAllowedError") {
        setBiometricMsg(lang === "tn" ? "خطأ في التفعيل — حاول مرة أخرى" : "Setup failed — please try again");
        setTimeout(() => setBiometricMsg(""), 3000);
      }
    } finally {
      setBiometricLoading(false);
    }
  };

  const handleDisableBiometric = async () => {
    setBiometricLoading(true);
    try {
      await fetch("/api/auth/biometric-revoke", { method: "POST", credentials: "include" });
      const uid = user?.id;
      if (uid) {
        const existing = getBiomAccounts();
        const updated = { ...existing };
        delete updated[uid];
        localStorage.setItem("velora_biometric_accounts", JSON.stringify(updated));
      }
      /* Also remove legacy key if still present */
      localStorage.removeItem("velora_biometric");
      setBiometricEnabled(false);
      sounds.tap();
      setBiometricMsg(t("settings_biometric_removed"));
      setTimeout(() => setBiometricMsg(""), 2000);
    } catch {} finally {
      setBiometricLoading(false);
    }
  };

  function RowItem({ label, value, onPress, danger, last }: {
    label: string; value?: React.ReactNode; onPress?: () => void; danger?: boolean; last?: boolean;
  }) {
    const inner = (
      <div
        className={`flex items-center justify-between px-5 py-4${onPress ? " glass-row" : ""}`}
        style={!last ? rowBorderStyle : {}}
      >
        <span className="text-sm font-medium" style={{ color: danger ? c.negative : c.text }}>{label}</span>
        {value && (
          <span className="text-sm flex items-center gap-1.5" style={{ color: c.textSub }}>
            {value}
            {onPress && (
              <span style={{ color: c.textMuted, fontSize: 14, lineHeight: 1 }}>›</span>
            )}
          </span>
        )}
        {!value && onPress && (
          <span style={{ color: c.textMuted, fontSize: 16, lineHeight: 1 }}>›</span>
        )}
      </div>
    );
    if (onPress) return (
      <motion.button
        className="w-full text-right"
        onClick={() => { sounds.tap(); onPress(); }}
        whileTap={{ scale: 0.992 }}
        transition={{ type: "spring", stiffness: 580, damping: 32, mass: 0.5 }}
      >
        {inner}
      </motion.button>
    );
    return <div>{inner}</div>;
  }

  /* ── Handlers ──────────────────────────────────────────── */
  const handlePinSave = () => {
    if (pinStep === "set") {
      if (pinValue.length < 6 || pinValue.length > 8) { setPinError(lang === "tn" ? "يلزم PIN من 6 إلى 8 أرقام" : "PIN must be 6-8 digits"); return; }
      setPinStep("confirm"); setPinConfirm(""); setPinError("");
    } else {
      if (pinConfirm !== pinValue) { setPinError(lang === "tn" ? "الأرقام ما تتطابقش" : "PINs do not match"); return; }
      localStorage.setItem("velora_pin_hash", btoa(pinValue));
      setPinLockEnabled(true); setShowPinSetup(false); setPinValue(""); setPinConfirm(""); setPinError(""); setPinStep("set");
      sounds.keyActivate();
    }
  };
  const handlePinRemove = () => {
    localStorage.removeItem("velora_pin_hash"); setPinLockEnabled(false); setShowPinSetup(false); sounds.tap();
  };

  const handleRedeemKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subKey.trim()) return;
    setSubError(""); setSubSuccess(false); setSubLoading(true);
    try {
      const r = await fetch("/api/subscriptions/redeem", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ code: subKey.trim() }),
      });
      const data = await r.json();
      if (r.ok) {
        sounds.keyActivate();
        setSubSuccess(true); setSubKey(""); refetchSub();
        setTimeout(() => { setSubSuccess(false); }, 2400);
      } else {
        sounds.error();
        const errMap: Record<string, string> = {
          code_not_found: t("sub_error_not_found"),
          code_already_used: t("sub_error_used"),
          code_required: t("sub_error_required"),
        };
        setSubError(errMap[data.error] ?? t("sub_error_generic"));
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([80, 40, 80]);
      }
    } catch { setSubError(connErr); }
    finally { setSubLoading(false); }
  };

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(""); setPwSuccess(false);
    if (newPw !== confirmPw) { setPwError(lang === "tn" ? "كلمة المرور الجديدة ما تتطابقش" : "Passwords don't match"); return; }
    if (newPw.length < 8) { setPwError(lang === "tn" ? "كلمة المرور يلزمها 8 أحرف على الأقل" : "Password must be at least 8 characters"); return; }
    setPwLoading(true);
    try {
      const r = await fetch("/api/auth/change-password", {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      if (!r.ok) { const e = await r.json(); setPwError(e.error ?? (lang === "tn" ? "خطأ" : "Error")); sounds.error(); }
      else { sounds.success(); setPwSuccess(true); setCurrentPw(""); setNewPw(""); setConfirmPw(""); setTimeout(() => setShowPw(false), 1200); }
    } catch { setPwError(connErr); }
    finally { setPwLoading(false); }
  };

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError(""); setUsernameSuccess(false);
    if (newUsername.trim().length < 3) { setUsernameError(lang === "tn" ? "اسم المستخدم يلزمه 3 أحرف على الأقل" : "Username must be at least 3 characters"); return; }
    setUsernameLoading(true);
    try {
      const r = await fetch("/api/auth/change-username", {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ newUsername: newUsername.trim() }),
      });
      if (!r.ok) { const e = await r.json(); setUsernameError(e.error ?? (lang === "tn" ? "خطأ" : "Error")); sounds.error(); }
      else { sounds.success(); setUsernameSuccess(true); setNewUsername(""); await refreshUser(); setTimeout(() => setShowUsername(false), 1200); }
    } catch { setUsernameError(connErr); }
    finally { setUsernameLoading(false); }
  };

  const handleChangeEmailStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(""); setEmailSuccess(false);
    if (!newEmail.includes("@")) { setEmailError(lang === "tn" ? "البريد الإلكتروني غير صالح" : "Invalid email address"); return; }
    setEmailLoading(true);
    try {
      const r = await fetch("/api/auth/change-email", {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ newEmail: newEmail.trim().toLowerCase(), currentPassword: emailConfirmPw }),
      });
      const data = await r.json();
      if (!r.ok) { setEmailError(data.error ?? (lang === "tn" ? "خطأ" : "Error")); sounds.error(); }
      else if (data.requiresOtp) { if (data.devCode) setEmailDevCode(data.devCode); setEmailStep("otp"); sounds.tap(); }
      else { sounds.success(); setEmailSuccess(true); setNewEmail(""); setEmailConfirmPw(""); await refreshUser(); setTimeout(() => setShowEmail(false), 1200); }
    } catch { setEmailError(connErr); }
    finally { setEmailLoading(false); }
  };

  const handleChangeEmailStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailOtp.length !== 6) return;
    setEmailError(""); setEmailLoading(true);
    try {
      const r = await fetch("/api/auth/change-email", {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ newEmail: newEmail.trim().toLowerCase(), currentPassword: emailConfirmPw, otpCode: emailOtp }),
      });
      const data = await r.json();
      if (!r.ok) { setEmailError(data.error ?? (lang === "tn" ? "كود التحقق غلط" : "Wrong code")); sounds.error(); }
      else {
        sounds.success(); setEmailSuccess(true); setNewEmail(""); setEmailConfirmPw(""); setEmailOtp(""); setEmailDevCode(null);
        await refreshUser();
        setTimeout(() => { setShowEmail(false); setEmailStep("email"); setEmailSuccess(false); }, 1200);
      }
    } catch { setEmailError(connErr); }
    finally { setEmailLoading(false); }
  };

  const handleForgotPwSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(""); setForgotLoading(true);
    if (!forgotEmail.includes("@")) { setForgotError(lang === "tn" ? "البريد الإلكتروني غير صالح" : "Invalid email"); setForgotLoading(false); return; }
    try {
      const r = await fetch("/api/auth/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.toLowerCase() }),
      });
      const data = await r.json();
      if (r.ok) { if (data.devCode) setForgotDevCode(data.devCode); setForgotStep("otp"); sounds.tap(); }
      else { setForgotError(data.error ?? connErr); sounds.error(); }
    } catch { setForgotError(connErr); }
    finally { setForgotLoading(false); }
  };

  const handleForgotPwVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotOtp.length !== 6) return;
    setForgotError(""); setForgotLoading(true);
    try {
      const r = await fetch("/api/auth/verify-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.toLowerCase(), code: forgotOtp, type: "password_reset" }),
      });
      const data = await r.json();
      if (r.ok && data.verified) { setForgotStep("newpw"); sounds.tap(); }
      else { setForgotError(lang === "tn" ? "كود التحقق غلط أو انتهت مدته" : "Wrong or expired code"); sounds.error(); }
    } catch { setForgotError(connErr); }
    finally { setForgotLoading(false); }
  };

  const handleForgotPwReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError("");
    if (forgotNewPw.length < 8) { setForgotError(lang === "tn" ? "كلمة المرور يلزمها 8 أحرف على الأقل" : "Password must be at least 8 characters"); return; }
    if (forgotNewPw !== forgotConfirmPw) { setForgotError(lang === "tn" ? "كلمة المرور ما تتطابقش" : "Passwords don't match"); return; }
    setForgotLoading(true);
    try {
      const r = await fetch("/api/auth/reset-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.toLowerCase(), code: forgotOtp, newPassword: forgotNewPw }),
      });
      const data = await r.json();
      if (r.ok) {
        sounds.success(); setForgotSuccess(true);
        setTimeout(() => { setShowForgotPw(false); setShowPw(false); setForgotStep("email"); setForgotOtp(""); setForgotNewPw(""); setForgotConfirmPw(""); setForgotSuccess(false); }, 2000);
      } else { setForgotError(data.error ?? connErr); sounds.error(); }
    } catch { setForgotError(connErr); }
    finally { setForgotLoading(false); }
  };

  const handleLogout = async () => { sounds.tap(); await logout(); setLocation("/login"); };
  const handleLevelChange = (level: string) => { localStorage.setItem("velora_level", level); setCurrentLevel(level); setShowLevelPicker(false); sounds.select(); };

  const handleSwitchAccount = async () => {
    if (!switchTarget || !switchPassword.trim()) return;
    setSwitchLoading(true); setSwitchError("");
    try {
      /* prefer email login when available so username collisions don't matter */
      const loginBody = switchTarget.email
        ? { email: switchTarget.email, password: switchPassword }
        : { username: switchTarget.username, password: switchPassword };
      const r = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(loginBody),
      });
      if (!r.ok) {
        const e = await r.json();
        const errMsg = e.error ?? (lang === "tn" ? "بيانات خاطئة" : "Invalid credentials");
        const friendlyMsg = lang === "tn"
          ? (errMsg.toLowerCase().includes("password") || errMsg.toLowerCase().includes("invalid") ? "كلمة السر غلط" : errMsg)
          : errMsg;
        setSwitchError(friendlyMsg);
        sounds.error();
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([60, 30, 60]);
        return;
      }
      const data = await r.json();
      sounds.accountSwitch();
      try {
        const existing = JSON.parse(localStorage.getItem("velora_saved_accounts") ?? "[]") as any[];
        const filtered = existing.filter((a: any) => a.id !== data.id);
        const updated = [{ id: data.id, username: data.username, email: data.email, savedAt: Date.now() }, ...filtered].slice(0, 5);
        localStorage.setItem("velora_saved_accounts", JSON.stringify(updated));
        setSavedAccounts(updated);
      } catch {}
      setShowAccountSwitch(false); setSwitchTarget(null); setSwitchPassword("");
      window.location.reload();
    } catch { setSwitchError(lang === "tn" ? "خطأ في الاتصال" : "Connection error"); sounds.error(); }
    finally { setSwitchLoading(false); }
  };

  const subStatusLabel = isTrial ? t("sub_status_trial") : subStatus === "active" ? t("sub_status_active") : t("sub_status_inactive");
  const subStatusColor = subStatus === "active" ? c.positive : isTrial ? "#ff9f0a" : c.negative;

  useEffect(() => {
    if (user?.email) setForgotEmail(user.email);
  }, [user?.email]);

  /* ── Reusable expandable section content ────────────────── */
  const ExpandSection = ({ children, open }: { children: React.ReactNode; open: boolean }) => (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.26, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="px-5 pb-5 pt-2 border-t"
          style={{ borderColor: c.separator, overflow: "hidden" }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <Layout>
      {showLevelPicker && <LevelOnboarding onSelect={handleLevelChange} />}

      <div className="px-5 pt-14 pb-8 flex flex-col gap-5" dir={isRTL ? "rtl" : "ltr"} style={{ background: c.bg }}>

        {/* Header */}
        <motion.header initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.30 }}>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold" style={{ color: c.text, letterSpacing: "-0.025em" }}>{t("settings_title")}</h1>
            </div>
          </div>
        </motion.header>

       

        {/* ── ACCOUNT SECTION ─────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 }}>
          <SectionHeader title={t("settings_account")} c={c} />
          <div className="rounded-3xl overflow-hidden" style={cardStyle}>
            <RowItem label={t("settings_username")} value={user?.username ?? ""} />
            <RowItem label={t("settings_email")} value={user?.email ?? (lang === "tn" ? "غير مسجّل" : "Not set")} />

            {/* Change Username */}
            <RowItem label={t("settings_change_username")} onPress={() => { setShowUsername(!showUsername); setUsernameError(""); setUsernameSuccess(false); }} />
            <ExpandSection open={showUsername}>
              <form onSubmit={handleChangeUsername} className="flex flex-col gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{t("settings_new_username")}</label>
                  <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} autoComplete="username" required
                    className="w-full px-4 py-3 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                </div>
                {usernameError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{usernameError}</p>}
                {usernameSuccess && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.positiveBg, color: c.positive }}>{t("settings_username_success")}</p>}
                <motion.button type="submit" disabled={usernameLoading || !newUsername.trim()} whileTap={{ scale: 0.97 }}
                  className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!usernameLoading && !!newUsername.trim())}>
                  {usernameLoading ? t("settings_saving") : t("settings_save")}
                </motion.button>
              </form>
            </ExpandSection>

            {/* Change Email */}
            <RowItem label={t("settings_change_email")} onPress={() => { setShowEmail(!showEmail); setEmailError(""); setEmailSuccess(false); setEmailStep("email"); setEmailDevCode(null); }} />
            <ExpandSection open={showEmail}>
              <AnimatePresence mode="wait">
                {emailStep === "email" ? (
                  <motion.form key="email-step1" onSubmit={handleChangeEmailStep1} className="flex flex-col gap-3"
                    initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{t("settings_new_email")}</label>
                      <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" required
                        className="w-full px-4 py-3 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{lang === "tn" ? "كلمة المرور الحالية" : "Current Password"}</label>
                      <input type="password" value={emailConfirmPw} onChange={(e) => setEmailConfirmPw(e.target.value)} autoComplete="current-password"
                        className="w-full px-4 py-3 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                    </div>
                    {emailError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{emailError}</p>}
                    <motion.button type="submit" disabled={emailLoading || !newEmail.includes("@")} whileTap={{ scale: 0.97 }}
                      className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!emailLoading && newEmail.includes("@"))}>
                      {emailLoading ? t("settings_saving") : t("settings_save")}
                    </motion.button>
                  </motion.form>
                ) : (
                  <motion.form key="email-step2" onSubmit={handleChangeEmailStep2} className="flex flex-col gap-3"
                    initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                    <p className="text-xs" style={{ color: c.textSub }}>
                      {lang === "tn" ? "كود التحقق أُرسل إلى" : "Code sent to"}{" "}<strong style={{ color: c.text }}>{newEmail}</strong>
                    </p>
                    {emailDevCode && (
                      <div className="rounded-xl p-3" style={{ background: c.positiveBg, border: `1px solid ${c.isDark ? "rgba(48,209,88,0.20)" : "rgba(28,124,53,0.20)"}` }}>
                        <p className="text-xs font-bold" style={{ color: c.positive }}>Dev: {emailDevCode}</p>
                      </div>
                    )}
                    {emailSuccess && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.positiveBg, color: c.positive }}>{lang === "tn" ? "تم تغيير البريد بنجاح" : "Email changed successfully"}</p>}
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{lang === "tn" ? "كود التحقق" : "Verification Code"}</label>
                      <input type="text" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000" maxLength={6} inputMode="numeric"
                        className="w-full px-4 py-3 rounded-2xl text-xl font-bold text-center tracking-[0.3em] outline-none" style={inputStyle} />
                    </div>
                    {emailError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{emailError}</p>}
                    <motion.button type="submit" disabled={emailLoading || emailOtp.length !== 6} whileTap={{ scale: 0.97 }}
                      className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!emailLoading && emailOtp.length === 6)}>
                      {emailLoading ? t("settings_saving") : lang === "tn" ? "تأكيد" : "Verify"}
                    </motion.button>
                  </motion.form>
                )}
              </AnimatePresence>
            </ExpandSection>

            {/* Change Password */}
            <RowItem label={t("settings_change_pw")} onPress={() => { setShowPw(!showPw); setPwError(""); setPwSuccess(false); setShowForgotPw(false); }} last={!showPw} />
            <ExpandSection open={showPw}>
              <AnimatePresence mode="wait">
                {!showForgotPw ? (
                  <motion.form key="pw-change" onSubmit={handleChangePw} className="flex flex-col gap-3"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {[
                      { label: t("settings_pw_old"), val: currentPw, set: setCurrentPw, auto: "current-password" },
                      { label: t("settings_pw_new"), val: newPw, set: setNewPw, auto: "new-password" },
                      { label: t("settings_pw_confirm"), val: confirmPw, set: setConfirmPw, auto: "new-password" },
                    ].map(({ label, val, set, auto }) => (
                      <div key={label}>
                        <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{label}</label>
                        <input type="password" value={val} onChange={(e) => set(e.target.value)} autoComplete={auto} required
                          className="w-full px-4 py-3 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                      </div>
                    ))}
                    {pwError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{pwError}</p>}
                    {pwSuccess && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.positiveBg, color: c.positive }}>{t("settings_pw_success")}</p>}
                    <motion.button type="submit" disabled={pwLoading || !currentPw || !newPw || !confirmPw} whileTap={{ scale: 0.97 }}
                      className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!pwLoading && !!currentPw && !!newPw && !!confirmPw)}>
                      {pwLoading ? t("settings_saving") : t("settings_save_pw")}
                    </motion.button>
                    <button type="button"
                      onClick={() => { sounds.tap(); setShowForgotPw(true); setForgotEmail(user?.email ?? ""); setForgotStep("email"); setForgotError(""); setForgotDevCode(null); }}
                      className="text-xs text-center w-full pt-1" style={{ color: c.textSub }}>
                      {lang === "tn" ? "نسيت كلمة المرور القديمة؟" : "Forgot your old password?"}
                    </button>
                  </motion.form>
                ) : (
                  <motion.div key="pw-forgot" className="flex flex-col gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <div className="flex items-center gap-2 mb-1">
                      <button onClick={() => { sounds.tap(); setShowForgotPw(false); setForgotStep("email"); setForgotError(""); setForgotDevCode(null); }}
                        className="text-xs font-bold px-2 py-1 rounded-lg" style={{ background: c.section, color: c.textSub }}>←</button>
                      <p className="text-sm font-bold" style={{ color: c.text }}>{lang === "tn" ? "إعادة تعيين كلمة المرور" : "Reset Password"}</p>
                    </div>
                    <div className="flex items-center gap-1 mb-1">
                      {["email", "otp", "newpw"].map((s, i) => (
                        <div key={s} className="flex items-center gap-1">
                          <motion.div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold"
                            animate={{
                              background: forgotStep === s || i < ["email", "otp", "newpw"].indexOf(forgotStep) ? c.positive : c.section,
                              color: forgotStep === s || i < ["email", "otp", "newpw"].indexOf(forgotStep) ? "white" : c.textSub,
                            }}>
                            {i + 1}
                          </motion.div>
                          {i < 2 && <div className="w-6 h-px" style={{ background: c.separator }} />}
                        </div>
                      ))}
                    </div>
                    <AnimatePresence mode="wait">
                      {forgotStep === "email" && (
                        <motion.form key="f-email" onSubmit={handleForgotPwSendOtp} className="flex flex-col gap-3"
                          initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{lang === "tn" ? "بريدك الإلكتروني" : "Your Email"}</label>
                            <input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required
                              className="w-full px-4 py-3 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                          </div>
                          {forgotError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{forgotError}</p>}
                          <motion.button type="submit" disabled={forgotLoading} whileTap={{ scale: 0.97 }}
                            className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!forgotLoading)}>
                            {forgotLoading ? "..." : lang === "tn" ? "أرسل كود التحقق" : "Send Code"}
                          </motion.button>
                        </motion.form>
                      )}
                      {forgotStep === "otp" && (
                        <motion.form key="f-otp" onSubmit={handleForgotPwVerifyOtp} className="flex flex-col gap-3"
                          initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                          <p className="text-xs" style={{ color: c.textSub }}>
                            {lang === "tn" ? "كود التحقق أُرسل إلى" : "Code sent to"}{" "}<strong style={{ color: c.text }}>{forgotEmail}</strong>
                          </p>
                          {forgotDevCode && (
                            <div className="rounded-xl p-3" style={{ background: c.positiveBg, border: `1px solid ${c.isDark ? "rgba(48,209,88,0.20)" : "rgba(28,124,53,0.20)"}` }}>
                              <p className="text-xs font-bold" style={{ color: c.positive }}>Dev: {forgotDevCode}</p>
                            </div>
                          )}
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{lang === "tn" ? "كود التحقق" : "Code"}</label>
                            <input type="text" value={forgotOtp}
                              onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              placeholder="000000" maxLength={6} inputMode="numeric"
                              className="w-full px-4 py-3 rounded-2xl text-xl font-bold text-center tracking-[0.3em] outline-none" style={inputStyle} />
                          </div>
                          {forgotError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{forgotError}</p>}
                          <motion.button type="submit" disabled={forgotLoading || forgotOtp.length !== 6} whileTap={{ scale: 0.97 }}
                            className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!forgotLoading && forgotOtp.length === 6)}>
                            {forgotLoading ? "..." : lang === "tn" ? "تحقق" : "Verify"}
                          </motion.button>
                        </motion.form>
                      )}
                      {forgotStep === "newpw" && (
                        <motion.form key="f-newpw" onSubmit={handleForgotPwReset} className="flex flex-col gap-3"
                          initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
                          {[
                            { label: lang === "tn" ? "كلمة المرور الجديدة" : "New Password", val: forgotNewPw, set: setForgotNewPw },
                            { label: lang === "tn" ? "تأكيد كلمة المرور" : "Confirm Password", val: forgotConfirmPw, set: setForgotConfirmPw },
                          ].map(({ label, val, set }) => (
                            <div key={label}>
                              <label className="text-[10px] font-bold uppercase tracking-widest block mb-1.5" style={{ color: c.textSub }}>{label}</label>
                              <input type="password" value={val} onChange={(e) => set(e.target.value)} required autoComplete="new-password"
                                className="w-full px-4 py-3 rounded-2xl text-sm font-medium outline-none" style={inputStyle} />
                            </div>
                          ))}
                          {forgotError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{forgotError}</p>}
                          {forgotSuccess && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.positiveBg, color: c.positive }}>{lang === "tn" ? "تم تغيير كلمة المرور بنجاح" : "Password reset successfully"}</p>}
                          <motion.button type="submit" disabled={forgotLoading || !forgotNewPw || !forgotConfirmPw} whileTap={{ scale: 0.97 }}
                            className="w-full h-12 rounded-2xl text-sm font-bold" style={saveBtnStyle(!forgotLoading && !!forgotNewPw && !!forgotConfirmPw)}>
                            {forgotLoading ? "..." : lang === "tn" ? "تعيين كلمة المرور" : "Reset Password"}
                          </motion.button>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </ExpandSection>
          </div>
        </motion.div>

        {/* ── SUBSCRIPTION SECTION ─────────────────────────── */}
        <motion.div id="subscription-section" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }}>
          <SectionHeader title={t("sub_section")} c={c} />
          <div className="rounded-3xl overflow-hidden" style={cardStyle}>
            {/* Status row */}
            <div className="px-5 py-4" style={{ borderBottom: c.rowBorder }}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold" style={{ color: c.text }}>{subStatusLabel}</p>
                  {subStatus === "active" && subExpiresAt && (
                    <p className="text-xs mt-0.5" style={{ color: c.textSub }}>
                      {isTrial ? t("sub_trial_ends") : t("sub_expires")}: {new Date(subExpiresAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: subStatusColor }} />
              </div>
            </div>

            {/* Trial info banner */}
            {isTrial && subExpiresAt && (
              <div className="px-5 pt-3 pb-1">
                <div className="rounded-2xl px-4 py-3" style={{ background: "rgba(255,159,10,0.08)", border: "1px solid rgba(255,159,10,0.22)" }}>
                  <p className="text-xs font-bold" style={{ color: "#b06000" }}>
                    {lang === "tn" ? "تجربة مجانية" : "Free Trial"}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: c.textSub }}>
                    {lang === "tn" ? "التجربة تنتهي في:" : "Trial ends on:"} {new Date(subExpiresAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            )}

            {/* Active subscription banner */}
            {isPaidActive && (
              <div className="px-5 pt-3 pb-1">
                <div className="rounded-2xl px-4 py-3" style={{ background: c.positiveBg, border: `1px solid ${c.isDark ? "rgba(48,209,88,0.20)" : "rgba(28,124,53,0.16)"}` }}>
                  <p className="text-xs font-bold" style={{ color: c.positive }}>
                    {lang === "tn" ? "اشتراكك مفعّل" : "Subscription Active"}
                  </p>
                  {subExpiresAt && (
                    <p className="text-xs mt-0.5" style={{ color: c.textSub }}>
                      {lang === "tn" ? "ينتهي في" : "Expires"} {new Date(subExpiresAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Activation key portal — hidden when subscription is active */}
            {!isPaidActive && <div className="px-5 pt-4 pb-5">
              <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: c.textSub }}>
                {lang === "tn" ? "مفتاح التفعيل" : "Activation Key"}
              </p>
              <form onSubmit={handleRedeemKey} className="flex flex-col gap-2.5">
                <motion.div animate={subError ? { x: [-6, 6, -5, 5, -3, 0] } : {}} transition={{ duration: 0.35 }}>
                  <input type="text" value={subKey}
                    onChange={(e) => { setSubKey(e.target.value.toUpperCase()); setSubError(""); }}
                    placeholder="XXXX-XXXX" maxLength={9}
                    className="w-full px-4 py-3 rounded-2xl text-sm font-mono outline-none text-center"
                    style={{
                      background: subError ? "rgba(255,59,48,0.06)" : c.inputBg,
                      border: subError ? "1px solid rgba(255,59,48,0.30)" : `1px solid ${c.inputBorder}`,
                      color: c.text, letterSpacing: "0.15em",
                    }} dir="ltr" />
                </motion.div>
                {subError && <p className="text-xs font-medium text-center" style={{ color: c.negative }}>{subError}</p>}
                {subSuccess && (
                  <motion.p initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }}
                    className="text-xs font-bold text-center py-2 px-3 rounded-xl"
                    style={{ background: c.positiveBg, color: c.positive }}>
                    {t("sub_success")}
                  </motion.p>
                )}
                <motion.button type="submit" disabled={subLoading || !subKey.trim()} whileTap={{ scale: 0.96 }}
                  className="w-full py-3 rounded-2xl text-sm font-bold"
                  style={saveBtnStyle(!subLoading && !!subKey.trim())}>
                  {subLoading ? t("settings_saving") : t("sub_activate")}
                </motion.button>
              </form>
              <p className="text-[10px] text-center mt-3" style={{ color: c.textMuted }}>
                {lang === "tn"
                  ? "للحصول على مفتاح تفعيل، تواصل مع فريق الدعم"
                  : "To get an activation key, contact our support team"}
              </p>
            </div>}
          </div>
        </motion.div>

        {/* ── PIN LOCK SECTION ─────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
          <SectionHeader title={lang === "tn" ? "قفل PIN" : "PIN Lock"} c={c} />
          <div className="rounded-3xl overflow-hidden" style={cardStyle}>
            <RowItem
              label={lang === "tn" ? "قفل PIN" : "PIN Lock"}
              value={pinLockEnabled ? (lang === "tn" ? "مفعّل" : "Enabled") : (lang === "tn" ? "غير مفعّل" : "Not Set")}
              onPress={() => { sounds.tap(); if (pinLockEnabled) { handlePinRemove(); } else { setShowPinSetup(!showPinSetup); setPinStep("set"); setPinValue(""); setPinConfirm(""); setPinError(""); } }}
              last={!showPinSetup}
            />
            <ExpandSection open={showPinSetup && !pinLockEnabled}>
              <div className="flex flex-col gap-3">
                <p className="text-xs" style={{ color: c.textSub }}>
                  {pinStep === "set"
                    ? (lang === "tn" ? "أدخل PIN جديد (6-8 أرقام)" : "Enter a new PIN (6-8 digits)")
                    : (lang === "tn" ? "أكّد PIN الجديد" : "Confirm your new PIN")}
                </p>
                <input
                  type="password" inputMode="numeric" maxLength={8}
                  value={pinStep === "set" ? pinValue : pinConfirm}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 8);
                    if (pinStep === "set") setPinValue(v); else setPinConfirm(v);
                    setPinError("");
                  }}
                  placeholder="••••••"
                  className="w-full px-4 py-3 rounded-2xl text-xl font-bold text-center tracking-[0.4em] outline-none"
                  style={inputStyle} dir="ltr" />
                {pinError && <p className="text-xs font-medium text-center py-2 px-3 rounded-xl" style={{ background: c.negativeBg, color: c.negative }}>{pinError}</p>}
                <motion.button onClick={handlePinSave} whileTap={{ scale: 0.97 }}
                  className="w-full h-12 rounded-2xl text-sm font-bold"
                  style={saveBtnStyle(pinStep === "set" ? pinValue.length >= 6 : pinConfirm.length >= 6)}>
                  {pinStep === "set"
                    ? (lang === "tn" ? "التالي" : "Next")
                    : (lang === "tn" ? "حفظ PIN" : "Save PIN")}
                </motion.button>
              </div>
            </ExpandSection>
          </div>
        </motion.div>

        {/* ── PREFERENCES ─────────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.10 }}>
          <SectionHeader title={t("settings_app")} c={c} />
          <div className="rounded-3xl overflow-hidden" style={cardStyle}>
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: c.rowBorder }}>
              <span className="text-sm font-medium" style={{ color: c.text }}>{t("settings_language")}</span>
              <div className="flex gap-2">
                {(["tn", "en"] as const).map((l) => (
                  <motion.button key={l} onClick={() => { sounds.toggle(); setLang(l); }} whileTap={{ scale: 0.91 }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold"
                    style={{
                      background: lang === l ? c.btn : c.btnMuted,
                      color: lang === l ? c.btnText : c.btnMutedText,
                      transition: "all 0.18s ease",
                      boxShadow: lang === l ? c.btnShadow : "none",
                    }}>
                    {l === "tn" ? "AR" : "EN"}
                  </motion.button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: c.rowBorder }}>
              <span className="text-sm font-medium" style={{ color: c.text }}>{lang === "tn" ? "الوضع الليلي" : "Dark Mode"}</span>
              <motion.button onClick={() => { sounds.toggle(); toggleDark(); }} whileTap={{ scale: 0.91 }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold"
                style={{
                  background: isDark ? c.btn : c.btnMuted,
                  color: isDark ? c.btnText : c.btnMutedText,
                  boxShadow: isDark ? c.btnShadow : "none",
                  transition: "all 0.18s ease",
                }}>
                {isDark ? (lang === "tn" ? "مفعّل" : "On") : (lang === "tn" ? "معطّل" : "Off")}
              </motion.button>
            </div>
            {biometricAvailable && (
              <div className="flex items-center justify-between px-5 py-4" style={rowBorderStyle}>
                <div dir={isRTL ? "rtl" : "ltr"}>
                  <span className="text-sm font-medium" style={{ color: c.text }}>{t("settings_biometric")}</span>
                  {biometricMsg && (
                    <motion.p initial={{ opacity: 0, y: -2 }} animate={{ opacity: 1, y: 0 }}
                      className="text-[10px] mt-0.5" style={{ color: biometricEnabled ? "#1c7c35" : c.negative }}>
                      {biometricMsg}
                    </motion.p>
                  )}
                </div>
                <motion.button
                  onClick={biometricEnabled ? handleDisableBiometric : handleEnableBiometric}
                  disabled={biometricLoading}
                  whileTap={{ scale: 0.91 }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold"
                  style={{
                    background: biometricEnabled ? c.btn : c.btnMuted,
                    color: biometricEnabled ? c.btnText : c.btnMutedText,
                    boxShadow: biometricEnabled ? c.btnShadow : "none",
                    transition: "all 0.18s ease",
                    opacity: biometricLoading ? 0.6 : 1,
                  }}>
                  {biometricLoading ? t("settings_biometric_setting") : biometricEnabled ? t("settings_biometric_disable") : t("settings_biometric_enable")}
                </motion.button>
              </div>
            )}
            <RowItem
              label={t("settings_current_level")}
              value={LEVEL_LABELS[lang]?.[currentLevel] ?? currentLevel}
              onPress={() => setShowLevelPicker(true)}
              last
            />
          </div>
        </motion.div>

        {/* ── SUPPORT ─────────────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
          <SectionHeader title={lang === "tn" ? "الدعم" : "Support"} c={c} />
          <div className="rounded-3xl overflow-hidden" style={cardStyle}>
            <RowItem
              label={lang === "tn" ? "محادثة الدعم" : "Support Chat"}
              value={lang === "tn" ? "تواصل مع الفريق" : "Chat with our team"}
              onPress={() => setLocation("/support")}
              last
            />
          </div>
        </motion.div>

        {/* ── ACCOUNT ACTIONS ─────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}>
          <SectionHeader title={lang === "tn" ? "الحساب" : "Account"} c={c} />
          <div className="rounded-3xl overflow-hidden" style={cardStyle}>
            {user?.role === "admin" && (
              <Link href="/admin">
                <RowItem label={lang === "tn" ? "لوحة الإدارة" : "Admin Panel"} value="›" />
              </Link>
            )}
            <RowItem
              label={lang === "tn" ? "تبديل الحساب" : "Switch Account"}
              value={lang === "tn" ? "حسابات محفوظة" : "Saved accounts"}
              onPress={() => setShowAccountSwitch(true)}
            />
            <RowItem label={t("settings_logout")} onPress={handleLogout} danger last />
          </div>
        </motion.div>

      </div>

      {/* ── Account Switch Modal ─────────────────────────── */}
      <AnimatePresence>
        {showAccountSwitch && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center"
            style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)" }}
            onClick={(e) => { if (e.target === e.currentTarget) { sounds.modalClose(); setShowAccountSwitch(false); setSwitchTarget(null); setSwitchPassword(""); } }}>
            <motion.div
              initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="w-full max-w-[430px] rounded-t-3xl px-5 pt-5 pb-10"
              style={{ background: c.card, border: `1px solid ${c.cardBorder}`, boxShadow: "0 -12px 48px rgba(0,0,0,0.24)" }}>
              <div className="w-10 h-1 rounded-full mx-auto mb-5" style={{ background: c.separator }} />
              <div className="flex items-center justify-between mb-4">
                <p className="text-base font-bold" style={{ color: c.text }}>{lang === "tn" ? "تبديل الحساب" : "Switch Account"}</p>
                <motion.button onClick={() => { sounds.modalClose(); setShowAccountSwitch(false); setSwitchTarget(null); setSwitchPassword(""); }}
                  whileTap={{ scale: 0.88 }} className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                  style={{ background: c.section, color: c.textSub }}>✕</motion.button>
              </div>
              {!switchTarget ? (
                <>
                  {savedAccounts.filter(a => a.id !== user?.id).length === 0 ? (
                    <div className="py-8 text-center">
                      <p className="text-sm font-bold mb-1" style={{ color: c.text }}>{lang === "tn" ? "ما فيش حسابات محفوظة" : "No saved accounts"}</p>
                      <p className="text-xs" style={{ color: c.textSub }}>{lang === "tn" ? "كل مرة تسجل دخول، الحساب يتحفظ هنا" : "Accounts are saved automatically when you log in"}</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 mb-3">
                      {savedAccounts.filter(a => a.id !== user?.id).map(acc => (
                        <motion.button key={acc.id} onClick={() => { sounds.select(); setSwitchTarget(acc); setSwitchError(""); setSwitchPassword(""); }}
                          whileTap={{ scale: 0.97 }} className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl"
                          style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                          <div>
                            <p className="text-sm font-bold text-left" style={{ color: c.text }}>{acc.username}</p>
                            {acc.email && <p className="text-xs mt-0.5 text-left" style={{ color: c.textSub }}>{acc.email}</p>}
                          </div>
                          <span style={{ color: c.textSub }}>›</span>
                        </motion.button>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-center mt-2" style={{ color: c.textMuted }}>
                    {lang === "tn" ? "الحساب الحالي: " : "Current: "}<strong>{user?.username}</strong>
                  </p>
                </>
              ) : (
                <>
                  <div className="px-4 py-3 rounded-2xl mb-4" style={{ background: c.section, border: `1px solid ${c.sectionBorder}` }}>
                    <p className="text-sm font-bold" style={{ color: c.text }}>{switchTarget.username}</p>
                    {switchTarget.email && <p className="text-xs mt-0.5" style={{ color: c.textSub }}>{switchTarget.email}</p>}
                  </div>
                  <p className="text-xs mb-2 font-medium" style={{ color: c.textSub }}>{lang === "tn" ? "أدخل كلمة السر للحساب" : "Enter password for this account"}</p>
                  <motion.div animate={switchError ? { x: [-6, 6, -5, 5, -3, 0] } : {}} transition={{ duration: 0.35 }}>
                    <input type="password" value={switchPassword}
                      onChange={(e) => { setSwitchPassword(e.target.value); setSwitchError(""); }}
                      onKeyDown={(e) => e.key === "Enter" && handleSwitchAccount()}
                      placeholder={lang === "tn" ? "كلمة السر" : "Password"}
                      autoFocus className="w-full px-4 py-3 rounded-2xl text-sm outline-none mb-2"
                      style={{ background: switchError ? "rgba(255,59,48,0.06)" : c.inputBg, border: switchError ? "1px solid rgba(255,59,48,0.3)" : `1px solid ${c.inputBorder}`, color: c.text, fontFamily: "inherit" }}
                      dir="ltr" />
                  </motion.div>
                  {switchError && <p className="text-xs mb-2 font-medium" style={{ color: c.negative }}>{switchError}</p>}
                  <div className="flex gap-2">
                    <motion.button onClick={() => { sounds.tap(); setSwitchTarget(null); setSwitchPassword(""); setSwitchError(""); }}
                      whileTap={{ scale: 0.93 }} className="flex-1 py-2.5 rounded-2xl text-sm font-bold"
                      style={{ background: c.section, color: c.textSub }}>
                      {lang === "tn" ? "رجوع" : "Back"}
                    </motion.button>
                    <motion.button onClick={handleSwitchAccount} disabled={switchLoading || !switchPassword.trim()}
                      whileTap={{ scale: 0.93 }} className="flex-1 py-2.5 rounded-2xl text-sm font-bold"
                      style={saveBtnStyle(!!switchPassword.trim() && !switchLoading)}>
                      {switchLoading ? "..." : (lang === "tn" ? "تسجيل الدخول" : "Sign In")}
                    </motion.button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
