import { useTheme } from "@/contexts/theme-context";

export function useColors() {
  const { isDark } = useTheme();
  return {
    isDark,
    bg: isDark ? "#0d0d0f" : "#f2f2f7",
    bgSecondary: isDark ? "#1c1c1e" : "#e8e8ed",
    card: isDark
      ? "rgba(30,30,33,0.94)"
      : "rgba(255,255,255,0.82)",
    cardBlur: isDark
      ? "rgba(36,36,40,0.90)"
      : "rgba(255,255,255,0.72)",
    cardSub: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.025)",
    cardBorder: isDark ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.90)",
    cardShadow: isDark
      ? "0 4px 24px rgba(0,0,0,0.55), 0 1px 0 rgba(255,255,255,0.04) inset"
      : "0 2px 20px rgba(0,0,0,0.06), 0 1px 0 rgba(255,255,255,1) inset",
    cardHighlight: isDark
      ? "rgba(255,255,255,0.03)"
      : "rgba(255,255,255,0.90)",
    text: isDark ? "#f2f2f7" : "#1c1c1e",
    textSub: isDark ? "#98989e" : "#8e8e93",
    textMuted: isDark ? "#636366" : "#aeaeb2",
    input: isDark ? "rgba(58,58,62,0.80)" : "#f2f2f7",
    inputBg: isDark ? "rgba(50,50,55,0.80)" : "rgba(0,0,0,0.04)",
    inputBorder: isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.07)",
    header: isDark ? "rgba(13,13,15,0.88)" : "rgba(242,242,247,0.88)",
    headerBorder: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
    btn: isDark
      ? "rgba(255,255,255,0.13)"
      : "rgba(28,28,30,0.92)",
    btnText: isDark ? "#f2f2f7" : "#ffffff",
    btnShadow: isDark
      ? "0 4px 16px rgba(0,0,0,0.40), 0 1px 0 rgba(255,255,255,0.08) inset"
      : "0 4px 16px rgba(0,0,0,0.20), 0 1px 0 rgba(255,255,255,0.20) inset",
    btnMuted: isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.055)",
    btnMutedText: isDark ? "#98989e" : "#3c3c43",
    separator: isDark ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.045)",
    section: isDark ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.022)",
    sectionBorder: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
    nav: isDark ? "rgba(13,13,15,0.90)" : "rgba(242,242,247,0.88)",
    navBorder: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.055)",
    navPill: isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.07)",
    rowBorder: isDark ? "1px solid rgba(255,255,255,0.055)" : "1px solid rgba(0,0,0,0.042)",
    tag: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.055)",
    tagText: isDark ? "#98989e" : "#8e8e93",
    positive: isDark ? "#30d158" : "#1c7c35",
    negative: isDark ? "#ff453a" : "#c0392b",
    positiveBg: isDark ? "rgba(48,209,88,0.12)" : "rgba(28,124,53,0.08)",
    negativeBg: isDark ? "rgba(255,69,58,0.12)" : "rgba(192,57,43,0.08)",
    gold: isDark ? "#ffd60a" : "#b8860b",
    goldBg: isDark ? "rgba(255,214,10,0.10)" : "rgba(184,134,11,0.08)",
    accent: isDark ? "rgba(255,255,255,0.90)" : "rgba(28,28,30,0.90)",
    accentSub: isDark ? "rgba(255,255,255,0.55)" : "rgba(28,28,30,0.55)",
  };
}
