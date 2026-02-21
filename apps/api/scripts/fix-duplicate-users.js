import { db } from "../db.js";
import { users, instances } from "../schema.js";
import { sql, eq } from "drizzle-orm";

/**
 * Script to:
 * 1. Detect duplicate users by lower(wallet_address)
 * 2. Optionally merge duplicates (move instances to a primary user, delete extras)
 * 3. Add a unique index on lower(wallet_address) to prevent future duplicates
 *
 * Usage:
 *   node apps/api/scripts/fix-duplicate-users.js          # dry run (no changes)
 *   FIX_DUPLICATE_USERS=1 node apps/api/scripts/fix-duplicate-users.js   # apply fixes
 */

async function main() {
  const applyFixes = process.env.FIX_DUPLICATE_USERS === "1";
  console.log(
    `Scanning for duplicate users by wallet_address (applyFixes=${applyFixes})`,
  );

  // 1) Find duplicate wallet addresses (case-insensitive)
  const dupRows = await db.execute(sql`
    SELECT lower(wallet_address) AS wallet_lower, COUNT(*) AS cnt
    FROM users
    WHERE wallet_address IS NOT NULL
    GROUP BY lower(wallet_address)
    HAVING COUNT(*) > 1
    ORDER BY wallet_lower;
  `);

  if (dupRows.rowCount === 0) {
    console.log("No duplicate users found.");
  } else {
    console.log(`Found ${dupRows.rowCount} duplicate wallet group(s).`);
  }

  for (const row of dupRows.rows) {
    const walletLower = row.wallet_lower;
    console.log(`\n=== Wallet: ${walletLower} ===`);

    // Get all user records for this wallet
    const theseUsers = await db.execute(sql`
      SELECT *
      FROM users
      WHERE lower(wallet_address) = ${walletLower}
      ORDER BY created_at ASC;
    `);

    // For each user, count instances
    const withCounts = [];
    for (const u of theseUsers.rows) {
      const instCountRes = await db.execute(sql`
        SELECT COUNT(*)::int AS count
        FROM instances
        WHERE user_id = ${u.id};
      `);
      const instCount = instCountRes.rows[0]?.count ?? 0;
      withCounts.push({ user: u, instCount });
      console.log(
        `User id=${u.id}, wallet=${u.wallet_address}, instances=${instCount}, created_at=${u.created_at}`,
      );
    }

    // Choose primary: user with most instances, tie-breaker = oldest created_at
    const primary = withCounts
      .slice()
      .sort((a, b) => {
        if (b.instCount !== a.instCount) return b.instCount - a.instCount;
        return new Date(a.user.created_at) - new Date(b.user.created_at);
      })[0];

    console.log(`Primary user chosen: ${primary.user.id}`);

    const toDelete = withCounts
      .filter((uc) => uc.user.id !== primary.user.id)
      .map((uc) => uc.user);

    if (!applyFixes) {
      console.log(
        "Dry run: would move instances from the following users to primary and then delete them:",
      );
      for (const u of toDelete) {
        console.log(`  - ${u.id}`);
      }
      continue;
    }

    // 2) Apply merge inside a transaction
    await db.transaction(async (tx) => {
      // Move instances
      for (const u of toDelete) {
        console.log(`  Moving instances from user ${u.id} -> ${primary.user.id}`);
        await tx
          .update(instances)
          .set({ user_id: primary.user.id })
          .where(eq(instances.user_id, u.id));
      }

      // Delete duplicate users one by one (simpler than array casts)
      for (const u of toDelete) {
        console.log(`  Deleting duplicate user: ${u.id}`);
        await tx.delete(users).where(eq(users.id, u.id));
      }
    });
  }

  if (applyFixes) {
    console.log("\nCreating unique index on lower(wallet_address) (if missing)...");
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS users_wallet_lower_unique
      ON users (lower(wallet_address));
    `);
  } else {
    console.log(
      "\nDry run complete. To apply fixes, re-run with FIX_DUPLICATE_USERS=1",
    );
  }

  console.log("Done.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Error in fix-duplicate-users script:", err);
  process.exit(1);
});

