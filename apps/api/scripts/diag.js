import { db } from "../db.js";
import { users, instances } from "../schema.js";
import { eq, sql } from "drizzle-orm";

async function diag() {
  const allUsers = await db.select().from(users);
  console.log(`Total users: ${allUsers.length}`);

  for (const user of allUsers) {
    const instCountResult = await db.execute(
      sql`SELECT COUNT(*) as count FROM instances WHERE user_id = ${user.id}`,
    );
    const count = instCountResult.rows[0].count;
    console.log(`User: ${user.wallet_address} (${user.id})`);
    console.log(`  Balance: ${user.balance}`);
    console.log(`  Instances in DB: ${count}`);

    const userInstances = await db
      .select()
      .from(instances)
      .where(eq(instances.user_id, user.id));
    console.log(`  Instance IDs: ${userInstances.map((i) => i.id).join(", ")}`);
  }

  const orphans = await db.execute(
    sql`SELECT * FROM instances WHERE user_id NOT IN (SELECT id FROM users)`,
  );
  console.log(`Orphaned instances: ${orphans.rowCount}`);

  process.exit(0);
}

diag().catch(console.error);
