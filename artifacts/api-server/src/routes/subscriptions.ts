import { Router, type IRouter } from "express";
import { db, subscriptionCodesTable, usersTable, paymentRequestsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import {
  sendSubscriptionActivated,
  sendKeyRequestNotification,
} from "../lib/email";

const router: IRouter = Router();

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `${part(4)}-${part(4)}`;
}

router.get("/subscriptions/status", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  const now = new Date();
  const paidActive =
    user.subscriptionStatus === "active" &&
    user.subscriptionExpiresAt != null &&
    user.subscriptionExpiresAt > now;

  const trialActive =
    !paidActive &&
    user.trialExpiresAt != null &&
    user.trialExpiresAt > now;

  const isActive = paidActive || trialActive;
  const isTrial = !paidActive && trialActive;

  res.json({
    status: isActive ? "active" : "inactive",
    isTrial,
    expiresAt: paidActive
      ? user.subscriptionExpiresAt?.toISOString() ?? null
      : trialActive
        ? user.trialExpiresAt?.toISOString() ?? null
        : null,
    isActive,
  });
});

router.post("/subscriptions/redeem", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { code } = req.body ?? {};
  if (!code || typeof code !== "string" || !code.trim()) {
    res.status(400).json({ error: "code_required" });
    return;
  }

  const trimmed = code.trim().toUpperCase();

  const [subCode] = await db
    .select()
    .from(subscriptionCodesTable)
    .where(eq(subscriptionCodesTable.code, trimmed));

  if (!subCode) { res.status(404).json({ error: "code_not_found" }); return; }
  if (subCode.isUsed) { res.status(409).json({ error: "code_already_used" }); return; }

  const now = new Date();
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + subCode.durationDays);

  await db
    .update(subscriptionCodesTable)
    .set({ isUsed: true, usedBy: session.userId, usedAt: now })
    .where(eq(subscriptionCodesTable.id, subCode.id));

  await db
    .update(usersTable)
    .set({
      subscriptionStatus: "active",
      subscriptionExpiresAt: expiresAt,
      activationKeyUsed: trimmed,
      subNotifiedExpiringSoon: null,
      subNotifiedExpired: null,
    })
    .where(eq(usersTable.id, session.userId));

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
  if (user?.email) {
    sendSubscriptionActivated(user.email, user.username, expiresAt, subCode.durationDays).catch(console.error);
  }

  res.json({ ok: true, expiresAt: expiresAt.toISOString(), durationDays: subCode.durationDays });
});

router.post("/subscriptions/request-key", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const { name, contact } = req.body ?? {};
  if (!name || !contact) { res.status(400).json({ error: "name and contact required" }); return; }

  console.log(`[KEY REQUEST] userId=${session.userId} name="${name}" contact="${contact}" at ${new Date().toISOString()}`);

  const adminEmail = process.env.GMAIL_USER;
  if (adminEmail) {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
    if (user) {
      sendKeyRequestNotification(adminEmail, user.username, name, contact).catch(console.error);
    }
  }

  res.json({ ok: true });
});

router.get("/subscriptions/payment-instructions", async (_req, res): Promise<void> => {
  res.json({
    flouci: process.env.FLOUCI_INSTRUCTION ?? null,
    d17: process.env.D17_INSTRUCTION ?? null,
    crypto: process.env.CRYPTO_INSTRUCTION ?? null,
    bank: process.env.BANK_INSTRUCTION ?? null,
    ooredoo: process.env.OOREDOO_INSTRUCTION ?? null,
  });
});

router.post("/subscriptions/submit-payment", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { planId, durationDays, amount, paymentMethod, paymentReference, notes, proofImage } = req.body ?? {};
  if (!planId || !paymentMethod || !amount) {
    res.status(400).json({ error: "planId, paymentMethod, and amount are required" });
    return;
  }

  // Fetch user's email + phone for admin display
  const [user] = await db.select({
    email: usersTable.email,
    phoneNumber: usersTable.phoneNumber,
  }).from(usersTable).where(eq(usersTable.id, session.userId));

  // Validate proof image size (max 3MB base64)
  const proofImageStr = proofImage && typeof proofImage === "string" && proofImage.length < 4_000_000
    ? proofImage
    : null;

  const [pr] = await db
    .insert(paymentRequestsTable)
    .values({
      userId: session.userId,
      planId: String(planId),
      durationDays: parseInt(String(durationDays), 10) || 30,
      amount: String(amount),
      paymentMethod: String(paymentMethod),
      paymentReference: paymentReference ? String(paymentReference).slice(0, 200) : null,
      notes: notes ? String(notes).slice(0, 500) : null,
      proofImage: proofImageStr,
      userEmail: user?.email ?? null,
      userPhone: user?.phoneNumber ?? null,
      status: "pending",
    })
    .returning();

  console.log(`[PAYMENT REQUEST] id=${pr!.id} userId=${session.userId} plan=${planId} method=${paymentMethod} amount=${amount} hasProof=${!!proofImageStr}`);
  res.status(201).json({ ok: true, id: pr!.id });
});

router.get("/subscriptions/my-requests", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const requests = await db
    .select()
    .from(paymentRequestsTable)
    .where(eq(paymentRequestsTable.userId, session.userId))
    .orderBy(desc(paymentRequestsTable.createdAt))
    .limit(10);

  res.json(requests.map(r => ({
    ...r,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  })));
});

router.get("/admin/key-requests", async (req, res): Promise<void> => {
  const adminSecret = process.env.ADMIN_SECRET;
  const provided = req.headers["x-admin-secret"] as string | undefined;
  if (!adminSecret || provided !== adminSecret) { res.status(403).json({ error: "Forbidden" }); return; }
  res.json({ message: "Key requests are logged to server console. Check logs for [KEY REQUEST] entries." });
});

router.post("/admin/generate-codes", async (req, res): Promise<void> => {
  const adminSecret = process.env.ADMIN_SECRET;
  const provided = req.headers["x-admin-secret"] as string | undefined;

  if (!adminSecret || provided !== adminSecret) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { count = 10, durationDays = 30 } = req.body ?? {};
  const numCount = Math.min(Math.max(parseInt(String(count), 10) || 10, 1), 100);
  const numDays = parseInt(String(durationDays), 10) || 30;

  const codes: string[] = [];
  for (let i = 0; i < numCount; i++) {
    let code = generateCode();
    let attempts = 0;
    while (codes.includes(code) && attempts < 50) { code = generateCode(); attempts++; }
    codes.push(code);
  }

  const inserted = await db
    .insert(subscriptionCodesTable)
    .values(codes.map((c) => ({ code: c, durationDays: numDays })))
    .returning({ code: subscriptionCodesTable.code, durationDays: subscriptionCodesTable.durationDays });

  res.json({ ok: true, codes: inserted });
});

export default router;
