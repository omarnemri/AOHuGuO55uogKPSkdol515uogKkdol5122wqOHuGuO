import { pgTable, text, serial, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { supportThreadsTable } from "./support-threads";

export const supportMessagesTable = pgTable("support_messages", {
  id: serial("id").primaryKey(),
  threadId: integer("thread_id").notNull().references(() => supportThreadsTable.id),
  senderType: text("sender_type").notNull(),
  content: text("content").notNull(),
  readByAdmin: boolean("read_by_admin").notNull().default(false),
  readByUser: boolean("read_by_user").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SupportMessage = typeof supportMessagesTable.$inferSelect;
