import { db } from "../db.js";
import { sql } from "drizzle-orm";

/**
 * One-off migration script to:
 * 1. Add deposits.description column (TEXT DEFAULT '')
 * 2. Create unique index on lower(wallet_address) for users
 *
 * Usage:
 *   cd apps/api
 *   node scripts/migrate-deposits-description-and-wallet-unique.js
 */

async function main() {
  console.log("Running migration: deposits.description + users wallet unique index");

  // 1) Add description column to deposits (if missing)
  console.log("- Adding description column to deposits (if not exists)...");
  await db.execute(sql`
    ALTER TABLE deposits
    ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
  `);
  console.log("  ✔ deposits.description ensured");

  // 2) Create case-insensitive unique index on wallet_address
  console.log("- Creating unique index users_wallet_lower_unique (if not exists)...");
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS users_wallet_lower_unique
    ON users (lower(wallet_address));
  `);
  console.log("  ✔ users_wallet_lower_unique ensured");

  console.log("Migration completed successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});

