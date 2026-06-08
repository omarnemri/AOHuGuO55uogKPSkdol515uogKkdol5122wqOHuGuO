import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function requireAuth(req: any, res: any): number | null {
  const session = req.session as any;
  if (!session?.userId) { res.status(401).json({ error: "Not authenticated" }); return null; }
  return session.userId;
}

router.get("/products", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const products = await db
    .select()
    .from(productsTable)
    .where(eq(productsTable.userId, userId))
    .orderBy(productsTable.createdAt);
  res.json(products);
});

router.post("/products", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const { name, nameAr, description, price, costPrice, stock, sku, variants, category, shippingFee } = req.body ?? {};
  if (!name || typeof name !== "string") { res.status(400).json({ error: "name required" }); return; }
  const [product] = await db
    .insert(productsTable)
    .values({
      userId,
      name: name.trim(),
      nameAr: (nameAr ?? name).trim(),
      description: description ?? "",
      price: Number(price) || 0,
      costPrice: Number(costPrice) || 0,
      stock: Number(stock) || 0,
      sku: sku ?? "",
      variants: variants ?? "",
      category: category ?? "",
      shippingFee: Number(shippingFee) || 8,
      stockOut: false,
      totalSold: 0,
    })
    .returning();
  res.status(201).json(product);
});

router.put("/products/:id", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const existing = await db.select().from(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, userId)));
  if (!existing[0]) { res.status(404).json({ error: "Not found" }); return; }
  const { name, nameAr, description, price, costPrice, stock, sku, variants, category, shippingFee, stockOut } = req.body ?? {};
  const updates: Record<string, any> = { updatedAt: new Date() };
  if (name !== undefined) updates.name = String(name).trim();
  if (nameAr !== undefined) updates.nameAr = String(nameAr).trim();
  if (description !== undefined) updates.description = String(description);
  if (price !== undefined) updates.price = Number(price) || 0;
  if (costPrice !== undefined) updates.costPrice = Number(costPrice) || 0;
  if (stock !== undefined) updates.stock = Number(stock) || 0;
  if (sku !== undefined) updates.sku = String(sku);
  if (variants !== undefined) updates.variants = String(variants);
  if (category !== undefined) updates.category = String(category);
  if (shippingFee !== undefined) updates.shippingFee = Number(shippingFee) || 8;
  if (stockOut !== undefined) updates.stockOut = Boolean(stockOut);
  const [updated] = await db.update(productsTable).set(updates).where(and(eq(productsTable.id, id), eq(productsTable.userId, userId))).returning();
  res.json(updated);
});

router.delete("/products/:id", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const existing = await db.select().from(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, userId)));
  if (!existing[0]) { res.status(404).json({ error: "Not found" }); return; }
  await db.delete(productsTable).where(and(eq(productsTable.id, id), eq(productsTable.userId, userId)));
  res.json({ ok: true });
});

router.get("/products/stats", async (req, res): Promise<void> => {
  const userId = requireAuth(req, res);
  if (!userId) return;
  const products = await db.select().from(productsTable).where(eq(productsTable.userId, userId));
  const totalStock = products.reduce((s, p) => s + p.stock, 0);
  const totalSold = products.reduce((s, p) => s + p.totalSold, 0);
  const activeProducts = products.filter(p => !p.stockOut).length;
  const stockOutProducts = products.filter(p => p.stockOut || p.stock === 0).length;
  res.json({ totalStock, totalSold, activeProducts, stockOutProducts, totalProducts: products.length });
});

export default router;
