import { useEffect, useState, useRef } from "react";
import { useLocation } from "wouter";
import { useColors } from "@/hooks/use-colors";
import { motion } from "framer-motion";

type Status = "processing" | "completed" | "failed";

export default function PaymentResult() {
  const [, setLocation] = useLocation();
  const c = useColors();
  const [status, setStatus] = useState<Status>("processing");
  const [message, setMessage] = useState("");
  const [dots, setDots] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const params = new URLSearchParams(window.location.search);
  const provider = params.get("provider") ?? "";
  const paymentId = params.get("payment_id") ?? "";
  const sessionId = params.get("session_id") ?? "";
  const token = params.get("token") ?? "";

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  const handleSuccess = () => {
    stopPolling();
    setStatus("completed");
    setMessage("Subscription activated! All premium features are now unlocked.");
    setTimeout(() => setLocation("/settings"), 2800);
  };

  const handleFail = (msg?: string) => {
    stopPolling();
    setStatus("failed");
    setMessage(msg ?? "Payment could not be verified. Please try again or contact support.");
  };

  useEffect(() => {
    if (!paymentId) { setLocation("/settings"); return; }

    const doCapture = async () => {
      startPolling();
    };

    const verify = async (): Promise<boolean> => {
      try {
        let url = "";
        if (provider === "stripe" && sessionId) {
          url = `/api/payments/stripe/verify/${sessionId}?payment_id=${paymentId}`;
        } else if (provider === "flouci") {
          url = `/api/payments/flouci/verify/${paymentId}`;
        } else if (provider === "crypto") {
          url = `/api/payments/crypto/verify/${paymentId}`;
        } else {
          url = `/api/payments/status/${paymentId}`;
        }
        const r = await fetch(url, { credentials: "include" });
        const d = await r.json();
        if (d.status === "completed") { handleSuccess(); return true; }
        if (d.status === "failed") { handleFail(); return true; }
        return false;
      } catch { return false; }
    };

    const startPolling = () => {
      verify();
      pollRef.current = setInterval(async () => {
        const done = await verify();
        if (done) stopPolling();
      }, 4000);

      setTimeout(() => {
        if (status === "processing") {
          stopPolling();
          handleFail("Verification timed out. If you paid, your subscription may still activate. Check settings in a few minutes.");
        }
      }, 5 * 60 * 1000);
    };

    doCapture();

    return stopPolling;
  }, []);

  useEffect(() => {
    if (status !== "processing") return;
    const id = setInterval(() => setDots(d => (d + 1) % 4), 600);
    return () => clearInterval(id);
  }, [status]);

  const cardStyle: React.CSSProperties = {
    background: c.card,
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: `1px solid ${c.cardBorder}`,
    boxShadow: c.cardShadow,
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-5" style={{ background: c.bg }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-[360px] rounded-3xl p-8 text-center"
        style={cardStyle}
      >
        {status === "processing" && (
          <>
            <div className="w-12 h-12 rounded-full border-2 animate-spin mx-auto mb-5"
              style={{ borderColor: "rgba(142,142,147,0.15)", borderTopColor: c.text }} />
            <p className="text-base font-bold mb-2" style={{ color: c.text }}>
              Verifying payment{".".repeat(dots)}
            </p>
            <p className="text-xs" style={{ color: c.textSub }}>
              This usually takes a few seconds.
            </p>
          </>
        )}

        {status === "completed" && (
          <>
            <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
              style={{ background: "rgba(28,124,53,0.12)", border: "1.5px solid rgba(28,124,53,0.30)" }}>
              <span className="text-2xl font-bold" style={{ color: "#1c7c35" }}>✓</span>
            </div>
            <p className="text-base font-bold mb-2" style={{ color: "#1c7c35" }}>Payment Confirmed</p>
            <p className="text-xs mb-5" style={{ color: c.textSub }}>{message}</p>
            <motion.button
              onClick={() => setLocation("/settings")}
              whileTap={{ scale: 0.97 }}
              className="w-full py-3 rounded-2xl text-sm font-bold"
              style={{ background: c.btn, color: c.btnText }}
            >
              Go to Settings
            </motion.button>
          </>
        )}

        {status === "failed" && (
          <>
            <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
              style={{ background: "rgba(255,59,48,0.08)", border: "1.5px solid rgba(255,59,48,0.25)" }}>
              <span className="text-xl font-bold" style={{ color: "#ff3b30" }}>✕</span>
            </div>
            <p className="text-base font-bold mb-2" style={{ color: "#ff3b30" }}>Payment Failed</p>
            <p className="text-xs mb-5" style={{ color: c.textSub }}>{message}</p>
            <div className="flex flex-col gap-2">
              <motion.button
                onClick={() => setLocation("/settings")}
                whileTap={{ scale: 0.97 }}
                className="w-full py-3 rounded-2xl text-sm font-bold"
                style={{ background: c.btn, color: c.btnText }}
              >
                Try Again
              </motion.button>
              <motion.button
                onClick={() => setLocation("/support")}
                whileTap={{ scale: 0.97 }}
                className="w-full py-2.5 rounded-2xl text-xs font-bold"
                style={{ background: c.btnMuted, color: c.textSub }}
              >
                Contact Support
              </motion.button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
