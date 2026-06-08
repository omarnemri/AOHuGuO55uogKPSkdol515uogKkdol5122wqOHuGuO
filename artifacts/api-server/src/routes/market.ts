import { Router, type IRouter } from "express";

const router: IRouter = Router();

interface ProductData {
  name: string;
  nameAr: string;
  symbol: string;
  price: number;
  prevClose: number;
  change: number;
  changeAbs: number;
}

const TRENDING_PRODUCTS: { symbol: string; name: string; nameAr: string; base: number }[] = [
  { symbol: "TSHIRT", name: "Oversized T-shirt", nameAr: "تيشيرت أوفرسايز", base: 26.32 },
  { symbol: "PANTS", name: "Baggy Pants", nameAr: "بنطلون باقي", base: 50.36 },
  { symbol: "SHOES", name: "Classic Shoes", nameAr: "أحذية كلاسيك", base: 85.32 },
];

function getProductMetrics(symbol: string, base: number): { price: number; change: number } {
  const now = Date.now();
  const bucket = Math.floor(now / 600000);
  const seed = symbol.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const noise = Math.abs(Math.sin(bucket * 0.13 + seed) * 8.5 + Math.cos(bucket * 0.09 + seed * 0.7) * 4.2);
  const price = parseFloat((base * (1 + noise / 200)).toFixed(2));
  const change = parseFloat((noise * 0.8 + 2.5).toFixed(2));
  return { price, change };
}

router.get("/market/prices", async (_req, res): Promise<void> => {
  const results: ProductData[] = TRENDING_PRODUCTS.map((product) => {
    const { price, change } = getProductMetrics(product.symbol, product.base);
    return {
      name: product.name,
      nameAr: product.nameAr,
      symbol: product.symbol,
      price,
      prevClose: parseFloat((price / (1 + change / 100)).toFixed(2)),
      change,
      changeAbs: parseFloat((price - price / (1 + change / 100)).toFixed(2)),
    };
  });

  res.json(results);
});

export default router;
