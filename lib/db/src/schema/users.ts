import { pgTable, text, serial, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const ADMIN_ROLES = ["owner", "support", "moderator", "finance", "analyst"] as const;
export type AdminRole = typeof ADMIN_ROLES[number];

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull(),
  password: text("password").notNull(),
  email: text("email").unique(),
  emailVerified: text("email_verified").default("false"),
  role: text("role").notNull().default("user"),
  adminRole: text("admin_role"),
  level: text("level").notNull().default("beginner"),
  subscriptionStatus: text("subscription_status").notNull().default("inactive"),
  subscriptionExpiresAt: timestamp("subscription_expires_at", { withTimezone: true }),
  trialExpiresAt: timestamp("trial_expires_at", { withTimezone: true }),
  activationKeyUsed: text("activation_key_used"),
  subNotifiedExpiringSoon: timestamp("sub_notified_expiring_soon", { withTimezone: true }),
  subNotifiedExpired: timestamp("sub_notified_expired", { withTimezone: true }),
  bannedAt: timestamp("banned_at", { withTimezone: true }),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  phoneNumber: text("phone_number"),
  phoneVerified: boolean("phone_verified").notNull().default(false),
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  recoveryCodeHash: text("recovery_code_hash"),
  profilePhoto: text("profile_photo"),
  biometricToken: text("biometric_token"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
