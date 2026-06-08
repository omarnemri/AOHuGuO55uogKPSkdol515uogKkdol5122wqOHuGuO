import { pgTable, text, serial, timestamp, boolean, integer, real, jsonb } from "drizzle-orm/pg-core";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  customerName: text("customer_name").notNull(),
  phone: text("phone").notNull().default(""),
  address: text("address").notNull().default(""),
  governorate: text("governorate").notNull().default(""),
  items: jsonb("items").notNull().default([]),
  shippingFee: real("shipping_fee").notNull().default(8),
  status: text("status").notNull().default("pending"),
  aiConfirmed: boolean("ai_confirmed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Order = typeof ordersTable.$inferSelect;
export type InsertOrder = typeof ordersTable.$inferInsert;
