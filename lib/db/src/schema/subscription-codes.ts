import { pgTable, text, serial, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const subscriptionCodesTable = pgTable("subscription_codes", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  durationDays: integer("duration_days").notNull().default(30),
  isUsed: boolean("is_used").notNull().default(false),
  usedBy: integer("used_by").references(() => usersTable.id),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SubscriptionCode = typeof subscriptionCodesTable.$inferSelect;
