import { createContext, useContext, useState, useCallback, type ReactNode, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";

interface FeatureLockContextType {
  triggerLock: () => void;
}

const FeatureLockContext = createContext<FeatureLockContextType | null>(null);

export function useFeatureLock() {
  const ctx = useContext(FeatureLockContext);
  if (!ctx) throw new Error("useFeatureLock must be used within FeatureLockProvider");
  return ctx;
}

function FeatureLockModal({ show, onClose }: { show: boolean; onClose: () => void }) {
  const { lang, isRTL } = useLanguage();
  const c = useColors();
  const [, setLocation] = useLocation();
  const [shaking, setShaking] = useState(false);

  const goToSubscription = () => {
    sounds.unlock();
    onClose();
    setLocation("/settings");
    setTimeout(() => {
      const el = document.getElementById("subscription-section");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 320);
  };

  useEffect(() => {
    if (!show) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [show, onClose]);

  useEffect(() => {
    if (show) {
      sounds.modalOpen();
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
    }
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.20 }}
          className="fixed inset-0 z-[200] flex items-center justify-center px-6"
          style={{
            background: "rgba(0,0,0,0.58)",
            backdropFilter: "blur(16px) saturate(1.6)",
            WebkitBackdropFilter: "blur(16px) saturate(1.6)",
          }}
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.84, opacity: 0, y: 24 }}
            animate={shaking
              ? { scale: 1, opacity: 1, y: 0, x: [-8, 8, -6, 6, -3, 3, 0] }
              : { scale: 1, opacity: 1, y: 0, x: 0 }}
            exit={{ scale: 0.84, opacity: 0, y: 20 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="rounded-[2rem] w-full max-w-sm flex flex-col gap-5 overflow-hidden"
            style={{
              background: c.isDark ? "rgba(28,28,30,0.97)" : "rgba(255,255,255,0.97)",
              backdropFilter: "blur(40px) saturate(2)",
              WebkitBackdropFilter: "blur(40px) saturate(2)",
              boxShadow: c.isDark
                ? "0 40px 100px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08) inset"
                : "0 40px 100px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.90) inset, 0 1px 0 rgba(255,255,255,1) inset",
              border: `1px solid ${c.cardBorder}`,
              padding: "32px 28px 28px",
            }}
            dir={isRTL ? "rtl" : "ltr"}
            onClick={e => e.stopPropagation()}
          >
            <div>
              <motion.h2
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.10 }}
                className="text-[22px] font-bold mb-2"
                style={{ color: c.text, letterSpacing: "-0.024em", lineHeight: 1.2 }}
              >
                {lang === "tn" ? "حسابك يحتاج تفعيل" : "Account Activation Required"}
              </motion.h2>
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14 }}
                className="text-sm leading-relaxed"
                style={{ color: c.textSub }}
              >
                {lang === "tn"
                  ? "هذه الميزة متاحة فقط للمشتركين المفعّلين. فعّل اشتراكك للوصول الكامل."
                  : "This feature is available to active subscribers only. Activate your plan for full access."}
              </motion.p>
            </div>

            <div className="w-full flex flex-col gap-2.5">
              <motion.button
                onClick={goToSubscription}
                whileTap={{ scale: 0.96 }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 }}
                className="w-full rounded-2xl text-sm font-bold"
                style={{
                  height: "52px",
                  background: c.btn,
                  color: c.btnText,
                  boxShadow: c.btnShadow,
                  letterSpacing: "-0.012em",
                  border: "1px solid rgba(255,255,255,0.10)",
                }}
              >
                {lang === "tn" ? "افتح الاشتراك" : "Open Subscription"}
              </motion.button>
              <motion.button
                onClick={onClose}
                whileTap={{ scale: 0.97 }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.22 }}
                className="w-full h-10 rounded-2xl text-sm font-medium"
                style={{ color: c.textSub, background: c.btnMuted }}
              >
                {lang === "tn" ? "إلغاء" : "Cancel"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function FeatureLockProvider({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(false);

  const triggerLock = useCallback(() => {
    setShow(true);
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([40, 20, 40, 20, 60]);
    }
  }, []);

  return (
    <FeatureLockContext.Provider value={{ triggerLock }}>
      {children}
      <FeatureLockModal show={show} onClose={() => setShow(false)} />
    </FeatureLockContext.Provider>
  );
}
