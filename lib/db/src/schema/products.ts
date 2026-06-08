import { pgTable, text, serial, timestamp, boolean, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const productsTable = pgTable("products", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull().default(""),
  description: text("description").default(""),
  price: real("price").notNull().default(0),
  costPrice: real("cost_price").default(0),
  stock: integer("stock").notNull().default(0),
  stockOut: boolean("stock_out").notNull().default(false),
  sku: text("sku").default(""),
  variants: text("variants").default(""),
  category: text("category").default(""),
  shippingFee: real("shipping_fee").default(8),
  totalSold: integer("total_sold").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertProductSchema = createInsertSchema(productsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof productsTable.$inferSelect;
