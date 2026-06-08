import { pgTable, text, serial, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const simulationsTable = pgTable("simulations", {
  id: serial("id").primaryKey(),
  assetName: text("asset_name").notNull(),
  assetType: text("asset_type").notNull().default("stock"),
  priceChange: real("price_change").notNull(),
  direction: text("direction").notNull().default("up"),
  description: text("description").notNull(),
  difficulty: text("difficulty").notNull().default("easy"),
  chartData: text("chart_data").notNull().default("[]"),
  correctAction: text("correct_action").notNull().default("wait"),
  explanation: text("explanation").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSimulationSchema = createInsertSchema(simulationsTable).omit({ id: true, createdAt: true });
export type InsertSimulation = z.infer<typeof insertSimulationSchema>;
export type Simulation = typeof simulationsTable.$inferSelect;
