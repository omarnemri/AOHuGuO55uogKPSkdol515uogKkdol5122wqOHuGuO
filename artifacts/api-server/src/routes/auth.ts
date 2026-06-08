import { Router, type IRouter } from "express";
import { db, usersTable, emailVerificationsTable, otpTable, userActivityLogsTable } from "@workspace/db";
import { eq, and, gt, count, gte } from "drizzle-orm";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import {
  sendSignupVerification,
  sendPasswordReset,
  sendEmailChangeVerification,
} from "../lib/email";

const router: IRouter = Router();

function generateCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function getIp(req: any): string {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket?.remoteAddress ?? "unknown";
}

async function logActivity(userId: number | null, action: string, ip: string, metadata?: Record<string, any>) {
  try {
    await db.insert(userActivityLogsTable).values({
      userId: userId ?? null,
      action,
      ip,
      metadata: metadata ? JSON.stringify(metadata) : null,
    });
  } catch {}
}

router.post("/auth/send-verification", async (req, res): Promise<void> => {
  const { email, username } = req.body ?? {};
  if (!email || typeof email !== "string" || !email.includes("@")) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
    return;
  }

  const emailLower = email.toLowerCase();

  const existing = await db.select().from(usersTable).where(eq(usersTable.email, emailLower));
  if (existing.length > 0) {
    res.status(409).json({ error: "هذا الإيميل مستخدم بالفعل" });
    return;
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(emailVerificationsTable).values({ email: emailLower, code, expiresAt });

  const sent = await sendSignupVerification(emailLower, code, username);

  if (!sent) {
    res.json({ ok: true, devCode: code, emailSent: false });
    return;
  }
  res.json({ ok: true, emailSent: true });
});

router.post("/auth/verify-code", async (req, res): Promise<void> => {
  const { email, code } = req.body ?? {};
  if (!email || !code) {
    res.status(400).json({ error: "البريد الإلكتروني والكود مطلوبان" });
    return;
  }

  const [record] = await db
    .select()
    .from(emailVerificationsTable)
    .where(
      and(
        eq(emailVerificationsTable.email, email.toLowerCase()),
        eq(emailVerificationsTable.code, code),
        eq(emailVerificationsTable.used, false),
        gt(emailVerificationsTable.expiresAt, new Date())
      )
    )
    .orderBy(emailVerificationsTable.id)
    .limit(1);

  if (!record) {
    res.status(400).json({ error: "الكود غلط أو انتهت مدته" });
    return;
  }

  await db.update(emailVerificationsTable).set({ used: true }).where(eq(emailVerificationsTable.id, record.id));
  res.json({ ok: true, verified: true });
});

router.post("/auth/register", async (req, res): Promise<void> => {
  const { username, password, email } = req.body ?? {};
  const ip = getIp(req);

  if (!username || !password) {
    res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبان" });
    return;
  }
  if (typeof username !== "string" || username.trim().length < 3) {
    res.status(400).json({ error: "اسم المستخدم يلزمه 3 أحرف على الأقل" });
    return;
  }
  if (typeof password !== "string" || password.length < 8) {
    res.status(400).json({ error: "كلمة المرور يلزمها 8 أحرف على الأقل" });
    return;
  }

  if (email) {
    const emailLower = email.toLowerCase();
    const existingEmail = await db.select().from(usersTable).where(eq(usersTable.email, emailLower));
    if (existingEmail.length > 0) {
      res.status(409).json({ error: "هذا الإيميل مستخدم بالفعل" });
      return;
    }
  }

  const hashed = await bcrypt.hash(password, 12);
  const trialExpiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

  // Generate one-time recovery code
  const rawRecoveryCode = crypto.randomBytes(12).toString("hex").toUpperCase().match(/.{1,4}/g)!.join("-");
  const recoveryCodeHash = await bcrypt.hash(rawRecoveryCode, 10);

  const [user] = await db
    .insert(usersTable)
    .values({
      username: username.trim(),
      password: hashed,
      email: email ? email.toLowerCase() : null,
      emailVerified: email ? "true" : "false",
      level: "beginner",
      trialExpiresAt,
      recoveryCodeHash,
    })
    .returning();

  (req.session as any).userId = user!.id;
  (req.session as any).username = user!.username;
  (req.session as any).email = user!.email;

  await logActivity(user!.id, "register", ip, { username: user!.username });

  res.status(201).json({
    id: user!.id, username: user!.username, email: user!.email ?? null, role: user!.role,
    recoveryCode: rawRecoveryCode,
  });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const { username, email, password } = req.body ?? {};
  const ip = getIp(req);

  const identifier = email?.trim?.() || username?.trim?.();
  if (!identifier || !password) {
    res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبان" });
    return;
  }

  /* Support login by email (preferred, unique) or by username (legacy) */
  const isEmail = identifier.includes("@");
  const users = isEmail
    ? await db.select().from(usersTable).where(eq(usersTable.email, identifier.toLowerCase()))
    : await db.select().from(usersTable).where(eq(usersTable.username, identifier));
  const user = users[0];

  if (!user) {
    await logActivity(null, "login_failed", ip, { username: identifier, reason: "user_not_found" });
    res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غلط" });
    return;
  }

  if (user.bannedAt) {
    await logActivity(user.id, "login_blocked_banned", ip, { username: user.username });
    res.status(403).json({ error: "هذا الحساب موقوف. تواصل مع الدعم الفني." });
    return;
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    await logActivity(user.id, "login_failed", ip, { username: user.username, reason: "wrong_password" });

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const [failCount] = await db
      .select({ count: count() })
      .from(userActivityLogsTable)
      .where(
        and(
          eq(userActivityLogsTable.userId, user.id),
          eq(userActivityLogsTable.action, "login_failed"),
          gte(userActivityLogsTable.createdAt, oneHourAgo)
        )
      );
    if ((failCount?.count ?? 0) >= 5) {
      await logActivity(user.id, "suspicious_repeated_login_failures", ip, { username: user.username, failCount: failCount?.count });
    }

    res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غلط" });
    return;
  }

  (req.session as any).userId = user.id;
  (req.session as any).username = user.username;
  (req.session as any).email = user.email;

  await logActivity(user.id, "login", ip, { username: user.username });

  res.json({ id: user.id, username: user.username, email: user.email ?? null, role: user.role });
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const session = req.session as any;
  const ip = getIp(req);
  if (session?.userId) {
    await logActivity(session.userId, "logout", ip);
  }
  req.session.destroy(() => { res.json({ ok: true }); });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const session = req.session as any;
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const [user] = await db.select({
    id: usersTable.id,
    username: usersTable.username,
    email: usersTable.email,
    role: usersTable.role,
    bannedAt: usersTable.bannedAt,
    profilePhoto: usersTable.profilePhoto,
    hasRecoveryCode: usersTable.recoveryCodeHash,
  }).from(usersTable).where(eq(usersTable.id, session.userId));
  if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
  if (user.bannedAt) {
    req.session.destroy(() => {});
    res.status(403).json({ error: "account_banned" }); return;
  }
  res.json({
    id: user.id,
    username: user.username,
    email: user.email ?? null,
    role: user.role,
    profilePhoto: user.profilePhoto ?? null,
    hasRecoveryCode: !!user.hasRecoveryCode,
  });
});

router.put("/auth/change-password", async (req, res): Promise<void> => {
  const session = req.session as any;
  const ip = getIp(req);
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { currentPassword, newPassword } = req.body ?? {};
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: "كلمة المرور الحالية والجديدة مطلوبتان" });
    return;
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400).json({ error: "كلمة المرور الجديدة يلزمها 8 أحرف على الأقل" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) {
    await logActivity(session.userId, "password_change_failed", ip, { reason: "wrong_current_password" });
    res.status(401).json({ error: "كلمة المرور الحالية غلط" }); return;
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [changeCount] = await db
    .select({ count: count() })
    .from(userActivityLogsTable)
    .where(
      and(
        eq(userActivityLogsTable.userId, session.userId),
        eq(userActivityLogsTable.action, "password_change"),
        gte(userActivityLogsTable.createdAt, oneHourAgo)
      )
    );
  if ((changeCount?.count ?? 0) >= 3) {
    await logActivity(session.userId, "suspicious_repeated_password_changes", ip);
  }

  const hashed = await bcrypt.hash(newPassword, 12);
  await db.update(usersTable).set({ password: hashed }).where(eq(usersTable.id, session.userId));
  await logActivity(session.userId, "password_change", ip);

  res.json({ ok: true });
});

router.put("/auth/change-username", async (req, res): Promise<void> => {
  const session = req.session as any;
  const ip = getIp(req);
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { newUsername } = req.body ?? {};
  if (!newUsername || typeof newUsername !== "string" || newUsername.trim().length < 3) {
    res.status(400).json({ error: "اسم المستخدم يلزمه 3 أحرف على الأقل" });
    return;
  }

  const trimmed = newUsername.trim();
  const existing = await db.select().from(usersTable).where(eq(usersTable.username, trimmed));
  if (existing.length > 0 && existing[0]!.id !== session.userId) {
    res.status(409).json({ error: "اسم المستخدم هذا مأخوذ بالفعل" });
    return;
  }

  await db.update(usersTable).set({ username: trimmed }).where(eq(usersTable.id, session.userId));
  session.username = trimmed;
  await logActivity(session.userId, "username_change", ip, { newUsername: trimmed });

  res.json({ ok: true, username: trimmed });
});

router.put("/auth/change-email", async (req, res): Promise<void> => {
  const session = req.session as any;
  const ip = getIp(req);
  if (!session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { newEmail, currentPassword, otpCode } = req.body ?? {};
  if (!newEmail || typeof newEmail !== "string" || !newEmail.includes("@")) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
    return;
  }
  if (!currentPassword) {
    res.status(400).json({ error: "كلمة المرور مطلوبة للتحقق" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) { res.status(401).json({ error: "كلمة المرور غلط" }); return; }

  const emailLower = newEmail.toLowerCase();
  const existingEmail = await db.select().from(usersTable).where(eq(usersTable.email, emailLower));
  if (existingEmail.length > 0 && existingEmail[0]!.id !== session.userId) {
    res.status(409).json({ error: "هذا الإيميل مستخدم بالفعل" });
    return;
  }

  if (otpCode) {
    const [otp] = await db
      .select()
      .from(otpTable)
      .where(
        and(
          eq(otpTable.email, emailLower),
          eq(otpTable.code, otpCode),
          eq(otpTable.type, "email_change"),
          eq(otpTable.used, false),
          gt(otpTable.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!otp) {
      res.status(400).json({ error: "كود التحقق غلط أو انتهت مدته" });
      return;
    }
    await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, otp.id));
    await db.update(usersTable).set({ email: emailLower, emailVerified: "true" }).where(eq(usersTable.id, session.userId));
    session.email = emailLower;

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const [changeCount] = await db.select({ count: count() }).from(userActivityLogsTable)
      .where(and(eq(userActivityLogsTable.userId, session.userId), eq(userActivityLogsTable.action, "email_change"), gte(userActivityLogsTable.createdAt, oneHourAgo)));
    if ((changeCount?.count ?? 0) >= 2) {
      await logActivity(session.userId, "suspicious_repeated_email_changes", ip);
    }
    await logActivity(session.userId, "email_change", ip, { newEmail: emailLower });

    res.json({ ok: true, email: emailLower });
    return;
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await db.insert(otpTable).values({ email: emailLower, code, type: "email_change", expiresAt });

  const sent = await sendEmailChangeVerification(emailLower, code);
  if (!sent) {
    res.json({ ok: true, requiresOtp: true, devCode: code, emailSent: false });
    return;
  }
  res.json({ ok: true, requiresOtp: true, emailSent: true });
});

router.post("/auth/forgot-password", async (req, res): Promise<void> => {
  const { email } = req.body ?? {};
  const ip = getIp(req);

  if (!email || typeof email !== "string" || !email.includes("@")) {
    res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
    return;
  }

  const emailLower = email.toLowerCase();
  const users = await db.select().from(usersTable).where(eq(usersTable.email, emailLower));
  if (users.length === 0) {
    res.json({ ok: true, emailSent: false });
    return;
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(otpTable).values({ email: emailLower, code, type: "password_reset", expiresAt });
  await logActivity(users[0]!.id, "forgot_password_request", ip, { email: emailLower });

  const sent = await sendPasswordReset(emailLower, code);

  if (!sent) {
    res.json({ ok: true, devCode: code, emailSent: false });
    return;
  }
  res.json({ ok: true, emailSent: true });
});

router.post("/auth/verify-otp", async (req, res): Promise<void> => {
  const { email, code, type } = req.body ?? {};
  if (!email || !code || !type) {
    res.status(400).json({ error: "البريد الإلكتروني والكود والنوع مطلوبان" });
    return;
  }

  const [otp] = await db
    .select()
    .from(otpTable)
    .where(
      and(
        eq(otpTable.email, email.toLowerCase()),
        eq(otpTable.code, code),
        eq(otpTable.type, type),
        eq(otpTable.used, false),
        gt(otpTable.expiresAt, new Date())
      )
    )
    .orderBy(otpTable.id)
    .limit(1);

  if (!otp) {
    res.status(400).json({ error: "الكود غلط أو انتهت مدته" });
    return;
  }

  await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, otp.id));
  res.json({ ok: true, verified: true });
});


router.post("/auth/reset-password", async (req, res): Promise<void> => {
  const { email, code, newPassword } = req.body ?? {};
  const ip = getIp(req);

  if (!email || !code || !newPassword) {
    res.status(400).json({ error: "جميع الحقول مطلوبة" });
    return;
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400).json({ error: "كلمة المرور يلزمها 8 أحرف على الأقل" });
    return;
  }

  const emailLower = email.toLowerCase();

  const [otp] = await db
    .select()
    .from(otpTable)
    .where(
      and(
        eq(otpTable.email, emailLower),
        eq(otpTable.code, code),
        eq(otpTable.type, "password_reset"),
        eq(otpTable.used, false),
        gt(otpTable.expiresAt, new Date())
      )
    )
    .orderBy(otpTable.id)
    .limit(1);

  if (!otp) {
    res.status(400).json({ error: "الكود غلط أو انتهت مدته" });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.email, emailLower));
  if (users.length === 0) {
    res.status(404).json({ error: "الحساب غير موجود" });
    return;
  }

  const hashed = await bcrypt.hash(newPassword, 12);
  await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, otp.id));
  await db.update(usersTable).set({ password: hashed }).where(eq(usersTable.email, emailLower));
  await logActivity(users[0]!.id, "password_reset", ip, { email: emailLower });

  res.json({ ok: true });
});

/* ── Biometric Token (generate, requires active session) ─── */
router.post("/auth/biometric-token", async (req, res): Promise<void> => {
  const userId = (req.session as any)?.userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const token = crypto.randomBytes(40).toString("hex");
  await db.update(usersTable).set({ biometricToken: token }).where(eq(usersTable.id, userId));
  const ip = getIp(req);
  await logActivity(userId, "biometric_token_generated", ip);
  res.json({ token });
});

/* ── Biometric Login (accepts token, creates session) ─────── */
router.post("/auth/biometric-login", async (req, res): Promise<void> => {
  const { token } = req.body ?? {};
  if (!token || typeof token !== "string" || token.length < 10) {
    res.status(400).json({ error: "Invalid token" });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.biometricToken, token))
    .limit(1);
  if (!user) {
    res.status(401).json({ error: "Invalid or expired biometric token" });
    return;
  }
  if (user.bannedAt) {
    res.status(403).json({ error: "Account suspended" });
    return;
  }
  (req.session as any).userId = user.id;
  (req.session as any).username = user.username;
  (req.session as any).role = user.role;
  (req.session as any).bannedAt = user.bannedAt;
  const ip = getIp(req);
  await logActivity(user.id, "biometric_login", ip);
  res.json({ ok: true, user: { id: user.id, username: user.username, email: user.email, level: user.level, role: user.role } });
});

/* ── Biometric Token Revoke ───────────────────────────────── */
router.post("/auth/biometric-revoke", async (req, res): Promise<void> => {
  const userId = (req.session as any)?.userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  await db.update(usersTable).set({ biometricToken: null }).where(eq(usersTable.id, userId));
  res.json({ ok: true });
});

export default router;
