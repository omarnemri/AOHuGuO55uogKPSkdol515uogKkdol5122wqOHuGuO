import { useColors } from "@/hooks/use-colors";

export default function NotFound() {
  const c = useColors();
  return (
    <div className="min-h-screen w-full flex items-center justify-center" style={{ background: c.bg }}>
      <div className="w-full max-w-md mx-4 rounded-3xl p-6"
        style={{ background: c.card, border: `1px solid ${c.cardBorder}`, boxShadow: c.cardShadow }}>
        <h1 className="text-2xl font-bold" style={{ color: c.text }}>404 — Page Not Found</h1>
        <p className="mt-4 text-sm" style={{ color: c.textSub }}>
          This page does not exist. Check the URL and try again.
        </p>
      </div>
    </div>
  );
}
