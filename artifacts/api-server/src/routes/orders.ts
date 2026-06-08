import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { ordersTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router: IRouter = Router();

function requireAuth(req: any, res: any): number | null {
  const session = req.session as any;
  if (!session?.userId) { res.status(401).json({ error: "Not authenticated" }); return null; }
  return session.userId;
}

router.get("/orders/stats", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const orders = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.userId, userId));
  const total = orders.length;
  const delivered = orders.filter((o) => o.status === "delivered").length;
  const pending = orders.filter((o) => o.status === "pending").length;
  const processing = orders.filter((o) => o.status === "processing").length;
  res.json({ total, delivered, pending, processing });
});

router.get("/orders", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const orders = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.userId, userId))
    .orderBy(desc(ordersTable.createdAt));
  res.json(orders);
});

router.post("/orders", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const { customerName, phone, address, governorate, items, shippingFee } = req.body ?? {};
  if (!customerName || typeof customerName !== "string") {
    res.status(400).json({ error: "customerName required" }); return;
  }
  const [order] = await db
    .insert(ordersTable)
    .values({
      userId,
      customerName: customerName.trim(),
      phone: (phone ?? "").trim(),
      address: (address ?? "").trim(),
      governorate: (governorate ?? "").trim(),
      items: Array.isArray(items) ? items : [],
      shippingFee: Number(shippingFee) || 8,
      status: "pending",
      aiConfirmed: false,
    })
    .returning();
  res.status(201).json(order);
});

router.put("/orders/:id/status", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const { status } = req.body ?? {};
  const allowed = ["pending", "processing", "delivered"];
  if (!allowed.includes(status)) { res.status(400).json({ error: "Invalid status" }); return; }
  const existing = await db.select().from(ordersTable).where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId)));
  if (!existing[0]) { res.status(404).json({ error: "Not found" }); return; }
  const [updated] = await db
    .update(ordersTable)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId)))
    .returning();
  res.json(updated);
});

router.delete("/orders/:id", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const existing = await db.select().from(ordersTable).where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId)));
  if (!existing[0]) { res.status(404).json({ error: "Not found" }); return; }
  await db.delete(ordersTable).where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId)));
  res.json({ ok: true });
});

export default router;
