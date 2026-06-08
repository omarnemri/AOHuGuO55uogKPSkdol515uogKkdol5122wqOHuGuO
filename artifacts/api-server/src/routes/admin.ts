import { Router, type IRouter } from "express";
import { db, usersTable, subscriptionCodesTable, supportThreadsTable, supportMessagesTable, userActivityLogsTable, offersTable, adminMessagesTable, paymentRequestsTable } from "@workspace/db";
import { eq, desc, and, gte, lte, count, sql } from "drizzle-orm";
import { sendSubscriptionActivated, sendBroadcastEmail } from "../lib/email";

const router: IRouter = Router();

/* ─── RBAC ROLE DEFINITIONS ─── */
export const ADMIN_ROLES = {
  owner:     { label: "Owner",     permissions: ["*"] },
  support:   { label: "Support",   permissions: ["support.read", "support.write", "users.read"] },
  moderator: { label: "Moderator", permissions: ["support.read", "support.write", "users.read", "users.ban"] },
  finance:   { label: "Finance",   permissions: ["users.read", "subscriptions.read", "subscriptions.write", "keys.read", "keys.write"] },
  analyst:   { label: "Analyst",   permissions: ["users.read", "activity.read"] },
} as const;

type AdminRoleKey = keyof typeof ADMIN_ROLES;

/* ─── HELPERS ─── */
function requireAuth(req: any, res: any): number | null {
  const session = req.session as any;
  if (!session?.userId) { res.status(401).json({ error: "Not authenticated" }); return null; }
  return session.userId;
}

async function getAdminUser(userId: number) {
  const [user] = await db
    .select({ role: usersTable.role, adminRole: usersTable.adminRole, username: usersTable.username })
    .from(usersTable)
    .where(eq(usersTable.id, userId));
  return user ?? null;
}

async function isAdmin(userId: number): Promise<boolean> {
  const user = await getAdminUser(userId);
  return user?.role === "admin";
}

function hasPermission(adminRole: string | null, permission: string): boolean {
  if (!adminRole) return true; // legacy admin — full access
  const roleDef = ADMIN_ROLES[adminRole as AdminRoleKey];
  if (!roleDef) return true;
  return roleDef.permissions.includes("*") || roleDef.permissions.includes(permission as any);
}

async function requireAdminWithPermission(req: any, res: any, permission: string): Promise<{ userId: number; adminRole: string | null } | null> {
  const userId = requireAuth(req, res);
  if (!userId) return null;
  const user = await getAdminUser(userId);
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return null; }
  if (!hasPermission(user.adminRole, permission)) {
    res.status(403).json({ error: `Forbidden — requires permission: ${permission}` }); return null;
  }
  return { userId, adminRole: user.adminRole };
}

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `${part(4)}-${part(4)}`;
}

/* ─── USERS ─── */
router.get("/admin/users", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.read");
  if (!admin) return;

  const users = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      email: usersTable.email,
      role: usersTable.role,
      adminRole: usersTable.adminRole,
      level: usersTable.level,
      subscriptionStatus: usersTable.subscriptionStatus,
      subscriptionExpiresAt: usersTable.subscriptionExpiresAt,
      trialExpiresAt: usersTable.trialExpiresAt,
      activationKeyUsed: usersTable.activationKeyUsed,
      bannedAt: usersTable.bannedAt,
      createdAt: usersTable.createdAt,
      phoneNumber: usersTable.phoneNumber,
      phoneVerified: usersTable.phoneVerified,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt));

  const now = new Date();
  const enriched = users.map((u) => {
    const paidActive = u.subscriptionStatus === "active" && u.subscriptionExpiresAt != null && u.subscriptionExpiresAt > now;
    const trialActive = !paidActive && u.trialExpiresAt != null && u.trialExpiresAt > now;
    return {
      ...u,
      subscriptionExpiresAt: u.subscriptionExpiresAt?.toISOString() ?? null,
      trialExpiresAt: u.trialExpiresAt?.toISOString() ?? null,
      bannedAt: u.bannedAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
      isActive: paidActive || trialActive,
      isTrial: !paidActive && trialActive,
      isPaid: paidActive,
      isBanned: !!u.bannedAt,
    };
  });

  res.json(enriched);
});

/* ─── SUBSCRIPTION CODES ─── */
router.get("/admin/subscription-codes", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "keys.read");
  if (!admin) return;

  const codes = await db
    .select()
    .from(subscriptionCodesTable)
    .orderBy(desc(subscriptionCodesTable.createdAt));

  res.json(codes.map((c) => ({ ...c, usedAt: c.usedAt?.toISOString() ?? null, createdAt: c.createdAt.toISOString() })));
});

router.post("/admin/subscription-codes/generate", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "keys.write");
  if (!admin) return;

  const { count = 5, durationDays = 30 } = req.body ?? {};
  const numCount = Math.min(Math.max(parseInt(String(count), 10) || 5, 1), 50);
  const numDays = Math.max(parseInt(String(durationDays), 10) || 30, 1);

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
    .returning();

  res.json({ ok: true, codes: inserted.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })) });
});

/* ─── USER ROLE ─── */
router.put("/admin/users/:id/role", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "*");
  if (!admin) return;

  // Only owner can promote/demote admins
  const callerUser = await getAdminUser(admin.userId);
  if (callerUser?.adminRole !== "owner" && callerUser?.adminRole !== null) {
    res.status(403).json({ error: "Only owner can change admin roles" }); return;
  }

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }
  if (targetId === admin.userId) { res.status(400).json({ error: "Cannot change own role" }); return; }

  const { role, adminRole } = req.body ?? {};
  if (!["user", "admin"].includes(role)) {
    res.status(400).json({ error: "role must be user or admin" }); return;
  }

  const validAdminRoles = [null, "owner", "support", "moderator", "finance", "analyst"];
  const newAdminRole = role === "admin" ? (adminRole ?? null) : null;
  if (!validAdminRoles.includes(newAdminRole)) {
    res.status(400).json({ error: "Invalid adminRole" }); return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ role, adminRole: newAdminRole })
    .where(eq(usersTable.id, targetId))
    .returning({ id: usersTable.id, username: usersTable.username, role: usersTable.role, adminRole: usersTable.adminRole });

  if (!updated) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ ok: true, user: updated });
});

/* ─── ADMIN ROLE SUBTYPE ─── */
router.put("/admin/users/:id/admin-role", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "*");
  if (!admin) return;

  const callerUser = await getAdminUser(admin.userId);
  if (callerUser?.adminRole !== "owner" && callerUser?.adminRole !== null) {
    res.status(403).json({ error: "Only owner can assign admin roles" }); return;
  }

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { adminRole } = req.body ?? {};
  const validRoles = [null, "owner", "support", "moderator", "finance", "analyst"];
  if (!validRoles.includes(adminRole)) {
    res.status(400).json({ error: "Invalid adminRole" }); return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ adminRole })
    .where(eq(usersTable.id, targetId))
    .returning({ id: usersTable.id, username: usersTable.username, role: usersTable.role, adminRole: usersTable.adminRole });

  if (!updated) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ ok: true, user: updated });
});

/* ─── BAN ─── */
router.put("/admin/users/:id/ban", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.ban");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }
  if (targetId === admin.userId) { res.status(400).json({ error: "Cannot ban yourself" }); return; }

  // Prevent banning owners
  const [target] = await db.select({ role: usersTable.role, adminRole: usersTable.adminRole }).from(usersTable).where(eq(usersTable.id, targetId));
  if (target?.role === "admin" && target.adminRole === "owner") {
    res.status(403).json({ error: "Cannot ban an owner" }); return;
  }

  const { banned } = req.body ?? {};
  const bannedAt = banned ? new Date() : null;

  const [updated] = await db
    .update(usersTable)
    .set({ bannedAt })
    .where(eq(usersTable.id, targetId))
    .returning({ id: usersTable.id, username: usersTable.username, bannedAt: usersTable.bannedAt });

  if (!updated) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ ok: true, isBanned: !!updated.bannedAt });
});

/* ─── EMAIL ─── */
router.put("/admin/users/:id/email", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.write");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { email } = req.body ?? {};
  if (!email || typeof email !== "string" || !email.includes("@")) {
    res.status(400).json({ error: "Invalid email" }); return;
  }

  const emailLower = email.toLowerCase().trim();
  const [updated] = await db
    .update(usersTable)
    .set({ email: emailLower, emailVerified: "true" })
    .where(eq(usersTable.id, targetId))
    .returning({ id: usersTable.id, username: usersTable.username, email: usersTable.email });

  if (!updated) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ ok: true, email: updated.email });
});

/* ─── ACTIVATE SUBSCRIPTION ─── */
router.post("/admin/users/:id/activate-subscription", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { durationDays = 30 } = req.body ?? {};
  const numDays = Math.max(parseInt(String(durationDays), 10) || 30, 1);

  const now = new Date();
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + numDays);

  const [updated] = await db
    .update(usersTable)
    .set({
      subscriptionStatus: "active",
      subscriptionExpiresAt: expiresAt,
      activationKeyUsed: `ADMIN-${now.toISOString().slice(0, 10)}`,
      subNotifiedExpiringSoon: null,
      subNotifiedExpired: null,
    })
    .where(eq(usersTable.id, targetId))
    .returning();

  if (!updated) { res.status(404).json({ error: "User not found" }); return; }

  if (updated.email) {
    sendSubscriptionActivated(updated.email, updated.username, expiresAt, numDays).catch(console.error);
  }

  res.json({ ok: true, expiresAt: expiresAt.toISOString(), durationDays: numDays });
});

/* ─── ACTIVITY LOGS ─── */
router.get("/admin/users/:id/activity", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "activity.read");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const logs = await db
    .select()
    .from(userActivityLogsTable)
    .where(eq(userActivityLogsTable.userId, targetId))
    .orderBy(desc(userActivityLogsTable.createdAt))
    .limit(50);

  res.json(logs.map(l => ({ ...l, createdAt: l.createdAt.toISOString() })));
});

/* ─── SUPPORT THREAD DELETE ─── */
router.delete("/admin/support/threads/:id", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "support.write");
  if (!admin) return;

  const threadId = parseInt(req.params.id, 10);
  if (isNaN(threadId)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(supportMessagesTable).where(eq(supportMessagesTable.threadId, threadId));
  await db.delete(supportThreadsTable).where(eq(supportThreadsTable.id, threadId));

  res.json({ ok: true });
});

/* ─── OFFERS ─── */
router.get("/admin/offers", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.read");
  if (!admin) return;

  const offers = await db.select().from(offersTable).orderBy(desc(offersTable.createdAt));
  res.json(offers.map(o => ({
    ...o,
    startDate: o.startDate.toISOString(),
    endDate: o.endDate.toISOString(),
    createdAt: o.createdAt.toISOString(),
  })));
});

router.post("/admin/offers", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const { title, discountPercent, startDate, endDate } = req.body ?? {};
  if (!title || !discountPercent || !startDate || !endDate) {
    res.status(400).json({ error: "title, discountPercent, startDate, endDate required" }); return;
  }
  const pct = parseInt(String(discountPercent), 10);
  if (isNaN(pct) || pct < 1 || pct > 100) {
    res.status(400).json({ error: "discountPercent must be 1–100" }); return;
  }

  const [offer] = await db
    .insert(offersTable)
    .values({
      title: String(title).trim(),
      discountPercent: pct,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      createdBy: admin.userId,
    })
    .returning();

  res.status(201).json({
    ...offer!,
    startDate: offer!.startDate.toISOString(),
    endDate: offer!.endDate.toISOString(),
    createdAt: offer!.createdAt.toISOString(),
  });
});

router.put("/admin/offers/:id", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const offerId = parseInt(req.params.id, 10);
  if (isNaN(offerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { isActive, title, discountPercent, startDate, endDate } = req.body ?? {};
  const updates: any = {};
  if (typeof isActive === "boolean") updates.isActive = isActive;
  if (title) updates.title = String(title).trim();
  if (discountPercent) updates.discountPercent = parseInt(String(discountPercent), 10);
  if (startDate) updates.startDate = new Date(startDate);
  if (endDate) updates.endDate = new Date(endDate);

  const [updated] = await db.update(offersTable).set(updates).where(eq(offersTable.id, offerId)).returning();
  if (!updated) { res.status(404).json({ error: "Offer not found" }); return; }

  res.json({
    ...updated,
    startDate: updated.startDate.toISOString(),
    endDate: updated.endDate.toISOString(),
    createdAt: updated.createdAt.toISOString(),
  });
});

router.delete("/admin/offers/:id", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const offerId = parseInt(req.params.id, 10);
  if (isNaN(offerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  await db.delete(offersTable).where(eq(offersTable.id, offerId));
  res.json({ ok: true });
});

router.get("/admin/offers/active", async (req, res): Promise<void> => {
  const now = new Date();
  const active = await db
    .select()
    .from(offersTable)
    .where(and(eq(offersTable.isActive, true), lte(offersTable.startDate, now), gte(offersTable.endDate, now)))
    .orderBy(desc(offersTable.discountPercent))
    .limit(1);

  res.json(active.map(o => ({
    ...o,
    startDate: o.startDate.toISOString(),
    endDate: o.endDate.toISOString(),
    createdAt: o.createdAt.toISOString(),
  })));
});

/* ─── EMERGENCY TOOLS ─── */
router.post("/admin/users/:id/extend-subscription", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { days, expiryDate } = req.body ?? {};
  let newExpiry: Date;

  if (expiryDate) {
    newExpiry = new Date(expiryDate);
    if (isNaN(newExpiry.getTime())) { res.status(400).json({ error: "Invalid expiryDate" }); return; }
  } else if (days) {
    const d = parseInt(String(days), 10);
    if (isNaN(d) || d < 1 || d > 3650) { res.status(400).json({ error: "days must be 1–3650" }); return; }
    const [current] = await db.select({ subscriptionExpiresAt: usersTable.subscriptionExpiresAt }).from(usersTable).where(eq(usersTable.id, targetId));
    const base = current?.subscriptionExpiresAt && current.subscriptionExpiresAt > new Date() ? current.subscriptionExpiresAt : new Date();
    newExpiry = new Date(base.getTime() + d * 24 * 60 * 60 * 1000);
  } else {
    res.status(400).json({ error: "days or expiryDate required" }); return;
  }

  const [updated] = await db.update(usersTable)
    .set({ subscriptionStatus: "active", subscriptionExpiresAt: newExpiry })
    .where(eq(usersTable.id, targetId))
    .returning({ id: usersTable.id, subscriptionExpiresAt: usersTable.subscriptionExpiresAt });

  if (!updated) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ ok: true, subscriptionExpiresAt: updated.subscriptionExpiresAt?.toISOString() });
});

router.post("/admin/users/:id/reset-account", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "*");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const trialExpiry = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  await db.update(usersTable)
    .set({
      subscriptionStatus: "inactive",
      subscriptionExpiresAt: null,
      activationKeyUsed: null,
      trialExpiresAt: trialExpiry,
      level: "beginner",
      bannedAt: null,
    })
    .where(eq(usersTable.id, targetId));

  res.json({ ok: true, message: "Account reset to trial state" });
});

router.delete("/admin/users/:id/clear-support", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "support.write");
  if (!admin) return;

  const targetId = parseInt(req.params.id, 10);
  if (isNaN(targetId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const threads = await db
    .select({ id: supportThreadsTable.id })
    .from(supportThreadsTable)
    .where(eq(supportThreadsTable.userId, targetId));

  for (const t of threads) {
    await db.delete(supportMessagesTable).where(eq(supportMessagesTable.threadId, t.id));
    await db.delete(supportThreadsTable).where(eq(supportThreadsTable.id, t.id));
  }

  res.json({ ok: true, cleared: threads.length });
});

router.post("/admin/users/activate-all", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const { days = 30 } = req.body ?? {};
  const d = parseInt(String(days), 10);
  if (isNaN(d) || d < 1 || d > 3650) { res.status(400).json({ error: "days must be 1–3650" }); return; }

  const expiresAt = new Date(Date.now() + d * 24 * 60 * 60 * 1000);
  const result = await db
    .update(usersTable)
    .set({ subscriptionStatus: "active", subscriptionExpiresAt: expiresAt })
    .returning({ id: usersTable.id });

  res.json({ ok: true, activated: result.length, expiresAt: expiresAt.toISOString() });
});

/* ─── ADMIN CHAT ─── */
router.get("/admin/chat", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.read");
  if (!admin) return;

  const msgs = await db
    .select()
    .from(adminMessagesTable)
    .orderBy(adminMessagesTable.createdAt)
    .limit(200);

  res.json(msgs.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })));
});

router.post("/admin/chat", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.read");
  if (!admin) return;

  const { content } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content required" }); return;
  }

  const [sender] = await db.select({ username: usersTable.username }).from(usersTable).where(eq(usersTable.id, admin.userId));
  const senderName = sender?.username ?? "Admin";

  const [msg] = await db
    .insert(adminMessagesTable)
    .values({ senderId: admin.userId, senderName, content: content.trim() })
    .returning();

  res.status(201).json({ ...msg!, createdAt: msg!.createdAt.toISOString() });
});

/* ─── RBAC INFO ─── */
router.get("/admin/rbac/roles", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.read");
  if (!admin) return;

  res.json({
    roles: Object.entries(ADMIN_ROLES).map(([key, val]) => ({
      key,
      label: val.label,
      permissions: val.permissions,
    })),
  });
});

/* ─── ANALYTICS / REVENUE OVERVIEW ─── */
router.get("/admin/analytics", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "users.read");
  if (!admin) return;

  const now = new Date();
  const allUsers = await db
    .select({
      id: usersTable.id,
      subscriptionStatus: usersTable.subscriptionStatus,
      subscriptionExpiresAt: usersTable.subscriptionExpiresAt,
      trialExpiresAt: usersTable.trialExpiresAt,
      activationKeyUsed: usersTable.activationKeyUsed,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable);

  const totalUsers = allUsers.length;
  let activeCount = 0, trialCount = 0, inactiveCount = 0, expiredCount = 0;
  let revenueEstimate = 0;

  for (const u of allUsers) {
    const paidActive = u.subscriptionStatus === "active" && u.subscriptionExpiresAt != null && u.subscriptionExpiresAt > now;
    const trialActive = !paidActive && u.trialExpiresAt != null && u.trialExpiresAt > now;
    if (paidActive) { activeCount++; revenueEstimate += 1.99; }
    else if (trialActive) trialCount++;
    else if (u.subscriptionStatus === "active" && u.subscriptionExpiresAt != null && u.subscriptionExpiresAt <= now) expiredCount++;
    else inactiveCount++;
  }

  const usedCodes = await db
    .select({ id: subscriptionCodesTable.id, durationDays: subscriptionCodesTable.durationDays })
    .from(subscriptionCodesTable)
    .where(eq(subscriptionCodesTable.isUsed, true));

  const totalCodeRevenue = usedCodes.reduce((acc, c) => {
    if (c.durationDays <= 30) return acc + 1.99;
    if (c.durationDays <= 90) return acc + 4.99;
    return acc + 9.99;
  }, 0);

  const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const newUsersThisMonth = allUsers.filter(u => u.createdAt > last30Days).length;

  const pendingRequests = await db
    .select({ id: paymentRequestsTable.id })
    .from(paymentRequestsTable)
    .where(eq(paymentRequestsTable.status, "pending"));

  res.json({
    totalUsers,
    activeCount,
    trialCount,
    inactiveCount,
    expiredCount,
    revenueEstimate: Math.round(revenueEstimate * 100) / 100,
    totalCodeRevenue: Math.round(totalCodeRevenue * 100) / 100,
    totalCodesUsed: usedCodes.length,
    newUsersThisMonth,
    pendingPaymentRequests: pendingRequests.length,
  });
});

/* ─── PAYMENT REQUESTS ─── */
router.get("/admin/payment-requests", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.read");
  if (!admin) return;

  const requests = await db
    .select({
      id: paymentRequestsTable.id,
      userId: paymentRequestsTable.userId,
      planId: paymentRequestsTable.planId,
      durationDays: paymentRequestsTable.durationDays,
      amount: paymentRequestsTable.amount,
      paymentMethod: paymentRequestsTable.paymentMethod,
      paymentReference: paymentRequestsTable.paymentReference,
      notes: paymentRequestsTable.notes,
      proofImage: paymentRequestsTable.proofImage,
      userPhone: paymentRequestsTable.userPhone,
      status: paymentRequestsTable.status,
      reviewedAt: paymentRequestsTable.reviewedAt,
      createdAt: paymentRequestsTable.createdAt,
      username: usersTable.username,
      email: usersTable.email,
    })
    .from(paymentRequestsTable)
    .leftJoin(usersTable, eq(paymentRequestsTable.userId, usersTable.id))
    .orderBy(desc(paymentRequestsTable.createdAt))
    .limit(100);

  res.json(requests.map(r => ({
    ...r,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  })));
});

router.post("/admin/payment-requests/:id/approve", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const reqId = parseInt(req.params.id, 10);
  if (isNaN(reqId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [pr] = await db.select().from(paymentRequestsTable).where(eq(paymentRequestsTable.id, reqId));
  if (!pr) { res.status(404).json({ error: "Request not found" }); return; }
  if (pr.status !== "pending") { res.status(400).json({ error: "Request already reviewed" }); return; }

  const now = new Date();
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + pr.durationDays);

  await db.update(usersTable)
    .set({ subscriptionStatus: "active", subscriptionExpiresAt: expiresAt, subNotifiedExpiringSoon: null, subNotifiedExpired: null })
    .where(eq(usersTable.id, pr.userId));

  await db.update(paymentRequestsTable)
    .set({ status: "approved", reviewedBy: admin.userId, reviewedAt: now })
    .where(eq(paymentRequestsTable.id, reqId));

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, pr.userId));
  if (user?.email) {
    sendSubscriptionActivated(user.email, user.username, expiresAt, pr.durationDays).catch(console.error);
  }

  res.json({ ok: true, expiresAt: expiresAt.toISOString() });
});

router.post("/admin/payment-requests/:id/reject", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "subscriptions.write");
  if (!admin) return;

  const reqId = parseInt(req.params.id, 10);
  if (isNaN(reqId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [pr] = await db.select().from(paymentRequestsTable).where(eq(paymentRequestsTable.id, reqId));
  if (!pr) { res.status(404).json({ error: "Request not found" }); return; }
  if (pr.status !== "pending") { res.status(400).json({ error: "Request already reviewed" }); return; }

  await db.update(paymentRequestsTable)
    .set({ status: "rejected", reviewedBy: admin.userId, reviewedAt: new Date() })
    .where(eq(paymentRequestsTable.id, reqId));

  res.json({ ok: true });
});

/* ─── BROADCAST EMAIL ─── */
router.post("/admin/broadcast", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "*");
  if (!admin) return;
  const { subject, message } = req.body ?? {};
  if (!subject?.trim() || !message?.trim()) {
    res.status(400).json({ error: "subject and message required" }); return;
  }
  const users = await db
    .select({ email: usersTable.email, username: usersTable.username })
    .from(usersTable);
  const targets = users.filter((u) => u.email);
  let sent = 0;
  for (const u of targets) {
    const ok = await sendBroadcastEmail(u.email!, u.username, subject.trim(), message.trim());
    if (ok) sent++;
  }
  await db.insert(userActivityLogsTable).values({
    userId: admin.userId,
    action: "broadcast_email",
    details: { subject, recipientCount: sent },
  } as any);
  res.json({ ok: true, sent, total: targets.length });
});

/* ─── ACTIVITY LOGS ─── */
router.get("/admin/activity-logs", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "activity.read");
  if (!admin) return;
  const logs = await db
    .select()
    .from(userActivityLogsTable)
    .orderBy(desc(userActivityLogsTable.createdAt))
    .limit(200);
  res.json(logs.map((l) => ({ ...l, createdAt: (l.createdAt as Date).toISOString() })));
});

/* ─── KEY LOOKUP ─── */
router.get("/admin/subscription-codes/lookup", async (req, res): Promise<void> => {
  const admin = await requireAdminWithPermission(req, res, "keys.read");
  if (!admin) return;
  const { code } = req.query as { code?: string };
  if (!code?.trim()) { res.status(400).json({ error: "code query param required" }); return; }
  const results = await db
    .select()
    .from(subscriptionCodesTable)
    .where(eq(subscriptionCodesTable.code, code.toUpperCase().trim()));
  res.json(results.map((c) => ({ ...c, usedAt: c.usedAt?.toISOString() ?? null, createdAt: c.createdAt.toISOString() })));
});

/* ─── PROMOTE TO ADMIN (secret endpoint) ─── */
router.post("/admin/make-admin", async (req, res): Promise<void> => {
  const secret = process.env.ADMIN_SECRET;
  const provided = req.headers["x-admin-secret"];
  if (!secret || provided !== secret) { res.status(403).json({ error: "Forbidden" }); return; }

  const { username, adminRole } = req.body ?? {};
  if (!username) { res.status(400).json({ error: "username required" }); return; }

  const validRoles = [null, "owner", "support", "moderator", "finance", "analyst"];
  const roleToSet = adminRole ?? "owner";
  if (!validRoles.includes(roleToSet)) { res.status(400).json({ error: "Invalid adminRole" }); return; }

  const [user] = await db
    .update(usersTable)
    .set({ role: "admin", adminRole: roleToSet })
    .where(eq(usersTable.username, username))
    .returning();

  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  res.json({ ok: true, id: user.id, username: user.username, role: user.role, adminRole: user.adminRole });
});

export default router;
