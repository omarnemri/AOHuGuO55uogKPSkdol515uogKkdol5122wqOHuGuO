import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";

export const userActivityLogsTable = pgTable("user_activity_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  action: text("action").notNull(),
  metadata: text("metadata"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UserActivityLog = typeof userActivityLogsTable.$inferSelect;
