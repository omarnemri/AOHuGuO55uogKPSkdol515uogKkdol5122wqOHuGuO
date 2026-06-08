import { useState, useEffect, useCallback } from "react";
import { Layout } from "@/components/layout";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "@/contexts/language-context";
import { useColors } from "@/hooks/use-colors";
import { sounds } from "@/lib/sounds";

/* ─── Types ─────────────────────────────────────────────── */
type Product = {
  id: number; name: string; nameAr: string; description: string;
  price: number; costPrice: number; stock: number; stockOut: boolean;
  sku: string; variants: string; category: string; shippingFee: number; totalSold: number;
};

type OrderStatus = "pending" | "processing" | "delivered" | "cancelled";
type OrderItem = { name: string; nameAr?: string; qty: number; price: number; variant?: string };
type Order = {
  id: number; userId: number; status: OrderStatus;
  customerName: string; customerPhone: string; shippingAddress: string; governorate: string;
  items: string; subtotal: number; shippingFee: number; total: number;
  source: string; notes: string; aiConfirmed: boolean; createdAt: string; updatedAt: string;
};

/* ─── Constants ──────────────────────────────────────────── */
const PROD_EMPTY: Omit<Product, "id" | "totalSold"> = {
  name: "", nameAr: "", description: "", price: 0, costPrice: 0, stock: 0,
  stockOut: false, sku: "", variants: "", category: "", shippingFee: 8,
};

const STATUS_TABS: OrderStatus[] = ["pending", "processing", "delivered"];

const TAB_LABELS: Record<OrderStatus, [string, string]> = {
  pending:   ["قيد الانتظار", "Pending"],
  processing:["قيد المعالجة", "Processing"],
  delivered: ["تم التوصيل",  "Delivered"],
  cancelled: ["ملغاة",       "Cancelled"],
};

const STATUS_NEXT: Record<string, OrderStatus> = {
  pending: "processing",
  processing: "delivered",
};

const STATUS_NEXT_LABEL: Record<string, [string, string]> = {
  pending:    ["تأكيد وإرسال للشحن", "Confirm & Send to Shipping"],
  processing: ["تأكيد التوصيل",      "Mark as Delivered"],
};

const GOVERNORATES_TN = [
  "تونس العاصمة","أريانة","بن عروس","منوبة","نابل","زغوان","بنزرت","باجة",
  "جندوبة","الكاف","سليانة","القيروان","القصرين","سيدي بوزيد","سوسة","المنستير",
  "المهدية","صفاقس","قفصة","توزر","قبلي","قابس","مدنين","تطاوين",
];

const STAGGER = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const ITEM_VAR = {
  hidden: { opacity: 0, y: 12 },
  show:   { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 400, damping: 34 } },
};

function formatDate(iso: string, lang: string) {
  return new Date(iso).toLocaleDateString(lang === "tn" ? "ar-TN" : "en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

/* ─── Component ──────────────────────────────────────────── */
export default function Inventory() {
  const { isRTL, lang } = useLanguage();
  const c = useColors();
  const t = (tn: string, en: string) => lang === "tn" ? tn : en;

  /* ── Product state ── */
  const [products, setProducts]       = useState<Product[]>([]);
  const [prodLoading, setProdLoading] = useState(true);
  const [prodStats, setProdStats]     = useState({ totalStock: 0, totalSold: 0, activeProducts: 0, stockOutProducts: 0 });
  const [showAdd, setShowAdd]         = useState(false);
  const [editId, setEditId]           = useState<number | null>(null);
  const [form, setForm]               = useState({ ...PROD_EMPTY });
  const [saving, setSaving]           = useState(false);
  const [saveError, setSaveError]     = useState("");
  const [deleteProdId, setDeleteProdId] = useState<number | null>(null);
  const [deletingProd, setDeletingProd] = useState(false);
  const [showBundles, setShowBundles] = useState(false);
  const [bundles, setBundles] = useState<{ id: string; label: string; labelAr: string; discount: number; minQty: number }[]>(() => {
    try { return JSON.parse(localStorage.getItem("velora_bundles") ?? "[]"); } catch { return []; }
  });
  const [bundleForm, setBundleForm]   = useState({ label: "", labelAr: "", discount: 0, minQty: 2 });
  const [shippingFlatFee, setShippingFlatFee] = useState<number>(() => {
    try { return parseFloat(localStorage.getItem("velora_shipping_fee") ?? "8") || 8; } catch { return 8; }
  });
  const [shippingEditing, setShippingEditing] = useState(false);

  /* ── Order state ── */
  const [orders, setOrders]           = useState<Order[]>([]);
  const [ordLoading, setOrdLoading]   = useState(true);
  const [ordStats, setOrdStats]       = useState({ pending: 0, processing: 0, delivered: 0, total: 0, totalRevenue: 0 });
  const [activeTab, setActiveTab]     = useState<OrderStatus>("pending");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updating, setUpdating]       = useState(false);
  const [showAddOrder, setShowAddOrder] = useState(false);
  const [deleteOrdId, setDeleteOrdId] = useState<number | null>(null);
  const [deletingOrd, setDeletingOrd] = useState(false);
  const [newOrder, setNewOrder]       = useState({
    customerName: "", customerPhone: "", shippingAddress: "", governorate: "",
    notes: "", shippingFee: 8,
    items: [{ name: "", nameAr: "", qty: 1, price: 0, variant: "" }],
  });
  const [ordSaving, setOrdSaving]     = useState(false);
  const [ordSaveError, setOrdSaveError] = useState("");

  /* ── Loaders ── */
  const loadProducts = useCallback(async () => {
    setProdLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        fetch("/api/products", { credentials: "include" }),
        fetch("/api/products/stats", { credentials: "include" }),
      ]);
      if (pRes.ok) setProducts(await pRes.json());
      if (sRes.ok) setProdStats(await sRes.json());
    } catch {}
    setProdLoading(false);
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdLoading(true);
    try {
      const [oRes, sRes] = await Promise.all([
        fetch("/api/orders", { credentials: "include" }),
        fetch("/api/orders/stats", { credentials: "include" }),
      ]);
      if (oRes.ok) setOrders(await oRes.json());
      if (sRes.ok) setOrdStats(await sRes.json());
    } catch {}
    setOrdLoading(false);
  }, []);

  useEffect(() => { loadProducts(); loadOrders(); }, [loadProducts, loadOrders]);

  /* ── Product handlers ── */
  const openAdd  = () => { setForm({ ...PROD_EMPTY, shippingFee: shippingFlatFee }); setEditId(null); setSaveError(""); setShowAdd(true); sounds.tap(); };
  const openEdit = (p: Product) => {
    setForm({ name: p.name, nameAr: p.nameAr, description: p.description, price: p.price, costPrice: p.costPrice, stock: p.stock, stockOut: p.stockOut, sku: p.sku, variants: p.variants, category: p.category, shippingFee: p.shippingFee });
    setEditId(p.id); setSaveError(""); setShowAdd(true); sounds.tap();
  };

  const handleSaveProd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setSaveError(t("اسم المنتج مطلوب", "Product name is required")); return; }
    setSaving(true); setSaveError("");
    try {
      const url = editId ? `/api/products/${editId}` : "/api/products";
      const r   = await fetch(url, {
        method: editId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(form),
      });
      if (r.ok) { sounds.success(); setShowAdd(false); setEditId(null); await loadProducts(); }
      else { const d = await r.json(); setSaveError(d.error ?? t("خطأ في الحفظ", "Save error")); sounds.error(); }
    } catch { setSaveError(t("خطأ في الاتصال", "Connection error")); }
    setSaving(false);
  };

  const handleToggleStock = async (p: Product) => {
    sounds.tap();
    try {
      await fetch(`/api/products/${p.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ stockOut: !p.stockOut }),
      });
      await loadProducts();
    } catch {}
  };

  const handleDeleteProd = async () => {
    if (!deleteProdId) return;
    setDeletingProd(true);
    try {
      await fetch(`/api/products/${deleteProdId}`, { method: "DELETE", credentials: "include" });
      sounds.tap(); setDeleteProdId(null); await loadProducts();
    } catch {}
    setDeletingProd(false);
  };

  const saveBundle = () => {
    if (!bundleForm.label.trim()) return;
    const nb = [...bundles, { id: Date.now().toString(), ...bundleForm }];
    setBundles(nb); localStorage.setItem("velora_bundles", JSON.stringify(nb));
    setBundleForm({ label: "", labelAr: "", discount: 0, minQty: 2 }); sounds.success();
  };
  const removeBundle = (id: string) => {
    const nb = bundles.filter(b => b.id !== id);
    setBundles(nb); localStorage.setItem("velora_bundles", JSON.stringify(nb)); sounds.tap();
  };
  const saveShipping = () => {
    localStorage.setItem("velora_shipping_fee", String(shippingFlatFee));
    setShippingEditing(false); sounds.success();
  };

  /* ── Order handlers ── */
  const parseItems = (raw: string): OrderItem[] => {
    try { return JSON.parse(raw); } catch { return []; }
  };

  const handleStatusChange = async (order: Order, newStatus: OrderStatus) => {
    setUpdating(true); sounds.tap();
    try {
      const r = await fetch(`/api/orders/${order.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ status: newStatus }),
      });
      if (r.ok) { await loadOrders(); if (selectedOrder?.id === order.id) setSelectedOrder({ ...order, status: newStatus }); sounds.success(); }
    } catch {}
    setUpdating(false);
  };

  const handleDeleteOrd = async () => {
    if (!deleteOrdId) return;
    setDeletingOrd(true);
    try {
      await fetch(`/api/orders/${deleteOrdId}`, { method: "DELETE", credentials: "include" });
      sounds.tap(); setDeleteOrdId(null); setSelectedOrder(null); await loadOrders();
    } catch {}
    setDeletingOrd(false);
  };

  const addItem    = () => setNewOrder(n => ({ ...n, items: [...n.items, { name: "", nameAr: "", qty: 1, price: 0, variant: "" }] }));
  const removeItem = (i: number) => setNewOrder(n => ({ ...n, items: n.items.filter((_, idx) => idx !== i) }));
  const updateItem = (i: number, field: string, val: any) =>
    setNewOrder(n => ({ ...n, items: n.items.map((it, idx) => idx === i ? { ...it, [field]: val } : it) }));

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrder.customerName.trim() || !newOrder.customerPhone.trim() || !newOrder.shippingAddress.trim()) {
      setOrdSaveError(t("اسم العميل ورقم الهاتف والعنوان مطلوبة", "Name, phone and address are required")); return;
    }
    setOrdSaving(true); setOrdSaveError("");
    try {
      const r = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ ...newOrder, items: newOrder.items.filter(i => i.name.trim()) }),
      });
      if (r.ok) {
        sounds.success(); setShowAddOrder(false);
        setNewOrder({ customerName: "", customerPhone: "", shippingAddress: "", governorate: "", notes: "", shippingFee: 8, items: [{ name: "", nameAr: "", qty: 1, price: 0, variant: "" }] });
        await loadOrders();
      } else { const d = await r.json(); setOrdSaveError(d.error ?? t("خطأ", "Error")); sounds.error(); }
    } catch { setOrdSaveError(t("خطأ في الاتصال", "Connection error")); }
    setOrdSaving(false);
  };

  /* ── Derived ── */
  const filtered = orders.filter(o => o.status === activeTab);
  const margin   = prodStats.totalSold > 0
    ? ((products.reduce((s, p) => s + (p.price - (p.costPrice ?? 0)) * p.totalSold, 0) /
        products.reduce((s, p) => s + p.price * p.totalSold, 0)) * 100).toFixed(1)
    : "0.0";

  /* ── Shared styles ── */
  const inputStyle = {
    background: c.inputBg, border: `1px solid ${c.inputBorder}`, color: c.text,
    fontFamily: "inherit", borderRadius: 12, padding: "10px 14px", fontSize: 14, width: "100%", outline: "none",
  };
  const rowBorder = { borderBottom: `1px solid ${c.isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)"}` };
  const dividerStyle = { borderTop: `1px solid ${c.isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"}` };

  return (
    <Layout>
      <div className="px-5 pt-14 pb-6 flex flex-col gap-4" dir={isRTL ? "rtl" : "ltr"}>

        {/* ═══════════════════════════════════════════════════
            INVENTORY OVERVIEW
        ═══════════════════════════════════════════════════ */}

        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
          className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>
              {t("إدارة المخزون", "Inventory")}
            </p>
            <h1 className="text-2xl font-bold" style={{ color: c.text, letterSpacing: "-0.025em" }}>
              {t("المنتجات", "Products")}
            </h1>
          </div>
          <motion.button whileTap={{ scale: 0.93 }} onClick={openAdd}
            className="px-4 py-2 rounded-2xl text-sm font-bold"
            style={{ background: c.btn, color: c.btnText, boxShadow: c.btnShadow }}>
            {t("+ منتج", "+ Product")}
          </motion.button>
        </motion.div>

        {/* Metric strip */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
          {/* 4 main stats */}
          <div className="grid grid-cols-4 gap-2 mb-2">
            {[
              { l: t("المخزون", "Stock"),  v: prodStats.totalStock },
              { l: t("المباعة",  "Sold"),   v: prodStats.totalSold },
              { l: t("نشطة",     "Active"), v: prodStats.activeProducts },
              { l: t("الهامش",   "Margin"), v: `${margin}%` },
            ].map(s => (
              <div key={s.l} className="stat-card p-3">
                <p className="text-[8px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>{s.l}</p>
                <p className="text-lg font-bold tabular-nums" style={{ color: c.text, letterSpacing: "-0.02em" }}>{s.v}</p>
              </div>
            ))}
          </div>

          {/* Flat shipping fee row */}
          <div className="glass-card px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                {t("رسوم الشحن الثابتة", "Flat Shipping Fee")}
              </p>
              {shippingEditing ? (
                <div className="flex items-center gap-1.5">
                  <input type="number" value={shippingFlatFee} onChange={e => setShippingFlatFee(Number(e.target.value))}
                    style={{ ...inputStyle, width: 64, padding: "4px 8px", fontSize: 13, borderRadius: 8 }} dir="ltr" />
                  <span className="text-xs" style={{ color: c.textSub }}>DT</span>
                </div>
              ) : (
                <p className="text-sm font-bold tabular-nums" style={{ color: c.text }}>{shippingFlatFee} DT</p>
              )}
            </div>
            <motion.button whileTap={{ scale: 0.93 }}
              onClick={() => { if (shippingEditing) saveShipping(); else { setShippingEditing(true); sounds.tap(); } }}
              className="text-xs font-bold" style={{ color: c.textSub }}>
              {shippingEditing ? t("حفظ", "Save") : t("تعديل", "Edit")}
            </motion.button>
          </div>
        </motion.div>

        {/* Product cards */}
        {prodLoading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map(i => <div key={i} className="h-24 rounded-2xl skeleton-shine" />)}
          </div>
        ) : products.length === 0 ? (
          <motion.div className="glass-card p-10 flex flex-col items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className="text-3xl mb-3" style={{ filter: "grayscale(100%) brightness(1.2)" }}>📦</p>
            <p className="text-sm font-semibold mb-1" style={{ color: c.text }}>
              {t("لا توجد منتجات بعد", "No products yet")}
            </p>
            <p className="text-xs text-center" style={{ color: c.textMuted }}>
              {t("أضف منتجاتك لتبدأ البيع عبر Instagram Bot", "Add products to start selling via Instagram Bot")}
            </p>
          </motion.div>
        ) : (
          <motion.div className="flex flex-col gap-2.5" variants={STAGGER} initial="hidden" animate="show">
            {products.map(p => (
              <motion.div key={p.id} variants={ITEM_VAR} className="glass-card overflow-hidden">
                <div className="px-5 py-4" style={rowBorder}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-sm font-bold truncate" style={{ color: c.text }}>
                          {lang === "tn" ? (p.nameAr || p.name) : p.name}
                        </p>
                        {p.stockOut && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                            style={{ background: c.tag, color: c.textSub }}>
                            {t("نفد المخزون", "Out of Stock")}
                          </span>
                        )}
                      </div>
                      {p.category && (
                        <p className="text-[10px] mb-1" style={{ color: c.textSub }}>{p.category}</p>
                      )}
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="text-xs font-bold tabular-nums" style={{ color: c.text }}>
                          {p.price.toFixed(2)} DT
                        </span>
                        {p.costPrice > 0 && (
                          <span className="text-[10px]" style={{ color: c.textMuted }}>
                            {t("التكلفة", "Cost")}: {p.costPrice.toFixed(2)} DT
                          </span>
                        )}
                        <span className="text-[10px]" style={{ color: c.textSub }}>
                          {t("المخزون", "Stock")}: {p.stock}
                        </span>
                        {p.totalSold > 0 && (
                          <span className="text-[10px]" style={{ color: c.textSub }}>
                            {t("مباع", "Sold")}: {p.totalSold}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Stock out toggle — monochromatic */}
                    <motion.button whileTap={{ scale: 0.9 }} onClick={() => handleToggleStock(p)}
                      style={{
                        width: 40, height: 22, borderRadius: 11,
                        background: p.stockOut
                          ? (c.isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)")
                          : (c.isDark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.18)"),
                        padding: 2, display: "flex", alignItems: "center", flexShrink: 0,
                      }}>
                      <motion.div animate={{ x: p.stockOut ? 0 : 18 }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        style={{
                          width: 16, height: 16, borderRadius: 8,
                          background: c.isDark ? (p.stockOut ? "rgba(255,255,255,0.35)" : "white") : (p.stockOut ? "rgba(0,0,0,0.25)" : "rgba(0,0,0,0.65)"),
                        }} />
                    </motion.button>
                  </div>
                </div>
                {/* Action row */}
                <div className="flex">
                  <motion.button whileTap={{ scale: 0.95 }} onClick={() => openEdit(p)}
                    className="flex-1 py-3 text-xs font-semibold"
                    style={{ color: c.textSub, borderRight: `1px solid ${c.isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)"}` }}>
                    {t("تعديل", "Edit")}
                  </motion.button>
                  <motion.button whileTap={{ scale: 0.95 }} onClick={() => setDeleteProdId(p.id)}
                    className="flex-1 py-3 text-xs font-semibold"
                    style={{ color: c.textMuted }}>
                    {t("حذف", "Delete")}
                  </motion.button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}

        {/* Bundle Rules accordion */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
          <motion.button whileTap={{ scale: 0.97 }} onClick={() => { setShowBundles(!showBundles); sounds.tap(); }}
            className="w-full glass-card px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: c.textSub }}>
                {t("قواعد الباقات والخصومات", "Bundle Rules & Discounts")}
              </p>
              <p className="text-sm font-semibold" style={{ color: c.text }}>
                {bundles.length > 0
                  ? `${bundles.length} ${t("قاعدة نشطة", "active rules")}`
                  : t("أضف خصومات تلقائية", "Add automatic discounts")}
              </p>
            </div>
            <span style={{ color: c.textSub, fontSize: 13 }}>{showBundles ? "↑" : "↓"}</span>
          </motion.button>
          <AnimatePresence>
            {showBundles && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }} className="glass-card mt-2 overflow-hidden">
                <div className="p-5 flex flex-col gap-4">
                  {bundles.map(b => (
                    <div key={b.id} className="flex items-center justify-between" style={rowBorder}>
                      <div className="pb-2">
                        <p className="text-sm font-semibold" style={{ color: c.text }}>
                          {lang === "tn" ? (b.labelAr || b.label) : b.label}
                        </p>
                        <p className="text-xs" style={{ color: c.textSub }}>
                          {t(`خصم ${b.discount}% عند شراء ${b.minQty} قطع أو أكثر`, `${b.discount}% off for ${b.minQty}+ items`)}
                        </p>
                      </div>
                      <motion.button whileTap={{ scale: 0.9 }} onClick={() => removeBundle(b.id)}
                        className="text-xs px-2 py-1 rounded-lg" style={{ color: c.textMuted, background: c.tag }}>
                        {t("حذف", "Remove")}
                      </motion.button>
                    </div>
                  ))}
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: c.textSub }}>
                    {t("إضافة قاعدة جديدة", "Add New Rule")}
                  </p>
                  <div className="flex flex-col gap-2">
                    <input placeholder={t("اسم الباقة (عربي)", "Bundle name (Arabic)")}
                      value={bundleForm.labelAr} onChange={e => setBundleForm(f => ({ ...f, labelAr: e.target.value }))}
                      style={inputStyle} />
                    <input placeholder={t("اسم الباقة (إنجليزي)", "Bundle name (English)")}
                      value={bundleForm.label} onChange={e => setBundleForm(f => ({ ...f, label: e.target.value }))}
                      style={inputStyle} />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الحد الأدنى للكمية", "Min Qty")}</label>
                        <input type="number" min={2} value={bundleForm.minQty}
                          onChange={e => setBundleForm(f => ({ ...f, minQty: parseInt(e.target.value) || 2 }))} style={inputStyle} />
                      </div>
                      <div>
                        <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("نسبة الخصم %", "Discount %")}</label>
                        <input type="number" min={1} max={90} value={bundleForm.discount}
                          onChange={e => setBundleForm(f => ({ ...f, discount: parseInt(e.target.value) || 0 }))} style={inputStyle} />
                      </div>
                    </div>
                    <motion.button whileTap={{ scale: 0.95 }} onClick={saveBundle}
                      className="w-full py-3 rounded-2xl text-sm font-bold"
                      style={{ background: c.btn, color: c.btnText }}>
                      {t("إضافة قاعدة", "Add Rule")}
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ═══════════════════════════════════════════════════
            ORDERS HUB
        ═══════════════════════════════════════════════════ */}

        {/* Divider */}
        <div className="pt-2" style={dividerStyle} />

        {/* Orders header */}
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>
              {t("مركز الطلبات", "Orders Hub")}
            </p>
            <h2 className="text-2xl font-bold" style={{ color: c.text, letterSpacing: "-0.025em" }}>
              {t("الطلبات", "Orders")}
            </h2>
          </div>
          <motion.button whileTap={{ scale: 0.93 }} onClick={() => { setShowAddOrder(true); sounds.tap(); }}
            className="px-4 py-2 rounded-2xl text-sm font-bold"
            style={{ background: c.btn, color: c.btnText, boxShadow: c.btnShadow }}>
            {t("+ طلب", "+ Order")}
          </motion.button>
        </motion.div>

        {/* Order tracker matrix */}
        <motion.div className="grid grid-cols-3 gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}>
          {[
            { l: t("قيد الانتظار", "Pending"),    v: ordStats.pending },
            { l: t("معالجة",       "Processing"), v: ordStats.processing },
            { l: t("تم التوصيل",  "Delivered"),  v: ordStats.delivered },
          ].map(s => (
            <div key={s.l} className="stat-card p-3">
              <p className="text-[8px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>{s.l}</p>
              <p className="text-xl font-bold tabular-nums" style={{ color: c.text }}>{s.v}</p>
            </div>
          ))}
        </motion.div>

        {/* Tab nav */}
        <div className="flex gap-1.5">
          {STATUS_TABS.map(tab => (
            <motion.button key={tab} whileTap={{ scale: 0.94 }} onClick={() => { setActiveTab(tab); sounds.tap(); }}
              className="flex-1 py-2.5 rounded-2xl text-[11px] font-bold transition-all"
              style={{
                background: activeTab === tab ? c.btn : c.tag,
                color:      activeTab === tab ? c.btnText : c.textSub,
              }}>
              {t(TAB_LABELS[tab][0], TAB_LABELS[tab][1])}
              {(ordStats as any)[tab] > 0 && activeTab !== tab && (
                <span className="ml-1 text-[9px] px-1.5 py-0.5 rounded-full"
                  style={{ background: c.isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.07)", color: c.textSub }}>
                  {(ordStats as any)[tab]}
                </span>
              )}
            </motion.button>
          ))}
        </div>

        {/* Order cards */}
        {ordLoading ? (
          <div className="flex flex-col gap-3">{[0, 1, 2].map(i => <div key={i} className="h-28 rounded-2xl skeleton-shine" />)}</div>
        ) : filtered.length === 0 ? (
          <motion.div className="glass-card p-12 flex flex-col items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className="text-3xl mb-3" style={{ filter: "grayscale(100%) brightness(1.2)" }}>🎟️</p>
            <p className="text-sm font-semibold mb-1" style={{ color: c.text }}>
              {t("لا توجد طلبات", "No orders")}
            </p>
            <p className="text-xs text-center" style={{ color: c.textMuted }}>
              {activeTab === "pending"
                ? t("ستظهر هنا الطلبات الجديدة من Instagram Bot", "New orders from Instagram Bot will appear here")
                : t("لا توجد طلبات في هذه المرحلة", "No orders at this stage")}
            </p>
          </motion.div>
        ) : (
          <motion.div className="flex flex-col gap-2.5" variants={STAGGER} initial="hidden" animate="show">
            {[...filtered].reverse().map(order => {
              const items = parseItems(order.items);
              return (
                <motion.div key={order.id} variants={ITEM_VAR}>
                  <motion.button whileTap={{ scale: 0.985 }} className="w-full text-start"
                    onClick={() => { setSelectedOrder(order); sounds.tap(); }}>
                    <div className="glass-card overflow-hidden">
                      <div className="px-5 py-4">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2 mb-0.5">
                              <p className="text-sm font-bold" style={{ color: c.text }}>{order.customerName}</p>
                              {order.source === "instagram_dm" && (
                                <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-full"
                                  style={{ background: c.tag, color: c.textSub }}>IG</span>
                              )}
                            </div>
                            <p className="text-xs" style={{ color: c.textSub }}>{order.customerPhone}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold tabular-nums" style={{ color: c.text }}>
                              {order.total.toFixed(2)} DT
                            </p>
                            <p className="text-[10px]" style={{ color: c.textSub }}>#{order.id}</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <p className="text-xs" style={{ color: c.textMuted }}>
                            {items.length} {t("منتج", "item")} — {order.governorate || order.shippingAddress.split(",")[0]}
                          </p>
                          <p className="text-[10px]" style={{ color: c.textMuted }}>{formatDate(order.createdAt, lang)}</p>
                        </div>
                      </div>
                      {STATUS_NEXT[order.status] && (
                        <motion.button whileTap={{ scale: 0.97 }} disabled={updating}
                          onClick={e => { e.stopPropagation(); handleStatusChange(order, STATUS_NEXT[order.status]!); }}
                          className="w-full py-3 text-xs font-bold"
                          style={{ borderTop: `1px solid ${c.isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)"}`, color: c.textSub }}>
                          {t(STATUS_NEXT_LABEL[order.status][0], STATUS_NEXT_LABEL[order.status][1])} →
                        </motion.button>
                      )}
                    </div>
                  </motion.button>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

      {/* ════════════════════════════════════════
          SHEETS — Add / Edit Product
      ════════════════════════════════════════ */}
      <AnimatePresence>
        {showAdd && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40" style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
              onClick={() => setShowAdd(false)} />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 40 }}
              className="fixed bottom-0 left-0 right-0 z-50 flex justify-center">
              <div className="w-full max-w-[430px] rounded-t-[28px] overflow-hidden"
                style={{ background: c.card, backdropFilter: "blur(40px)", border: `1px solid ${c.cardBorder}`, maxHeight: "90dvh", overflowY: "auto" }}>
                <div className="flex justify-center pt-4 pb-2">
                  <div className="w-10 h-1 rounded-full" style={{ background: c.isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.12)" }} />
                </div>
                <form onSubmit={handleSaveProd} className="px-5 pb-8 flex flex-col gap-3" dir={isRTL ? "rtl" : "ltr"}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>
                    {editId ? t("تعديل المنتج", "Edit Product") : t("منتج جديد", "New Product")}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الاسم (عربي) *", "Name (Arabic) *")}</label>
                      <input value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))}
                        placeholder={t("تيشيرت أوفرسايز", "Oversized T-shirt")} style={inputStyle} dir="rtl" />
                    </div>
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الاسم (إنجليزي) *", "Name (English) *")}</label>
                      <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                        placeholder="Oversized T-shirt" style={inputStyle} />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الوصف", "Description")}</label>
                    <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                      placeholder={t("وصف المنتج...", "Product description...")} rows={2}
                      style={{ ...inputStyle, resize: "none" }} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("سعر البيع (DT) *", "Sell Price (DT) *")}</label>
                      <input type="number" step="0.01" min="0" value={form.price}
                        onChange={e => setForm(f => ({ ...f, price: parseFloat(e.target.value) || 0 }))} style={inputStyle} />
                    </div>
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("سعر التكلفة (DT)", "Cost Price (DT)")}</label>
                      <input type="number" step="0.01" min="0" value={form.costPrice}
                        onChange={e => setForm(f => ({ ...f, costPrice: parseFloat(e.target.value) || 0 }))} style={inputStyle} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الكمية في المخزون", "Stock Quantity")}</label>
                      <input type="number" min="0" value={form.stock}
                        onChange={e => setForm(f => ({ ...f, stock: parseInt(e.target.value) || 0 }))} style={inputStyle} />
                    </div>
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("رسوم الشحن (DT)", "Shipping Fee (DT)")}</label>
                      <input type="number" step="0.5" min="0" value={form.shippingFee}
                        onChange={e => setForm(f => ({ ...f, shippingFee: parseFloat(e.target.value) || 0 }))} style={inputStyle} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الفئة", "Category")}</label>
                      <input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                        placeholder={t("ملابس، إكسسوارات...", "Clothing, Accessories...")} style={inputStyle} />
                    </div>
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("SKU / رمز المنتج", "SKU / Code")}</label>
                      <input value={form.sku} onChange={e => setForm(f => ({ ...f, sku: e.target.value }))}
                        placeholder="TSH-001" style={inputStyle} />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("المقاسات / الألوان / الخيارات", "Sizes / Colors / Variants")}</label>
                    <input value={form.variants} onChange={e => setForm(f => ({ ...f, variants: e.target.value }))}
                      placeholder={t("S, M, L, XL — أسود، أبيض، رمادي", "S, M, L, XL — Black, White, Gray")} style={inputStyle} />
                  </div>
                  {/* Stock out toggle */}
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-sm font-medium" style={{ color: c.text }}>{t("إيقاف البيع", "Pause Sales")}</p>
                      <p className="text-[10px]" style={{ color: c.textSub }}>{t("يوقف الـ Bot عن البيع لهذا المنتج", "Stops the Bot from selling this product")}</p>
                    </div>
                    <motion.button type="button" whileTap={{ scale: 0.9 }}
                      onClick={() => setForm(f => ({ ...f, stockOut: !f.stockOut }))}
                      style={{
                        width: 44, height: 24, borderRadius: 12, padding: 2,
                        background: form.stockOut
                          ? (c.isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)")
                          : (c.isDark ? "rgba(255,255,255,0.24)" : "rgba(0,0,0,0.20)"),
                        display: "flex", alignItems: "center",
                      }}>
                      <motion.div animate={{ x: form.stockOut ? 0 : 20 }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        style={{
                          width: 18, height: 18, borderRadius: 9,
                          background: c.isDark ? (form.stockOut ? "rgba(255,255,255,0.4)" : "white") : (form.stockOut ? "rgba(0,0,0,0.3)" : "rgba(0,0,0,0.7)"),
                        }} />
                    </motion.button>
                  </div>
                  {/* Margin preview */}
                  {form.price > 0 && form.costPrice > 0 && (
                    <div className="rounded-xl px-4 py-3"
                      style={{ background: c.isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.025)", border: `1px solid ${c.cardBorder}` }}>
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>
                        {t("هامش الربح المتوقع", "Expected Margin")}
                      </p>
                      <p className="text-sm font-bold" style={{ color: c.text }}>
                        {(((form.price - form.costPrice) / form.price) * 100).toFixed(1)}% — {(form.price - form.costPrice - form.shippingFee).toFixed(2)} DT {t("صافي", "net")}
                      </p>
                    </div>
                  )}
                  {saveError && <p className="text-xs font-medium text-center py-1" style={{ color: c.textMuted }}>{saveError}</p>}
                  <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={saving}
                    className="w-full py-4 rounded-2xl text-sm font-bold mt-1"
                    style={{ background: saving ? c.btnMuted : c.btn, color: saving ? c.textSub : c.btnText, boxShadow: saving ? "none" : c.btnShadow }}>
                    {saving ? t("جاري الحفظ...", "Saving...") : editId ? t("حفظ التعديلات", "Save Changes") : t("إضافة المنتج", "Add Product")}
                  </motion.button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════
          SHEET — Order Detail
      ════════════════════════════════════════ */}
      <AnimatePresence>
        {selectedOrder && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40" style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
              onClick={() => setSelectedOrder(null)} />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 40 }}
              className="fixed bottom-0 left-0 right-0 z-50 flex justify-center">
              <div className="w-full max-w-[430px] rounded-t-[28px] overflow-hidden"
                style={{ background: c.card, backdropFilter: "blur(40px)", border: `1px solid ${c.cardBorder}`, maxHeight: "88dvh", overflowY: "auto" }}>
                <div className="flex justify-center pt-4 pb-2">
                  <div className="w-10 h-1 rounded-full" style={{ background: c.isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.12)" }} />
                </div>
                <div className="px-5 pb-8 flex flex-col gap-4" dir={isRTL ? "rtl" : "ltr"}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: c.textSub }}>#{selectedOrder.id}</p>
                      <p className="text-lg font-bold" style={{ color: c.text }}>{selectedOrder.customerName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px]" style={{ color: c.textSub }}>
                        {t(TAB_LABELS[selectedOrder.status][0], TAB_LABELS[selectedOrder.status][1])}
                      </p>
                      <p className="text-xl font-bold tabular-nums" style={{ color: c.text }}>{selectedOrder.total.toFixed(2)} DT</p>
                    </div>
                  </div>
                  {/* Customer info */}
                  <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${c.cardBorder}` }}>
                    {[
                      { l: t("الهاتف", "Phone"),       v: selectedOrder.customerPhone },
                      { l: t("العنوان", "Address"),     v: selectedOrder.shippingAddress },
                      { l: t("الولاية", "Governorate"), v: selectedOrder.governorate },
                      { l: t("المصدر", "Source"),       v: selectedOrder.source === "instagram_dm" ? "Instagram DM" : t("يدوي", "Manual") },
                    ].filter(r => r.v).map((row, i, arr) => (
                      <div key={row.l} className="px-4 py-3 flex justify-between" style={i < arr.length - 1 ? rowBorder : {}}>
                        <span className="text-xs" style={{ color: c.textSub }}>{row.l}</span>
                        <span className="text-xs font-medium" style={{ color: c.text }}>{row.v}</span>
                      </div>
                    ))}
                  </div>
                  {/* Items */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: c.textSub }}>{t("المنتجات", "Items")}</p>
                    <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${c.cardBorder}` }}>
                      {parseItems(selectedOrder.items).map((item, i, arr) => (
                        <div key={i} className="px-4 py-3 flex items-center justify-between" style={i < arr.length - 1 ? rowBorder : {}}>
                          <div>
                            <p className="text-sm font-medium" style={{ color: c.text }}>
                              {lang === "tn" ? (item.nameAr || item.name) : item.name}
                            </p>
                            {item.variant && <p className="text-[10px]" style={{ color: c.textSub }}>{item.variant}</p>}
                          </div>
                          <div className="text-right">
                            <p className="text-xs font-bold tabular-nums" style={{ color: c.text }}>{(item.price * item.qty).toFixed(2)} DT</p>
                            <p className="text-[10px]" style={{ color: c.textSub }}>×{item.qty}</p>
                          </div>
                        </div>
                      ))}
                      <div className="px-4 py-3 flex justify-between" style={rowBorder}>
                        <span className="text-xs" style={{ color: c.textSub }}>{t("الشحن", "Shipping")}</span>
                        <span className="text-xs font-medium" style={{ color: c.text }}>{selectedOrder.shippingFee.toFixed(2)} DT</span>
                      </div>
                      <div className="px-4 py-3 flex justify-between">
                        <span className="text-sm font-bold" style={{ color: c.text }}>{t("المجموع", "Total")}</span>
                        <span className="text-sm font-bold tabular-nums" style={{ color: c.text }}>{selectedOrder.total.toFixed(2)} DT</span>
                      </div>
                    </div>
                  </div>
                  {selectedOrder.notes && (
                    <div className="rounded-2xl px-4 py-3" style={{ background: c.tag, border: `1px solid ${c.cardBorder}` }}>
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>{t("ملاحظات", "Notes")}</p>
                      <p className="text-xs" style={{ color: c.text }}>{selectedOrder.notes}</p>
                    </div>
                  )}
                  {/* Actions */}
                  <div className="flex flex-col gap-2">
                    {STATUS_NEXT[selectedOrder.status] && (
                      <motion.button whileTap={{ scale: 0.97 }} disabled={updating}
                        onClick={() => handleStatusChange(selectedOrder, STATUS_NEXT[selectedOrder.status]!)}
                        className="w-full py-4 rounded-2xl text-sm font-bold"
                        style={{ background: c.btn, color: c.btnText, boxShadow: c.btnShadow }}>
                        {t(STATUS_NEXT_LABEL[selectedOrder.status][0], STATUS_NEXT_LABEL[selectedOrder.status][1])}
                      </motion.button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <motion.button whileTap={{ scale: 0.95 }}
                        onClick={() => { setDeleteOrdId(selectedOrder.id); setSelectedOrder(null); }}
                        className="py-3 rounded-2xl text-sm font-medium"
                        style={{ background: c.tag, color: c.textMuted }}>
                        {t("حذف الطلب", "Delete Order")}
                      </motion.button>
                      <motion.button whileTap={{ scale: 0.95 }} onClick={() => setSelectedOrder(null)}
                        className="py-3 rounded-2xl text-sm font-medium"
                        style={{ background: c.tag, color: c.textSub }}>
                        {t("إغلاق", "Close")}
                      </motion.button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════
          SHEET — Add Order
      ════════════════════════════════════════ */}
      <AnimatePresence>
        {showAddOrder && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40" style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
              onClick={() => setShowAddOrder(false)} />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 40 }}
              className="fixed bottom-0 left-0 right-0 z-50 flex justify-center">
              <div className="w-full max-w-[430px] rounded-t-[28px] overflow-hidden"
                style={{ background: c.card, backdropFilter: "blur(40px)", border: `1px solid ${c.cardBorder}`, maxHeight: "92dvh", overflowY: "auto" }}>
                <div className="flex justify-center pt-4 pb-2">
                  <div className="w-10 h-1 rounded-full" style={{ background: c.isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.12)" }} />
                </div>
                <form onSubmit={handleSaveOrder} className="px-5 pb-8 flex flex-col gap-3" dir={isRTL ? "rtl" : "ltr"}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: c.textSub }}>
                    {t("طلب جديد", "New Order")}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("اسم العميل *", "Customer Name *")}</label>
                      <input value={newOrder.customerName}
                        onChange={e => setNewOrder(n => ({ ...n, customerName: e.target.value }))}
                        placeholder={t("محمد بن علي", "Mohammed Ben Ali")} style={inputStyle} />
                    </div>
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("رقم الهاتف *", "Phone *")}</label>
                      <input value={newOrder.customerPhone}
                        onChange={e => setNewOrder(n => ({ ...n, customerPhone: e.target.value }))}
                        placeholder="+216 XX XXX XXX" style={inputStyle} dir="ltr" />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("العنوان *", "Address *")}</label>
                    <input value={newOrder.shippingAddress}
                      onChange={e => setNewOrder(n => ({ ...n, shippingAddress: e.target.value }))}
                      placeholder={t("شارع، حي، مدينة", "Street, neighborhood, city")} style={inputStyle} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("الولاية", "Governorate")}</label>
                      <select value={newOrder.governorate}
                        onChange={e => setNewOrder(n => ({ ...n, governorate: e.target.value }))}
                        style={{ ...inputStyle }}>
                        <option value="">{t("اختر الولاية", "Select")}</option>
                        {GOVERNORATES_TN.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("رسوم الشحن", "Shipping Fee")}</label>
                      <input type="number" step="0.5" min="0" value={newOrder.shippingFee}
                        onChange={e => setNewOrder(n => ({ ...n, shippingFee: parseFloat(e.target.value) || 0 }))} style={inputStyle} />
                    </div>
                  </div>
                  {/* Items */}
                  <p className="text-[10px] font-bold uppercase tracking-widest mt-1" style={{ color: c.textSub }}>
                    {t("المنتجات", "Items")}
                  </p>
                  {newOrder.items.map((item, i) => (
                    <div key={i} className="rounded-2xl p-3 flex flex-col gap-2"
                      style={{ background: c.tag, border: `1px solid ${c.cardBorder}` }}>
                      <div className="grid grid-cols-2 gap-2">
                        <input placeholder={t("اسم المنتج", "Product name")} value={item.nameAr}
                          onChange={e => updateItem(i, "nameAr", e.target.value)} style={inputStyle} dir="rtl" />
                        <input placeholder="Product name" value={item.name}
                          onChange={e => updateItem(i, "name", e.target.value)} style={inputStyle} />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input placeholder={t("السعر", "Price")} type="number" step="0.01" min="0" value={item.price || ""}
                          onChange={e => updateItem(i, "price", parseFloat(e.target.value) || 0)} style={inputStyle} />
                        <input placeholder={t("الكمية", "Qty")} type="number" min="1" value={item.qty || ""}
                          onChange={e => updateItem(i, "qty", parseInt(e.target.value) || 1)} style={inputStyle} />
                        <input placeholder={t("المقاس/اللون", "Size/Color")} value={item.variant}
                          onChange={e => updateItem(i, "variant", e.target.value)} style={inputStyle} />
                      </div>
                      {newOrder.items.length > 1 && (
                        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => removeItem(i)}
                          className="text-xs py-1" style={{ color: c.textMuted }}>
                          {t("حذف", "Remove")}
                        </motion.button>
                      )}
                    </div>
                  ))}
                  <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={addItem}
                    className="py-2 rounded-xl text-xs font-semibold" style={{ background: c.tag, color: c.textSub }}>
                    {t("+ إضافة منتج", "+ Add Item")}
                  </motion.button>
                  <div>
                    <label className="text-[10px] mb-1 block" style={{ color: c.textSub }}>{t("ملاحظات", "Notes")}</label>
                    <textarea value={newOrder.notes} onChange={e => setNewOrder(n => ({ ...n, notes: e.target.value }))}
                      placeholder={t("ملاحظات إضافية...", "Additional notes...")} rows={2}
                      style={{ ...inputStyle, resize: "none" }} />
                  </div>
                  {/* Total preview */}
                  <div className="rounded-xl px-4 py-3" style={{ background: c.tag }}>
                    <div className="flex justify-between">
                      <span className="text-xs" style={{ color: c.textSub }}>{t("المجموع + الشحن", "Subtotal + Shipping")}</span>
                      <span className="text-sm font-bold tabular-nums" style={{ color: c.text }}>
                        {(newOrder.items.reduce((s, it) => s + it.price * it.qty, 0) + newOrder.shippingFee).toFixed(2)} DT
                      </span>
                    </div>
                  </div>
                  {ordSaveError && <p className="text-xs text-center" style={{ color: c.textMuted }}>{ordSaveError}</p>}
                  <motion.button type="submit" whileTap={{ scale: 0.97 }} disabled={ordSaving}
                    className="w-full py-4 rounded-2xl text-sm font-bold"
                    style={{ background: ordSaving ? c.btnMuted : c.btn, color: ordSaving ? c.textSub : c.btnText }}>
                    {ordSaving ? t("جاري الحفظ...", "Saving...") : t("إنشاء الطلب", "Create Order")}
                  </motion.button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════
          CONFIRM — Delete Product
      ════════════════════════════════════════ */}
      <AnimatePresence>
        {deleteProdId !== null && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40" style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
              onClick={() => setDeleteProdId(null)} />
            <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}
              className="fixed inset-x-5 z-50 rounded-3xl p-6 flex flex-col gap-4"
              style={{ top: "50%", transform: "translateY(-50%)", background: c.card, border: `1px solid ${c.cardBorder}` }}>
              <p className="text-base font-bold text-center" style={{ color: c.text }}>{t("حذف المنتج؟", "Delete product?")}</p>
              <p className="text-sm text-center" style={{ color: c.textSub }}>{t("هذا الإجراء لا يمكن التراجع عنه", "This action cannot be undone")}</p>
              <div className="grid grid-cols-2 gap-3">
                <motion.button whileTap={{ scale: 0.95 }} onClick={() => setDeleteProdId(null)}
                  className="py-3 rounded-2xl text-sm font-semibold" style={{ background: c.tag, color: c.textSub }}>
                  {t("إلغاء", "Cancel")}
                </motion.button>
                <motion.button whileTap={{ scale: 0.95 }} onClick={handleDeleteProd} disabled={deletingProd}
                  className="py-3 rounded-2xl text-sm font-bold"
                  style={{ background: c.isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)", color: c.text }}>
                  {deletingProd ? t("جاري الحذف...", "Deleting...") : t("حذف", "Delete")}
                </motion.button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════
          CONFIRM — Delete Order
      ════════════════════════════════════════ */}
      <AnimatePresence>
        {deleteOrdId !== null && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40" style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
              onClick={() => setDeleteOrdId(null)} />
            <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}
              className="fixed inset-x-5 z-50 rounded-3xl p-6 flex flex-col gap-4"
              style={{ top: "50%", transform: "translateY(-50%)", background: c.card, border: `1px solid ${c.cardBorder}` }}>
              <p className="text-base font-bold text-center" style={{ color: c.text }}>{t("حذف الطلب؟", "Delete order?")}</p>
              <div className="grid grid-cols-2 gap-3">
                <motion.button whileTap={{ scale: 0.95 }} onClick={() => setDeleteOrdId(null)}
                  className="py-3 rounded-2xl text-sm font-semibold" style={{ background: c.tag, color: c.textSub }}>
                  {t("إلغاء", "Cancel")}
                </motion.button>
                <motion.button whileTap={{ scale: 0.95 }} onClick={handleDeleteOrd} disabled={deletingOrd}
                  className="py-3 rounded-2xl text-sm font-bold"
                  style={{ background: c.isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)", color: c.text }}>
                  {deletingOrd ? t("جاري...", "...") : t("حذف", "Delete")}
                </motion.button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </Layout>
  );
}
