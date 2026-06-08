import { pgTable, text, serial, integer, boolean, timestamp, numeric } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const paymentsTable = pgTable("payments", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  provider: text("provider").notNull(),
  externalId: text("external_id"),
  idempotencyKey: text("idempotency_key").unique(),
  planId: text("plan_id").notNull(),
  durationDays: integer("duration_days").notNull(),
  amountUsd: text("amount_usd").notNull(),
  currency: text("currency").notNull().default("USD"),
  status: text("status").notNull().default("pending"),
  webhookVerified: boolean("webhook_verified").notNull().default(false),
  metadata: text("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});

export type Payment = typeof paymentsTable.$inferSelect;
