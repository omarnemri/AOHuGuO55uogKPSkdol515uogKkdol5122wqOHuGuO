import { Router, type IRouter } from "express";
import { db, usersTable, otpTable } from "@workspace/db";
import { eq, and, gt, ne } from "drizzle-orm";
import { desc } from "drizzle-orm";

const router: IRouter = Router();

// In-memory rate limit: max 3 OTPs per phone per 10 min
const rateLimitMap = new Map<string, { count: number; reset: number }>();

function checkRateLimit(phone: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(phone);
  if (!entry || now > entry.reset) {
    rateLimitMap.set(phone, { count: 1, reset: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 3) return false;
  entry.count++;
  return true;
}

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function normalizePhone(raw: string): string {
  return raw.trim().replace(/\s+/g, "").replace(/^00/, "+");
}

async function createTwilioClient(): Promise<any | null> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;

  try {
    const { default: twilio } = await import("twilio") as any;

    if (sid.startsWith("SK")) {
      // API Key auth — needs separate Account SID (AC...)
      const accountSid = process.env.TWILIO_ACCOUNT_SID_MAIN;
      if (!accountSid) {
        console.warn(
          "[Twilio] TWILIO_ACCOUNT_SID is an API Key (SK...). " +
          "Set TWILIO_ACCOUNT_SID_MAIN=AC... to enable SMS sending. " +
          "Falling back to devCode mode."
        );
        return null;
      }
      return twilio(sid, token, { accountSid });
    }

    return twilio(sid, token);
  } catch (err: any) {
    console.error("[Twilio] Failed to create client:", err.message);
    return null;
  }
}

async function sendSms(to: string, body: string): Promise<boolean> {
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!from) {
    console.warn("[Twilio] TWILIO_PHONE_NUMBER not set");
    return false;
  }
  const client = await createTwilioClient();
  if (!client) return false;

  try {
    await client.messages.create({ body, from, to });
    return true;
  } catch (err: any) {
    console.error("[Twilio] SMS send error:", err.message);
    return false;
  }
}

router.post("/phone/send-otp", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { phone } = req.body ?? {};
  if (!phone || typeof phone !== "string") {
    res.status(400).json({ error: "phone_required" }); return;
  }

  const normalized = normalizePhone(phone);
  if (!/^\+?[0-9]{7,15}$/.test(normalized)) {
    res.status(400).json({ error: "invalid_phone_format" }); return;
  }

  const existing = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(and(eq(usersTable.phoneNumber, normalized), ne(usersTable.id, session.userId)));
  if (existing.length > 0) {
    res.status(409).json({ error: "phone_in_use" }); return;
  }

  if (!checkRateLimit(normalized)) {
    res.status(429).json({ error: "too_many_requests", message: "Max 3 OTPs per 10 minutes." }); return;
  }

  const code = generateOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(otpTable).values({
    email: normalized,
    code,
    type: "phone_verify",
    expiresAt,
  });

  const smsSent = await sendSms(normalized, `Your Velora verification code: ${code}. Valid for 10 minutes. Do not share it.`);

  console.log(`[PHONE OTP] userId=${session.userId} phone=${normalized} smsSent=${smsSent}`);

  res.json({
    ok: true,
    smsSent,
    ...(smsSent ? {} : { devCode: code }),
  });
});

router.post("/phone/verify", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { phone, code } = req.body ?? {};
  if (!phone || !code) { res.status(400).json({ error: "phone_and_code_required" }); return; }

  const normalized = normalizePhone(phone);
  const now = new Date();

  const [otp] = await db
    .select()
    .from(otpTable)
    .where(
      and(
        eq(otpTable.email, normalized),
        eq(otpTable.code, String(code)),
        eq(otpTable.type, "phone_verify"),
        eq(otpTable.used, false),
        gt(otpTable.expiresAt, now),
      )
    )
    .orderBy(desc(otpTable.createdAt))
    .limit(1);

  if (!otp) { res.status(400).json({ error: "invalid_or_expired_code" }); return; }

  await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, otp.id));

  await db
    .update(usersTable)
    .set({ phoneNumber: normalized, phoneVerified: true, phoneVerifiedAt: now })
    .where(eq(usersTable.id, session.userId));

  console.log(`[PHONE VERIFY] userId=${session.userId} phone=${normalized}`);
  res.json({ ok: true, phone: normalized });
});

router.get("/phone/status", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const [user] = await db
    .select({ phoneNumber: usersTable.phoneNumber, phoneVerified: usersTable.phoneVerified, phoneVerifiedAt: usersTable.phoneVerifiedAt })
    .from(usersTable)
    .where(eq(usersTable.id, session.userId));

  if (!user) { res.status(404).json({ error: "not_found" }); return; }

  res.json({
    phone: user.phoneNumber ?? null,
    verified: user.phoneVerified ?? false,
    verifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
  });
});

router.delete("/phone", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  await db
    .update(usersTable)
    .set({ phoneNumber: null, phoneVerified: false, phoneVerifiedAt: null })
    .where(eq(usersTable.id, session.userId));

  res.json({ ok: true });
});

/* ── FORGOT PASSWORD VIA PHONE (no auth required) ── */
router.post("/phone/forgot-password", async (req, res): Promise<void> => {
  const { phone } = req.body ?? {};
  if (!phone || typeof phone !== "string") {
    res.status(400).json({ error: "phone_required" }); return;
  }

  const normalized = normalizePhone(phone);
  if (!/^\+?[0-9]{7,15}$/.test(normalized)) {
    res.status(400).json({ error: "invalid_phone_format" }); return;
  }

  const [user] = await db
    .select({ id: usersTable.id, phoneVerified: usersTable.phoneVerified })
    .from(usersTable)
    .where(and(eq(usersTable.phoneNumber, normalized), eq(usersTable.phoneVerified, true)));

  if (!user) {
    res.json({ ok: true, smsSent: false }); return;
  }

  if (!checkRateLimit(normalized)) {
    res.status(429).json({ error: "too_many_requests", message: "Max 3 OTPs per 10 minutes." }); return;
  }

  const code = generateOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(otpTable).values({
    email: normalized,
    code,
    type: "phone_password_reset",
    expiresAt,
  });

  const smsSent = await sendSms(normalized, `Your Velora password reset code: ${code}. Valid for 10 minutes. Do not share it.`);

  console.log(`[PHONE FORGOT PW] phone=${normalized} smsSent=${smsSent}`);
  res.json({ ok: true, smsSent, ...(smsSent ? {} : { devCode: code }) });
});

router.post("/phone/reset-password", async (req, res): Promise<void> => {
  const { phone, code, newPassword } = req.body ?? {};
  if (!phone || !code || !newPassword) {
    res.status(400).json({ error: "all_fields_required" }); return;
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400).json({ error: "password_too_short" }); return;
  }

  const normalized = normalizePhone(phone);
  const now = new Date();

  const [otp] = await db
    .select()
    .from(otpTable)
    .where(
      and(
        eq(otpTable.email, normalized),
        eq(otpTable.code, String(code)),
        eq(otpTable.type, "phone_password_reset"),
        eq(otpTable.used, false),
        gt(otpTable.expiresAt, now),
      )
    )
    .orderBy(desc(otpTable.createdAt))
    .limit(1);

  if (!otp) { res.status(400).json({ error: "invalid_or_expired_code" }); return; }

  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(and(eq(usersTable.phoneNumber, normalized), eq(usersTable.phoneVerified, true)));

  if (!user) { res.status(404).json({ error: "user_not_found" }); return; }

  const { default: bcrypt } = await import("bcryptjs") as any;
  const hashed = await bcrypt.hash(newPassword, 12);

  await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, otp.id));
  await db.update(usersTable).set({ password: hashed }).where(eq(usersTable.id, user.id));

  console.log(`[PHONE RESET PW] userId=${user.id} phone=${normalized}`);
  res.json({ ok: true });
});

/* ── ADMIN: view phone info ── */
router.get("/phone/admin/user/:userId", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const [admin] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, session.userId));
  if (!admin || admin.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }

  const targetId = parseInt(req.params.userId, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "invalid_id" }); return; }

  const [user] = await db
    .select({ phoneNumber: usersTable.phoneNumber, phoneVerified: usersTable.phoneVerified, phoneVerifiedAt: usersTable.phoneVerifiedAt })
    .from(usersTable)
    .where(eq(usersTable.id, targetId));

  if (!user) { res.status(404).json({ error: "not_found" }); return; }
  res.json({ phone: user.phoneNumber ?? null, verified: user.phoneVerified ?? false, verifiedAt: user.phoneVerifiedAt?.toISOString() ?? null });
});

router.delete("/phone/admin/user/:userId", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const [admin] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, session.userId));
  if (!admin || admin.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }

  const targetId = parseInt(req.params.userId, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "invalid_id" }); return; }

  await db.update(usersTable)
    .set({ phoneNumber: null, phoneVerified: false, phoneVerifiedAt: null })
    .where(eq(usersTable.id, targetId));

  res.json({ ok: true });
});

export default router;
