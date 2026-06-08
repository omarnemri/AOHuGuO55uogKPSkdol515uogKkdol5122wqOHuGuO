import { Router, type IRouter } from "express";
import { db, usersTable, supportThreadsTable, supportMessagesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function requireAuth(req: any, res: any): number | null {
  const session = req.session as any;
  if (!session?.userId) { res.status(401).json({ error: "Not authenticated" }); return null; }
  return session.userId;
}

async function isAdmin(userId: number): Promise<boolean> {
  const [user] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, userId));
  return user?.role === "admin";
}

/* ─── USER: get/create their support thread ─── */
router.get("/support/thread", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  let [thread] = await db
    .select()
    .from(supportThreadsTable)
    .where(eq(supportThreadsTable.userId, userId))
    .orderBy(desc(supportThreadsTable.createdAt))
    .limit(1);

  if (!thread) {
    [thread] = await db
      .insert(supportThreadsTable)
      .values({ userId, subject: "Support Chat" })
      .returning();
  }

  const msgs = await db
    .select()
    .from(supportMessagesTable)
    .where(eq(supportMessagesTable.threadId, thread!.id))
    .orderBy(supportMessagesTable.createdAt);

  await db
    .update(supportMessagesTable)
    .set({ readByUser: true })
    .where(and(
      eq(supportMessagesTable.threadId, thread!.id),
      eq(supportMessagesTable.senderType, "admin")
    ));

  res.json({ thread, messages: msgs });
});

router.post("/support/thread/messages", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  const { content } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content required" }); return;
  }
  if (content.trim().length > 4000) {
    res.status(400).json({ error: "Message too long" }); return;
  }

  let [thread] = await db
    .select()
    .from(supportThreadsTable)
    .where(eq(supportThreadsTable.userId, userId))
    .orderBy(desc(supportThreadsTable.createdAt))
    .limit(1);

  if (!thread) {
    [thread] = await db
      .insert(supportThreadsTable)
      .values({ userId, subject: "Support Chat" })
      .returning();
  }

  await db
    .update(supportThreadsTable)
    .set({ updatedAt: new Date(), status: "open" })
    .where(eq(supportThreadsTable.id, thread!.id));

  const [msg] = await db
    .insert(supportMessagesTable)
    .values({ threadId: thread!.id, senderType: "user", content: content.trim() })
    .returning();

  res.status(201).json(msg);
});

router.get("/support/thread/unread", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  const [thread] = await db
    .select()
    .from(supportThreadsTable)
    .where(eq(supportThreadsTable.userId, userId))
    .limit(1);

  if (!thread) { res.json({ count: 0 }); return; }

  const msgs = await db
    .select()
    .from(supportMessagesTable)
    .where(and(
      eq(supportMessagesTable.threadId, thread.id),
      eq(supportMessagesTable.senderType, "admin"),
      eq(supportMessagesTable.readByUser, false)
    ));

  res.json({ count: msgs.length });
});

/* ─── ADMIN: support thread management ─── */
router.get("/admin/support/threads", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  if (!(await isAdmin(userId))) { res.status(403).json({ error: "Forbidden" }); return; }

  const threads = await db
    .select({
      id: supportThreadsTable.id,
      userId: supportThreadsTable.userId,
      username: usersTable.username,
      subject: supportThreadsTable.subject,
      status: supportThreadsTable.status,
      createdAt: supportThreadsTable.createdAt,
      updatedAt: supportThreadsTable.updatedAt,
    })
    .from(supportThreadsTable)
    .innerJoin(usersTable, eq(supportThreadsTable.userId, usersTable.id))
    .orderBy(desc(supportThreadsTable.updatedAt));

  const threadsWithUnread = await Promise.all(
    threads.map(async (t) => {
      const unread = await db
        .select()
        .from(supportMessagesTable)
        .where(and(
          eq(supportMessagesTable.threadId, t.id),
          eq(supportMessagesTable.senderType, "user"),
          eq(supportMessagesTable.readByAdmin, false)
        ));
      return { ...t, unreadCount: unread.length };
    })
  );

  res.json(threadsWithUnread);
});

router.get("/admin/support/threads/:id/messages", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  if (!(await isAdmin(userId))) { res.status(403).json({ error: "Forbidden" }); return; }

  const threadId = parseInt(req.params.id, 10);
  if (isNaN(threadId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const msgs = await db
    .select()
    .from(supportMessagesTable)
    .where(eq(supportMessagesTable.threadId, threadId))
    .orderBy(supportMessagesTable.createdAt);

  await db
    .update(supportMessagesTable)
    .set({ readByAdmin: true })
    .where(and(
      eq(supportMessagesTable.threadId, threadId),
      eq(supportMessagesTable.senderType, "user")
    ));

  res.json(msgs);
});

router.post("/admin/support/threads/:id/messages", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  if (!(await isAdmin(userId))) { res.status(403).json({ error: "Forbidden" }); return; }

  const threadId = parseInt(req.params.id, 10);
  if (isNaN(threadId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { content } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content required" }); return;
  }

  await db
    .update(supportThreadsTable)
    .set({ updatedAt: new Date() })
    .where(eq(supportThreadsTable.id, threadId));

  const [msg] = await db
    .insert(supportMessagesTable)
    .values({ threadId, senderType: "admin", content: content.trim() })
    .returning();

  res.status(201).json(msg);
});

router.put("/admin/support/threads/:id/status", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  if (!(await isAdmin(userId))) { res.status(403).json({ error: "Forbidden" }); return; }

  const threadId = parseInt(req.params.id, 10);
  if (isNaN(threadId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { status } = req.body ?? {};
  if (!["open", "closed"].includes(status)) {
    res.status(400).json({ error: "status must be open or closed" }); return;
  }

  await db
    .update(supportThreadsTable)
    .set({ status, updatedAt: new Date() })
    .where(eq(supportThreadsTable.id, threadId));

  res.json({ ok: true, status });
});

router.post("/admin/make-admin", async (req, res): Promise<void> => {
  const secret = process.env.ADMIN_SECRET;
  const provided = req.headers["x-admin-secret"];
  if (!secret || provided !== secret) { res.status(403).json({ error: "Forbidden" }); return; }

  const { username } = req.body ?? {};
  if (!username) { res.status(400).json({ error: "username required" }); return; }

  const [user] = await db
    .update(usersTable)
    .set({ role: "admin" })
    .where(eq(usersTable.username, username))
    .returning();

  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ ok: true, id: user.id, username: user.username, role: user.role });
});

export default router;
