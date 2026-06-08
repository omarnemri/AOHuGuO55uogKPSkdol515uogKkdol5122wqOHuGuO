import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

const SHIPPING_FEE = 8;

const TN_GOVERNORATES = [
  "تونس العاصمة","أريانة","بن عروس","منوبة","زغوان","بنزرت","نابل",
  "سوسة","المنستير","المهدية","صفاقس","قابس","مدنين","تطاوين","قفصة",
  "توزر","قبلي","سيدي بوزيد","سليانة","الكاف","جندوبة","باجة",
];

type BotSession = {
  userId: number;
  senderId: string;
  stage: "greeting" | "inquiry" | "collecting_name" | "collecting_phone" | "collecting_address" | "confirm" | "done";
  cart: { productId: number; name: string; nameAr: string; qty: number; price: number }[];
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerGov?: string;
  lastInteraction: number;
};

const sessions: Map<string, BotSession> = new Map();

function getSession(userId: number, senderId: string): BotSession {
  const key = `${userId}:${senderId}`;
  const existing = sessions.get(key);
  if (existing && Date.now() - existing.lastInteraction < 30 * 60 * 1000) {
    existing.lastInteraction = Date.now();
    return existing;
  }
  const newSession: BotSession = { userId, senderId, stage: "greeting", cart: [], lastInteraction: Date.now() };
  sessions.set(key, newSession);
  return newSession;
}

function cartTotal(cart: BotSession["cart"]): number {
  return cart.reduce((s, i) => s + i.price * i.qty, 0) + SHIPPING_FEE;
}

function buildOrderSummary(session: BotSession, lang = "tn"): string {
  const items = session.cart.map(i => `${i.qty}× ${lang === "tn" ? i.nameAr : i.name} (${(i.price * i.qty).toFixed(2)} TND)`).join("\n");
  const subtotal = session.cart.reduce((s, i) => s + i.price * i.qty, 0);
  if (lang === "tn") {
    return `ملخص طلبك:\n${items}\nتوصيل: ${SHIPPING_FEE} TND\nالمجموع الكلي: ${(subtotal + SHIPPING_FEE).toFixed(2)} TND`;
  }
  return `Order Summary:\n${items}\nDelivery: ${SHIPPING_FEE} TND\nTotal: ${(subtotal + SHIPPING_FEE).toFixed(2)} TND`;
}

async function findProduct(userId: number, text: string) {
  const products = await db.select().from(productsTable).where(eq(productsTable.userId, userId));
  const lower = text.toLowerCase();
  return products.find(p =>
    lower.includes(p.name.toLowerCase()) ||
    lower.includes(p.nameAr.toLowerCase()) ||
    (p.variants && lower.includes(p.variants.toLowerCase())) ||
    (p.sku && lower.includes(p.sku.toLowerCase()))
  );
}

function buildBotReply(session: BotSession, text: string, products: typeof productsTable.$inferSelect[]): string {
  const lower = text.toLowerCase().trim();
  const isConfirm = /\b(ok|confirm|yes|bahi|ah|confirm|oui|نعم|باهي|آه|أكيد|موافق|تأكيد)\b/i.test(lower);
  const isCancel = /\b(cancel|no|la|لا|إلغاء)\b/i.test(lower);

  if (session.stage === "greeting" || session.stage === "inquiry") {
    const matchedProduct = products.find(p =>
      lower.includes(p.name.toLowerCase()) ||
      lower.includes(p.nameAr) ||
      (p.variants && lower.includes(p.variants.toLowerCase()))
    );

    if (matchedProduct) {
      if (matchedProduct.stockOut || matchedProduct.stock === 0) {
        return `عذراً، ${matchedProduct.nameAr || matchedProduct.name} ما متاحش دابا. عندنا ريستوك قريباً! تنجم تسألني عن منتج آخر.`;
      }
      const inCart = session.cart.find(i => i.productId === matchedProduct.id);
      if (!inCart) {
        session.cart.push({ productId: matchedProduct.id, name: matchedProduct.name, nameAr: matchedProduct.nameAr || matchedProduct.name, qty: 1, price: matchedProduct.price });
      }
      session.stage = "inquiry";
      return `${matchedProduct.nameAr || matchedProduct.name} متاح! السعر: ${matchedProduct.price.toFixed(2)} TND (${matchedProduct.stock} قطعة كي تبقات). تحب تزيد في السلة أو تأكد الطلب مباشرة؟`;
    }

    if (lower.includes("قائمة") || lower.includes("منتجات") || lower.includes("شنو عندك") || lower.includes("products") || lower.includes("list")) {
      const available = products.filter(p => !p.stockOut && p.stock > 0);
      if (available.length === 0) return "ما عندناش منتجات متاحة دابا. ريستوك قريباً!";
      const list = available.map(p => `• ${p.nameAr || p.name} — ${p.price.toFixed(2)} TND`).join("\n");
      return `هاك منتجاتنا المتاحة:\n${list}\n\nعلاش تطلب؟`;
    }

    if (session.cart.length > 0) {
      if (lower.includes("طلب") || lower.includes("اشتري") || lower.includes("confirm") || isConfirm) {
        session.stage = "collecting_name";
        return `${buildOrderSummary(session)}\n\nباهي، نكملوا! عطيني كاملك (الاسم الأول والأخير).`;
      }
    }

    return `مرحباً! أنا مساعدك الآلي. قولي شنو تحب تطلب وانجم نعاونك. اكتب اسم المنتج أو "قائمة المنتجات" لتشوف كل ما عندنا.`;
  }

  if (session.stage === "collecting_name") {
    if (text.trim().length < 3) return "عطيني اسمك الكامل (الأول والأخير) باش نكمل الطلب.";
    session.customerName = text.trim();
    session.stage = "collecting_phone";
    return `شكراً ${session.customerName}! دابا عطيني رقم هاتفك الفعّال.`;
  }

  if (session.stage === "collecting_phone") {
    const phoneClean = text.replace(/\s/g, "");
    if (phoneClean.length < 8) return "رقم الهاتف يلزمه 8 أرقام على الأقل. حاول مرة أخرى.";
    session.customerPhone = text.trim();
    session.stage = "collecting_address";
    const govList = TN_GOVERNORATES.slice(0, 8).join(" · ");
    return `ممتاز! دابا عطيني عنوانك التفصيلي والولاية.\nمثال: شارع الحبيب بورقيبة، تونس العاصمة\n\nالولايات: ${govList}...`;
  }

  if (session.stage === "collecting_address") {
    if (text.trim().length < 5) return "عطيني العنوان الكامل والولاية باش نوصلك.";
    const gov = TN_GOVERNORATES.find(g => text.includes(g));
    session.customerAddress = text.trim();
    session.customerGov = gov ?? "تونس العاصمة";
    session.stage = "confirm";
    return `${buildOrderSummary(session)}\n\nالاسم: ${session.customerName}\nالهاتف: ${session.customerPhone}\nالعنوان: ${session.customerAddress}\n\nأكيد تأكد الطلب؟ اكتب "نعم" أو "باهي" للتأكيد.`;
  }

  if (session.stage === "confirm") {
    if (isConfirm) {
      session.stage = "done";
      return `تم تأكيد طلبك! شكراً ${session.customerName}. سنتواصل معك قريباً لتأكيد موعد التوصيل. خدمة ممتازة معك دايماً!`;
    }
    if (isCancel) {
      sessions.delete(`${session.userId}:${session.senderId}`);
      return "طلبك ألغي. إذا بديت تطلب مرة أخرى، أنا هنا!";
    }
    return "اكتب 'نعم' أو 'باهي' للتأكيد، أو 'لا' للإلغاء.";
  }

  if (session.stage === "done") {
    session.stage = "greeting";
    session.cart = [];
    return "مرحباً من جديد! شنو تحب تطلب هذه المرة؟";
  }

  return "أنا مساعدك الآلي. قولي شنو تحب تطلب!";
}

router.get("/webhook/instagram", (req, res): void => {
  const { "hub.mode": mode, "hub.challenge": challenge, "hub.verify_token": token } = req.query as Record<string, string>;
  const VERIFY_TOKEN = process.env.INSTAGRAM_VERIFY_TOKEN ?? "velora_webhook_token_2026";
  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("[Webhook] Instagram verification OK");
    res.send(challenge);
  } else {
    res.status(403).json({ error: "Forbidden" });
  }
});

router.post("/webhook/instagram", async (req, res): Promise<void> => {
  const body = req.body ?? {};
  res.sendStatus(200);

  try {
    const userId: number | undefined = (req as any)._webhookUserId ?? body._userId;
    if (!userId) { console.warn("[Webhook] No userId in request"); return; }

    const entry = body.entry?.[0];
    const messaging = entry?.messaging?.[0] ?? body.messaging?.[0];
    if (!messaging) return;

    const senderId: string = messaging.sender?.id ?? "unknown";
    const messageText: string = messaging.message?.text ?? body.message_text ?? "";
    if (!messageText.trim()) return;

    console.log(`[Webhook] DM from ${senderId}: "${messageText}"`);

    const products = await db.select().from(productsTable).where(eq(productsTable.userId, userId));
    const session = getSession(userId, senderId);
    const reply = buildBotReply(session, messageText, products);

    if (session.stage === "done" && session.cart.length > 0) {
      const orderPayload = {
        id: Date.now(),
        customerName: session.customerName ?? "مجهول",
        phone: session.customerPhone ?? "",
        address: session.customerAddress ?? "",
        governorate: session.customerGov ?? "تونس العاصمة",
        items: session.cart.map(i => ({
          name: i.name, nameAr: i.nameAr, variant: "", qty: i.qty, price: i.price,
        })),
        shippingFee: SHIPPING_FEE,
        status: "pending" as const,
        aiConfirmed: true,
        createdAt: new Date().toISOString(),
        source: "instagram",
      };

      for (const item of session.cart) {
        const product = products.find(p => p.id === item.productId);
        if (product && product.stock >= item.qty) {
          await db.update(productsTable)
            .set({
              stock: product.stock - item.qty,
              totalSold: product.totalSold + item.qty,
              updatedAt: new Date(),
            })
            .where(eq(productsTable.id, item.productId));
        }
      }

      console.log("[Webhook] Order created:", JSON.stringify(orderPayload));
    }

    console.log(`[Webhook] Bot reply to ${senderId}: "${reply}"`);
  } catch (err) {
    console.error("[Webhook] Error:", err);
  }
});

router.post("/webhook/simulate-dm", async (req, res): Promise<void> => {
  const session = req.session as any;
  const userId: number = session?.userId;
  if (!userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { senderId, messageText } = req.body ?? {};
  if (!messageText || typeof messageText !== "string") { res.status(400).json({ error: "messageText required" }); return; }
  const sid = senderId ?? "sim_" + userId;

  const products = await db.select().from(productsTable).where(eq(productsTable.userId, userId));
  const botSession = getSession(userId, sid);
  const reply = buildBotReply(botSession, messageText, products);

  let orderCreated = null;
  if (botSession.stage === "done" && botSession.cart.length > 0) {
    orderCreated = {
      id: Date.now(),
      customerName: botSession.customerName ?? "مجهول",
      phone: botSession.customerPhone ?? "",
      address: botSession.customerAddress ?? "",
      governorate: botSession.customerGov ?? "تونس العاصمة",
      items: botSession.cart.map(i => ({ name: i.name, nameAr: i.nameAr, variant: "", qty: i.qty, price: i.price })),
      shippingFee: SHIPPING_FEE,
      status: "pending",
      aiConfirmed: true,
      createdAt: new Date().toISOString(),
      source: "instagram",
    };
    for (const item of botSession.cart) {
      const product = products.find(p => p.id === item.productId);
      if (product && product.stock >= item.qty) {
        await db.update(productsTable)
          .set({ stock: product.stock - item.qty, totalSold: product.totalSold + item.qty, updatedAt: new Date() })
          .where(eq(productsTable.id, item.productId));
      }
    }
  }

  res.json({ reply, stage: botSession.stage, cart: botSession.cart, orderCreated });
});

export default router;
