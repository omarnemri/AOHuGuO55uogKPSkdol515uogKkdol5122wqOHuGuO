import { Router, type IRouter } from "express";
import Stripe from "stripe";
import crypto from "crypto";
import { db, paymentsTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { sendSubscriptionActivated } from "../lib/email";

const router: IRouter = Router();

function getAppUrl(req: any): string {
  const proto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() ?? req.protocol ?? "https";
  const host = req.headers["x-forwarded-host"] ?? req.headers.host;
  return `${proto}://${host}`;
}

const PLAN_DATA: Record<string, { days: number; amountUsd: string; amountTndMillimes: number; description: string }> = {
  "1mo": { days: 30,  amountUsd: "1.99", amountTndMillimes: 6170,  description: "Velora 1 Month Subscription" },
  "3mo": { days: 90,  amountUsd: "4.99", amountTndMillimes: 15470, description: "Velora 3 Month Subscription" },
  "6mo": { days: 180, amountUsd: "9.99", amountTndMillimes: 30970, description: "Velora 6 Month Subscription" },
};

async function activateSubscription(userId: number, durationDays: number, paymentId: number) {
  const now = new Date();
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + durationDays);
  await db.update(usersTable)
    .set({ subscriptionStatus: "active", subscriptionExpiresAt: expiresAt, subNotifiedExpiringSoon: null, subNotifiedExpired: null })
    .where(eq(usersTable.id, userId));
  await db.update(paymentsTable)
    .set({ status: "completed", completedAt: now })
    .where(eq(paymentsTable.id, paymentId));
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (user?.email) {
    sendSubscriptionActivated(user.email, user.username, expiresAt, durationDays).catch(console.error);
  }
  console.log(`[Payments] User ${userId} activated for ${durationDays} days via payment ${paymentId}`);
  return expiresAt;
}

function requireUser(req: any, res: any): number | null {
  const session = req.session as any;
  if (!session?.userId) { res.status(401).json({ error: "Not authenticated" }); return null; }
  return session.userId;
}

/* ── GENERIC STATUS ── */
router.get("/payments/status/:id", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const paymentId = parseInt(req.params.id, 10);
  if (isNaN(paymentId)) { res.status(400).json({ error: "Invalid payment ID" }); return; }
  const [p] = await db.select().from(paymentsTable)
    .where(and(eq(paymentsTable.id, paymentId), eq(paymentsTable.userId, userId)));
  if (!p) { res.status(404).json({ error: "Payment not found" }); return; }
  res.json({ id: p.id, provider: p.provider, status: p.status, planId: p.planId, durationDays: p.durationDays, amountUsd: p.amountUsd, completedAt: p.completedAt?.toISOString() ?? null });
});

/* ─────────────── STRIPE ─────────────── */
router.post("/payments/stripe/create", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const { planId } = req.body ?? {};
  const plan = PLAN_DATA[planId];
  if (!plan) { res.status(400).json({ error: "Invalid plan" }); return; }
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) { res.status(503).json({ error: "Stripe not configured" }); return; }

  const idempotencyKey = `stripe-${userId}-${planId}-${Date.now()}`;
  const [payment] = await db.insert(paymentsTable).values({
    userId, provider: "stripe", idempotencyKey, planId,
    durationDays: plan.days, amountUsd: plan.amountUsd, currency: "USD",
    status: "pending", expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  }).returning();

  try {
    const stripe = new Stripe(stripeKey);
    const appUrl = getAppUrl(req);
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [{ price_data: { currency: "usd", product_data: { name: plan.description }, unit_amount: Math.round(parseFloat(plan.amountUsd) * 100) }, quantity: 1 }],
      mode: "payment",
      success_url: `${appUrl}/payment/result?provider=stripe&payment_id=${payment!.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/settings?cancelled=1`,
      metadata: { payment_id: String(payment!.id), user_id: String(userId), plan_id: planId },
    });
    await db.update(paymentsTable).set({ externalId: session.id }).where(eq(paymentsTable.id, payment!.id));
    res.json({ url: session.url, paymentId: payment!.id });
  } catch (err: any) {
    await db.update(paymentsTable).set({ status: "failed" }).where(eq(paymentsTable.id, payment!.id));
    console.error("[Stripe] Create error:", err.message);
    res.status(500).json({ error: "Stripe error: " + err.message });
  }
});

router.post("/payments/webhooks/stripe", async (req, res): Promise<void> => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const sig = req.headers["stripe-signature"] as string;
  if (!webhookSecret || !stripeKey || !sig) { res.status(400).json({ error: "Stripe webhook not configured" }); return; }

  let event: Stripe.Event;
  try {
    const stripe = new Stripe(stripeKey);
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err: any) {
    console.error("[Stripe Webhook] Verification failed:", err.message);
    res.status(400).json({ error: "Webhook verification failed" }); return;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const paymentId = parseInt(session.metadata?.payment_id ?? "0", 10);
    if (paymentId) {
      const [p] = await db.select().from(paymentsTable).where(and(eq(paymentsTable.id, paymentId), eq(paymentsTable.status, "pending")));
      if (p) {
        await db.update(paymentsTable).set({ webhookVerified: true, externalId: session.id }).where(eq(paymentsTable.id, paymentId));
        await activateSubscription(p.userId, p.durationDays, paymentId);
        console.log(`[Stripe Webhook] Payment ${paymentId} verified and activated`);
      }
    }
  }
  res.json({ received: true });
});

router.get("/payments/stripe/verify/:sessionId", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) { res.status(503).json({ error: "Stripe not configured" }); return; }

  const { paymentId } = req.query;
  const [p] = await db.select().from(paymentsTable)
    .where(and(eq(paymentsTable.id, parseInt(String(paymentId ?? "0"), 10)), eq(paymentsTable.userId, userId)));
  if (!p) { res.status(404).json({ error: "Payment not found" }); return; }
  if (p.status === "completed") { res.json({ status: "completed" }); return; }

  try {
    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);
    if (session.payment_status === "paid") {
      await db.update(paymentsTable).set({ webhookVerified: true, externalId: session.id }).where(eq(paymentsTable.id, p.id));
      await activateSubscription(p.userId, p.durationDays, p.id);
      res.json({ status: "completed" });
    } else {
      res.json({ status: "pending", stripeStatus: session.payment_status });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/* ─────────────── FLOUCI ─────────────── */
router.post("/payments/flouci/create", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const { planId } = req.body ?? {};
  const plan = PLAN_DATA[planId];
  if (!plan) { res.status(400).json({ error: "Invalid plan" }); return; }
  const appToken = process.env.FLOUCI_APP_TOKEN;
  const appSecret = process.env.FLOUCI_APP_SECRET;
  if (!appToken || !appSecret) { res.status(503).json({ error: "Flouci not configured" }); return; }

  const idempotencyKey = `flouci-${userId}-${planId}-${Date.now()}`;
  const appUrl = getAppUrl(req);
  const [payment] = await db.insert(paymentsTable).values({
    userId, provider: "flouci", idempotencyKey, planId,
    durationDays: plan.days, amountUsd: plan.amountUsd, currency: "TND",
    status: "pending", expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  }).returning();

  try {
    const r = await fetch("https://developers.flouci.com/api/v1/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_token: appToken, app_secret: appSecret,
        amount: plan.amountTndMillimes,
        accept_card: true,
        session_id: idempotencyKey,
        success_link: `${appUrl}/payment/result?provider=flouci&payment_id=${payment!.id}`,
        fail_link: `${appUrl}/settings?cancelled=1`,
      }),
    });
    const data = await r.json() as any;
    if (!data?.result?.success) throw new Error(data?.message ?? "Flouci API error");
    await db.update(paymentsTable)
      .set({ externalId: data.result.payment_id, metadata: JSON.stringify({ link: data.result.link }) })
      .where(eq(paymentsTable.id, payment!.id));
    res.json({ url: data.result.link, paymentId: payment!.id, amountTnd: (plan.amountTndMillimes / 1000).toFixed(3) });
  } catch (err: any) {
    await db.update(paymentsTable).set({ status: "failed" }).where(eq(paymentsTable.id, payment!.id));
    console.error("[Flouci] Error:", err.message);
    res.status(500).json({ error: "Flouci error: " + err.message });
  }
});

router.get("/payments/flouci/verify/:paymentId", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const appToken = process.env.FLOUCI_APP_TOKEN;
  const appSecret = process.env.FLOUCI_APP_SECRET;
  if (!appToken || !appSecret) { res.status(503).json({ error: "Flouci not configured" }); return; }

  const [p] = await db.select().from(paymentsTable)
    .where(and(eq(paymentsTable.id, parseInt(req.params.paymentId, 10)), eq(paymentsTable.userId, userId)));
  if (!p) { res.status(404).json({ error: "Payment not found" }); return; }
  if (p.status === "completed") { res.json({ status: "completed" }); return; }
  if (!p.externalId) { res.json({ status: "pending" }); return; }

  try {
    const r = await fetch(`https://developers.flouci.com/api/v1/payments/${p.externalId}/check`, {
      headers: { apppublic: appToken, appsecret: appSecret },
    });
    const data = await r.json() as any;
    const s = data?.result?.status ?? "PENDING";
    if (s === "SUCCESS") {
      await db.update(paymentsTable).set({ webhookVerified: true }).where(eq(paymentsTable.id, p.id));
      await activateSubscription(p.userId, p.durationDays, p.id);
      res.json({ status: "completed" });
    } else if (s === "FAILED") {
      await db.update(paymentsTable).set({ status: "failed" }).where(eq(paymentsTable.id, p.id));
      res.json({ status: "failed" });
    } else {
      res.json({ status: "pending" });
    }
  } catch (err: any) {
    res.json({ status: "pending" });
  }
});

/* ─────────────── CRYPTO (NOWPayments) ─────────────── */
router.post("/payments/crypto/create", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const { planId, currency = "usdttrc20" } = req.body ?? {};
  const plan = PLAN_DATA[planId];
  if (!plan) { res.status(400).json({ error: "Invalid plan" }); return; }
  const apiKey = process.env.NOWPAYMENTS_API_KEY;
  if (!apiKey) { res.status(503).json({ error: "Crypto payments not configured" }); return; }

  const idempotencyKey = `crypto-${userId}-${planId}-${Date.now()}`;
  const appUrl = getAppUrl(req);
  const [payment] = await db.insert(paymentsTable).values({
    userId, provider: "crypto", idempotencyKey, planId,
    durationDays: plan.days, amountUsd: plan.amountUsd, currency: String(currency).toUpperCase(),
    status: "pending", expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  }).returning();

  try {
    const r = await fetch("https://api.nowpayments.io/v1/payment", {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        price_amount: parseFloat(plan.amountUsd), price_currency: "usd",
        pay_currency: currency,
        ipn_callback_url: `${appUrl}/api/payments/webhooks/nowpayments`,
        order_id: `payment-${payment!.id}`,
        order_description: plan.description,
      }),
    });
    const data = await r.json() as any;
    if (!data.payment_id) throw new Error(data.message ?? "NOWPayments error");
    await db.update(paymentsTable)
      .set({ externalId: String(data.payment_id), metadata: JSON.stringify({ payAddress: data.pay_address, payAmount: data.pay_amount, payCurrency: data.pay_currency, network: data.network }) })
      .where(eq(paymentsTable.id, payment!.id));
    res.json({ paymentId: payment!.id, payAddress: data.pay_address, payAmount: data.pay_amount, payCurrency: data.pay_currency, priceUsd: plan.amountUsd, network: data.network });
  } catch (err: any) {
    await db.update(paymentsTable).set({ status: "failed" }).where(eq(paymentsTable.id, payment!.id));
    console.error("[Crypto] Error:", err.message);
    res.status(500).json({ error: "Crypto error: " + err.message });
  }
});

router.get("/payments/crypto/verify/:paymentId", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const apiKey = process.env.NOWPAYMENTS_API_KEY;
  if (!apiKey) { res.status(503).json({ error: "Crypto payments not configured" }); return; }

  const [p] = await db.select().from(paymentsTable)
    .where(and(eq(paymentsTable.id, parseInt(req.params.paymentId, 10)), eq(paymentsTable.userId, userId)));
  if (!p) { res.status(404).json({ error: "Payment not found" }); return; }
  if (p.status === "completed") { res.json({ status: "completed" }); return; }
  if (!p.externalId) { res.json({ status: "pending" }); return; }

  try {
    const r = await fetch(`https://api.nowpayments.io/v1/payment/${p.externalId}`, {
      headers: { "x-api-key": apiKey },
    });
    const data = await r.json() as any;
    const ps = data.payment_status;
    if (ps === "finished" || ps === "confirmed") {
      await db.update(paymentsTable).set({ webhookVerified: true }).where(eq(paymentsTable.id, p.id));
      await activateSubscription(p.userId, p.durationDays, p.id);
      res.json({ status: "completed" });
    } else if (ps === "failed" || ps === "refunded" || ps === "expired") {
      await db.update(paymentsTable).set({ status: "failed" }).where(eq(paymentsTable.id, p.id));
      res.json({ status: "failed" });
    } else if (ps === "confirming" || ps === "sending" || ps === "partially_paid") {
      res.json({ status: "processing" });
    } else {
      res.json({ status: "pending" });
    }
  } catch { res.json({ status: "pending" }); }
});

router.post("/payments/webhooks/nowpayments", async (req, res): Promise<void> => {
  const ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (ipnSecret) {
    const sig = req.headers["x-nowpayments-sig"] as string;
    const body = JSON.stringify(req.body, Object.keys(req.body ?? {}).sort());
    const hmac = crypto.createHmac("sha512", ipnSecret).update(body).digest("hex");
    if (sig !== hmac) { console.error("[NOWPayments] Invalid signature"); res.status(400).json({ error: "Invalid signature" }); return; }
  }
  const { order_id, payment_status } = req.body ?? {};
  const paymentId = parseInt(String(order_id ?? "").replace("payment-", ""), 10);
  if (!isNaN(paymentId) && (payment_status === "finished" || payment_status === "confirmed")) {
    const [p] = await db.select().from(paymentsTable)
      .where(and(eq(paymentsTable.id, paymentId), eq(paymentsTable.status, "pending")));
    if (p) {
      await db.update(paymentsTable).set({ webhookVerified: true }).where(eq(paymentsTable.id, paymentId));
      await activateSubscription(p.userId, p.durationDays, paymentId);
      console.log(`[NOWPayments Webhook] Payment ${paymentId} confirmed`);
    }
  }
  res.json({ ok: true });
});

export default router;
