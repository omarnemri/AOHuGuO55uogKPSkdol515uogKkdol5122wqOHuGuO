import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";

const NAV_HEIGHT = 64;
const PILL_H = 36;

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { t, isRTL } = useLanguage();
  const c = useColors();

  const NAV = [
    { href: "/", label: t("nav_home") },
    { href: "/questions", label: t("nav_lessons") },
    { href: "/simulator", label: t("nav_simulator") },
    { href: "/chat", label: t("nav_guide") },
    { href: "/settings", label: t("nav_settings") },
  ];

  const activeIndex = NAV.findIndex(({ href }) =>
    href === "/" ? location === "/" : location.startsWith(href)
  );

  const visualIndex = isRTL ? NAV.length - 1 - activeIndex : activeIndex;

  return (
    <div
      className="min-h-[100dvh] w-full flex justify-center"
      style={{ background: c.bg, position: "relative" }}
    >
      {/* ── Cinematic ambient background ── */}
      <div className="velora-ambient-bg" aria-hidden="true">
        <div className="orb-3" />
      </div>

      <div
        className="w-full max-w-[430px] relative flex flex-col"
        style={{ background: "transparent", minHeight: "100dvh", zIndex: 1 }}
      >
        {/* Content area */}
        <main
          className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar scroll-smooth-ios"
          style={{
            paddingBottom: `calc(${NAV_HEIGHT}px + env(safe-area-inset-bottom, 0px) + 8px)`,
          }}
        >
          {children}
        </main>

        {/* ── Bottom navigation ────────────────────────────────── */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-50 flex justify-center"
          style={{ willChange: "transform" }}
        >
          <div
            className="w-full max-w-[430px] relative overflow-hidden"
            style={{
              background: c.isDark
                ? "rgba(13,13,15,0.96)"
                : "rgba(242,242,247,0.94)",
              backdropFilter: "blur(60px) saturate(2.6) brightness(1.01)",
              WebkitBackdropFilter: "blur(60px) saturate(2.6) brightness(1.01)",
              borderTop: `1px solid ${
                c.isDark ? "rgba(255,255,255,0.058)" : "rgba(255,255,255,0.75)"
              }`,
              boxShadow: c.isDark
                ? "0 -1px 0 rgba(255,255,255,0.035) inset, 0 -12px 40px rgba(0,0,0,0.45)"
                : "0 -1px 0 rgba(255,255,255,1) inset, 0 -6px 32px rgba(0,0,0,0.05)",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            {/* Top-edge reflection line */}
            <div
              style={{
                position: "absolute",
                top: 0,
                left: "5%",
                right: "5%",
                height: "1px",
                background: c.isDark
                  ? "linear-gradient(90deg, transparent, rgba(255,255,255,0.12) 40%, rgba(255,255,255,0.14) 50%, rgba(255,255,255,0.12) 60%, transparent)"
                  : "linear-gradient(90deg, transparent, rgba(255,255,255,0.95) 30%, rgba(255,255,255,1) 50%, rgba(255,255,255,0.95) 70%, transparent)",
                pointerEvents: "none",
              }}
            />

            <div
              className="relative flex items-center"
              style={{ height: NAV_HEIGHT }}
            >
              {/* Sliding pill — magnetic active indicator */}
              {activeIndex >= 0 && (
                <motion.div
                  className="absolute pointer-events-none"
                  style={{
                    width: `calc(20% - 10px)`,
                    height: PILL_H,
                    top: `${(NAV_HEIGHT - PILL_H) / 2}px`,
                    borderRadius: "18px",
                    background: c.isDark
                      ? "rgba(255,255,255,0.105)"
                      : "rgba(28,28,30,0.068)",
                    boxShadow: c.isDark
                      ? "0 1px 0 rgba(255,255,255,0.06) inset, 0 2px 14px rgba(0,0,0,0.32)"
                      : "0 1px 0 rgba(255,255,255,0.97) inset, 0 2px 10px rgba(0,0,0,0.050)",
                    backdropFilter: "blur(14px)",
                    WebkitBackdropFilter: "blur(14px)",
                  }}
                  animate={{
                    left: `calc(${visualIndex * 20}% + 5px)`,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 500,
                    damping: 38,
                    mass: 0.72,
                  }}
                />
              )}

              {/* Tabs */}
              <div className="flex w-full" dir="ltr">
                {(isRTL ? [...NAV].reverse() : NAV).map(({ href, label }, visualI) => {
                  const logicalI = isRTL ? NAV.length - 1 - visualI : visualI;
                  const isActive = logicalI === activeIndex;

                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => { sounds.nav(); }}
                      className="flex-1 flex flex-col items-center justify-center outline-none relative select-none"
                      style={{ height: NAV_HEIGHT }}
                    >
                      <motion.span
                        className="text-[10px] font-semibold tracking-wide leading-none"
                        animate={{
                          color: isActive
                            ? c.isDark ? "#f2f2f7" : "#1c1c1e"
                            : c.isDark ? "#3c3c3e" : "#aeaeb2",
                          scale: isActive ? 1.06 : 1,
                        }}
                        transition={{
                          type: "spring",
                          stiffness: 480,
                          damping: 32,
                          mass: 0.6,
                        }}
                      >
                        {label}
                      </motion.span>

                      {/* Active dot indicator */}
                      <motion.div
                        className="absolute rounded-full"
                        style={{ bottom: 7, width: 4, height: 4 }}
                        animate={{
                          opacity: isActive ? 0.45 : 0,
                          scale: isActive ? 1 : 0.2,
                          background: c.isDark ? "#aeaeb2" : "#1c1c1e",
                        }}
                        transition={{
                          type: "spring",
                          stiffness: 480,
                          damping: 30,
                          mass: 0.6,
                        }}
                      />

                      {/* Press ripple */}
                      <motion.div
                        className="absolute inset-0 rounded-[20px] pointer-events-none"
                        initial={false}
                        whileTap={{
                          background: c.isDark
                            ? "rgba(255,255,255,0.05)"
                            : "rgba(28,28,30,0.04)",
                          scale: 0.92,
                        }}
                        transition={{ duration: 0.12 }}
                      />
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
}
