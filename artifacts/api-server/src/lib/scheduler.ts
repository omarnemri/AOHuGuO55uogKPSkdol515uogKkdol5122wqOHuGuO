import { db, usersTable } from "@workspace/db";
import { and, isNotNull, lt, gt, isNull, or, sql } from "drizzle-orm";
import {
  sendSubscriptionExpiringSoon,
  sendSubscriptionExpired,
  isEmailConfigured,
} from "./email";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

async function checkExpiringSubscriptions(): Promise<void> {
  if (!isEmailConfigured()) return;

  const now = new Date();
  const in3Days = new Date(now.getTime() + THREE_DAYS_MS);
  const yesterday = new Date(now.getTime() - ONE_DAY_MS);

  try {
    const expiringUsers = await db
      .select()
      .from(usersTable)
      .where(
        and(
          isNotNull(usersTable.email),
          isNotNull(usersTable.subscriptionExpiresAt),
          lt(usersTable.subscriptionExpiresAt, in3Days),
          gt(usersTable.subscriptionExpiresAt, now),
          or(
            isNull(usersTable.subNotifiedExpiringSoon),
            lt(usersTable.subNotifiedExpiringSoon, yesterday)
          )
        )
      );

    for (const user of expiringUsers) {
      if (!user.email || !user.subscriptionExpiresAt) continue;

      const msLeft = user.subscriptionExpiresAt.getTime() - now.getTime();
      const daysLeft = Math.max(1, Math.ceil(msLeft / ONE_DAY_MS));

      const sent = await sendSubscriptionExpiringSoon(
        user.email,
        user.username,
        daysLeft,
        user.subscriptionExpiresAt
      );

      if (sent) {
        await db
          .update(usersTable)
          .set({ subNotifiedExpiringSoon: now })
          .where(sql`${usersTable.id} = ${user.id}`);
      }
    }

    if (expiringUsers.length > 0) {
      console.info(`[Scheduler] Expiry-soon emails: ${expiringUsers.length} users notified`);
    }
  } catch (err) {
    console.error("[Scheduler] Error checking expiring subscriptions:", err);
  }
}

async function checkExpiredSubscriptions(): Promise<void> {
  if (!isEmailConfigured()) return;

  const now = new Date();
  const twoDaysAgo = new Date(now.getTime() - 2 * ONE_DAY_MS);

  try {
    const expiredUsers = await db
      .select()
      .from(usersTable)
      .where(
        and(
          isNotNull(usersTable.email),
          isNotNull(usersTable.subscriptionExpiresAt),
          lt(usersTable.subscriptionExpiresAt, now),
          or(
            isNull(usersTable.subNotifiedExpired),
            lt(usersTable.subNotifiedExpired, twoDaysAgo)
          )
        )
      );

    for (const user of expiredUsers) {
      if (!user.email) continue;

      if (user.subscriptionStatus === "active") {
        await db
          .update(usersTable)
          .set({ subscriptionStatus: "inactive" })
          .where(sql`${usersTable.id} = ${user.id}`);
      }

      const sent = await sendSubscriptionExpired(user.email, user.username);

      if (sent) {
        await db
          .update(usersTable)
          .set({ subNotifiedExpired: now })
          .where(sql`${usersTable.id} = ${user.id}`);
      }
    }

    if (expiredUsers.length > 0) {
      console.info(`[Scheduler] Expired emails: ${expiredUsers.length} users notified`);
    }
  } catch (err) {
    console.error("[Scheduler] Error checking expired subscriptions:", err);
  }
}

let schedulerInterval: ReturnType<typeof setInterval> | null = null;

export function startScheduler(): void {
  if (schedulerInterval) return;

  const CHECK_INTERVAL_MS = 60 * 60 * 1000;

  const run = async () => {
    await checkExpiringSubscriptions();
    await checkExpiredSubscriptions();
  };

  run().catch(console.error);
  schedulerInterval = setInterval(() => run().catch(console.error), CHECK_INTERVAL_MS);

  console.info("[Scheduler] Started — subscription checks every hour");
}

export function stopScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
}
