import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const lessonProgressTable = pgTable("lesson_progress", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  lessonId: integer("lesson_id").notNull(),
  score: integer("score"),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const simulationProgressTable = pgTable("simulation_progress", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  simulationId: integer("simulation_id").notNull(),
  action: text("action").notNull(),
  isCorrect: text("is_correct").notNull().default("false"),
  score: integer("score").notNull().default(0),
  playedAt: timestamp("played_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLessonProgressSchema = createInsertSchema(lessonProgressTable).omit({ id: true, completedAt: true });
export type InsertLessonProgress = z.infer<typeof insertLessonProgressSchema>;
export type LessonProgress = typeof lessonProgressTable.$inferSelect;

export const insertSimulationProgressSchema = createInsertSchema(simulationProgressTable).omit({ id: true, playedAt: true });
export type InsertSimulationProgress = z.infer<typeof insertSimulationProgressSchema>;
export type SimulationProgress = typeof simulationProgressTable.$inferSelect;
