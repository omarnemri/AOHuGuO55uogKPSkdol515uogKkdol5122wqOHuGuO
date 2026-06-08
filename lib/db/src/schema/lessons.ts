import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const lessonsTable = pgTable("lessons", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  level: text("level").notNull().default("beginner"),
  topic: text("topic").notNull(),
  content: text("content").notNull(),
  examples: text("examples").notNull().default(""),
  riskAdvice: text("risk_advice").notNull().default(""),
  commonMistakes: text("common_mistakes").notNull().default(""),
  practicalSteps: text("practical_steps").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLessonSchema = createInsertSchema(lessonsTable).omit({ id: true, createdAt: true });
export type InsertLesson = z.infer<typeof insertLessonSchema>;
export type Lesson = typeof lessonsTable.$inferSelect;
