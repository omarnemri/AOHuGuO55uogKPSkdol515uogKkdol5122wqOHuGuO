import { useEffect, useState, useCallback } from "react";
import { Switch, Route, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { LanguageProvider } from "@/contexts/language-context";
import { ThemeProvider } from "@/contexts/theme-context";
import { FeatureLockProvider } from "@/contexts/feature-lock-context";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Questions from "@/pages/questions";
import Simulator from "@/pages/simulator";
import Chat from "@/pages/chat";
import Settings from "@/pages/settings";
import Support from "@/pages/support";
import Admin from "@/pages/admin";
import Login from "@/pages/login";
import Register from "@/pages/register";
import Terms from "@/pages/terms";
import Landing from "@/pages/landing";
import PaymentResult from "@/pages/payment-result";

function MobileOnly({ children }: { children: React.ReactNode }) {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const isNative = !!(window as any).__VELORA_NATIVE__;
    if (isNative) {
      document.body.setAttribute("data-native", "true");
    }
    const check = () => setIsDesktop(window.innerWidth >= 1024);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  if (isDesktop) {
    return (
      <div style={{
        minHeight: "100dvh", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        background: "#f2f2f7", textAlign: "center", padding: "48px 32px",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.22em", color: "#8e8e93", textTransform: "uppercase", marginBottom: 16 }}>
          Mobile Only
        </p>
        <h1 style={{ fontSize: 32, fontWeight: 800, color: "#1c1c1e", letterSpacing: "-0.04em", marginBottom: 12 }}>Velora</h1>
        <p style={{ fontSize: 15, color: "#8e8e93", lineHeight: 1.6, maxWidth: 320, marginBottom: 32 }}>
          Velora is designed exclusively for mobile devices.<br />
          Please open this app on your phone or tablet.
        </p>
        <p style={{ fontSize: 13, color: "#c7c7cc", direction: "rtl" }}>
          Velora مصمم خصيصاً للهواتف. افتحه من هاتفك.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

/* ── PIN Lock Gate ─────────────────────────────────────── */
function PinLockGate({ children }: { children: React.ReactNode }) {
  const { logout } = useAuth();
  const [, setLocation] = useLocation();
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const [unlocked, setUnlocked] = useState(() => {
    return !!sessionStorage.getItem("velora_pin_unlocked");
  });

  const storedHash = typeof window !== "undefined" ? localStorage.getItem("velora_pin_hash") : null;
  const isRTL = typeof window !== "undefined" && localStorage.getItem("velora_lang") !== "en";
  const isDark = typeof window !== "undefined" && localStorage.getItem("velora_dark") === "true";

  const handleUnlock = useCallback(() => {
    if (!storedHash) { setUnlocked(true); return; }
    const correct = atob(storedHash);
    if (pinInput === correct) {
      sessionStorage.setItem("velora_pin_unlocked", "1");
      setUnlocked(true);
      setPinError(false);
    } else {
      setPinError(true);
      setPinInput("");
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([80, 40, 80]);
      setTimeout(() => setPinError(false), 1200);
    }
  }, [pinInput, storedHash]);

  const handleSwitchAccount = async () => {
    localStorage.removeItem("velora_pin_hash");
    sessionStorage.removeItem("velora_pin_unlocked");
    await logout();
    setLocation("/login");
  };

  if (!storedHash || unlocked) return <>{children}</>;

  const bg = isDark ? "#1c1c1e" : "#f2f2f7";
  const card = isDark ? "rgba(44,44,46,0.92)" : "rgba(255,255,255,0.92)";
  const text = isDark ? "#ffffff" : "#1c1c1e";
  const subText = isDark ? "rgba(255,255,255,0.48)" : "#8e8e93";
  const border = isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)";
  const inputBg = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.04)";
  const btnBg = isDark ? "rgba(255,255,255,0.12)" : "rgba(28,28,30,0.08)";
  const activeBg = isDark ? "#ffffff" : "#1c1c1e";
  const activeTxt = isDark ? "#1c1c1e" : "#ffffff";

  const digits = ["1","2","3","4","5","6","7","8","9","","0","⌫"];

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center"
      style={{ background: bg }}>
      <div className="w-full max-w-[340px] px-6 flex flex-col items-center gap-6">
        {/* Brand */}
        <div className="text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] mb-2" style={{ color: subText }}>
            {isRTL ? "مقفل" : "Locked"}
          </p>
          <h1 className="text-3xl font-bold" style={{ color: text, letterSpacing: "-0.04em" }}>Velora</h1>
          <p className="text-sm mt-1" style={{ color: subText }}>
            {isRTL ? "أدخل رمز PIN للمتابعة" : "Enter your PIN to continue"}
          </p>
        </div>

        {/* PIN dots */}
        <div className="flex gap-3 justify-center">
          {Array.from({ length: Math.max(6, pinInput.length) }).map((_, i) => (
            <div key={i} className="w-3 h-3 rounded-full transition-all duration-150"
              style={{
                background: i < pinInput.length
                  ? (pinError ? "#ff3b30" : text)
                  : border,
                transform: i < pinInput.length ? "scale(1.15)" : "scale(1)",
              }} />
          ))}
        </div>

        {/* Numpad */}
        <div className="grid grid-cols-3 gap-3 w-full">
          {digits.map((d, i) => (
            <button key={i}
              className="h-14 rounded-2xl text-xl font-semibold transition-all active:scale-95"
              style={{
                background: d === "" ? "transparent" : btnBg,
                color: d === "⌫" ? subText : text,
                border: d === "" ? "none" : `1px solid ${border}`,
                visibility: d === "" ? "hidden" : "visible",
              }}
              onClick={() => {
                if (d === "⌫") { setPinInput(p => p.slice(0, -1)); return; }
                if (d === "") return;
                const next = pinInput + d;
                setPinInput(next);
                if (next.length >= 8) {
                  setTimeout(() => {
                    const correct = storedHash ? atob(storedHash) : "";
                    if (next === correct) {
                      sessionStorage.setItem("velora_pin_unlocked", "1");
                      setUnlocked(true);
                    } else {
                      setPinError(true);
                      setPinInput("");
                      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([80, 40, 80]);
                      setTimeout(() => setPinError(false), 1200);
                    }
                  }, 80);
                }
              }}
            >
              {d}
            </button>
          ))}
        </div>

        {/* Unlock button */}
        {pinInput.length >= 6 && (
          <button onClick={handleUnlock}
            className="w-full py-3.5 rounded-2xl text-sm font-bold transition-all active:scale-98"
            style={{ background: activeBg, color: activeTxt }}>
            {isRTL ? "فتح" : "Unlock"}
          </button>
        )}

        {/* Switch Account */}
        <button onClick={handleSwitchAccount}
          className="text-sm font-medium" style={{ color: subText }}>
          {isRTL ? "تبديل الحساب" : "Switch Account"}
        </button>
      </div>
    </div>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, loading } = useAuth();
  if (loading) {
    const storedDark = typeof window !== "undefined" && localStorage.getItem("velora_dark") === "true";
    return (
      <div className="min-h-[100dvh] flex items-center justify-center" style={{ background: storedDark ? "#1c1c1e" : "#f2f2f7" }}>
        <div className="w-5 h-5 rounded-full border-2 border-gray-300 border-t-gray-900 animate-spin" />
      </div>
    );
  }
  if (!user) return <Redirect to="/login" />;
  return <PinLockGate><Component /></PinLockGate>;
}

function AuthRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Redirect to="/" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/landing"><Landing /></Route>
      <Route path="/login"><AuthRoute component={Login} /></Route>
      <Route path="/register"><AuthRoute component={Register} /></Route>
      <Route path="/terms"><Terms /></Route>
      <Route path="/"><ProtectedRoute component={Home} /></Route>
      <Route path="/questions"><ProtectedRoute component={Questions} /></Route>
      <Route path="/simulator"><ProtectedRoute component={Simulator} /></Route>
      <Route path="/chat"><ProtectedRoute component={Chat} /></Route>
      <Route path="/settings"><ProtectedRoute component={Settings} /></Route>
      <Route path="/support"><ProtectedRoute component={Support} /></Route>
      <Route path="/admin"><ProtectedRoute component={Admin} /></Route>
      <Route path="/payment/result"><ProtectedRoute component={PaymentResult} /></Route>
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <AuthProvider>
              <MobileOnly>
                <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                  <FeatureLockProvider>
                    <Router />
                  </FeatureLockProvider>
                </WouterRouter>
              </MobileOnly>
            </AuthProvider>
            <Toaster />
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
