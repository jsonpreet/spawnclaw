import { config } from "dotenv";
import { existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envDir = resolve(__dirname);
const envFile = existsSync(resolve(envDir, ".env.local"))
  ? ".env.local"
  : ".env";
config({ path: resolve(envDir, envFile) });

import { drizzle } from "drizzle-orm/node-postgres";
import { eq, and, desc, count, sum, sql } from "drizzle-orm";
import { Pool } from "pg";
import {
  users,
  instances,
  instancesChannels,
  payments,
  deposits,
  providers,
  settings,
  aiProviders,
  channels,
  creditPackages,
  creditTransactions,
  coupons,
  couponRedemptions,
  instancePackages,
  openrouterKeys,
  aiUsageRecords,
  userWallets,
} from "./schema.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const pool = new Pool({ connectionString });
export const db = drizzle({ client: pool });

export function toCamel(obj) {
  if (obj === null || obj === undefined) return obj;
  if (obj instanceof Date) return obj; // preserve Date objects
  if (Array.isArray(obj)) return obj.map(toCamel);
  if (typeof obj !== "object") return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camel] = toCamel(v);
  }
  return out;
}

export async function getUserByWalletOrId(walletOrId) {
  // Normalize to lowercase for wallet address lookup
  const normalizedWallet = walletOrId?.toLowerCase();

  // UUID format check — avoid Postgres cast error when walletOrId is a hex wallet address
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      walletOrId,
    );
  if (isUuid) {
    const byId = await db
      .select()
      .from(users)
      .where(eq(users.id, walletOrId))
      .limit(1);
    if (byId.length > 0) return byId[0];
  }
  const byWallet = await db
    .select()
    .from(users)
    .where(sql`lower(${users.wallet_address}) = ${normalizedWallet}`)
    .limit(1);
  return byWallet[0] ?? null;
}

export async function getInstancesByUserId(userId) {
  const rows = await db
    .select({
      id: instances.id,
      activator: instances.activator,
      name: instances.name,
      channel: instances.channel,
      selected_models: instances.selected_models,
      gateway_endpoint: instances.gateway_endpoint,
      gateway_token: instances.gateway_token,
      status: instances.status,
      memory: instances.memory,
      cpus: instances.cpus,
      provider_id: instances.provider_id,
      server_ip: instances.server_ip,
      created_at: instances.created_at,
      updated_at: instances.updated_at,
    })
    .from(instances)
    .where(eq(instances.user_id, userId))
    .orderBy(desc(instances.created_at));
  return rows.map((row) => toCamel(row));
}

export async function getInstanceByIdAndUser(id, userId) {
  const rows = await db
    .select()
    .from(instances)
    .where(and(eq(instances.id, id), eq(instances.user_id, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getInstanceGatewayInfo(id, userId) {
  const rows = await db
    .select({
      id: instances.id,
      gatewayEndpoint: instances.gateway_endpoint,
      gatewayToken: instances.gateway_token,
      status: instances.status,
    })
    .from(instances)
    .where(and(eq(instances.id, id), eq(instances.user_id, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getChannelsByInstanceId(instanceId) {
  const rows = await db
    .select({
      channel_type: instancesChannels.channel_type,
      allowlist: instancesChannels.allowlist,
    })
    .from(instancesChannels)
    .where(eq(instancesChannels.instance_id, instanceId));
  return rows;
}

export async function insertInstance(row) {
  await db.insert(instances).values(row);
}

export async function insertInstanceChannels(row) {
  await db.insert(instancesChannels).values(row);
}

export async function updateInstanceStatus(id, status) {
  await db
    .update(instances)
    .set({ status, updated_at: new Date() })
    .where(eq(instances.id, id));
}

export async function updateInstanceModels(id, models) {
  await db
    .update(instances)
    .set({ selected_models: JSON.stringify(models), updated_at: new Date() })
    .where(eq(instances.id, id));
}

/**
 * Delete an instance and its related rows (openrouter_keys, ai_usage_records).
 * instances_channels are removed by FK cascade.
 */
export async function deleteInstance(instanceId) {
  await db
    .delete(openrouterKeys)
    .where(eq(openrouterKeys.instance_id, instanceId));
  await db
    .delete(aiUsageRecords)
    .where(eq(aiUsageRecords.instance_id, instanceId));
  await db.delete(instances).where(eq(instances.id, instanceId));
}

export async function updateInstanceProvider(
  id,
  providerId,
  serverIp = null,
  providerInstanceId = null,
) {
  const updates = {
    provider_id: providerId,
    updated_at: new Date(),
  };
  if (serverIp) updates.server_ip = serverIp;
  if (providerInstanceId) updates.provider_instance_id = providerInstanceId;

  await db.update(instances).set(updates).where(eq(instances.id, id));
}

export async function updateInstanceName(id, name) {
  await db
    .update(instances)
    .set({ name, updated_at: new Date() })
    .where(eq(instances.id, id));
}

export async function insertPayment(row) {
  await db.insert(payments).values(row);
}

export async function getInstanceCount() {
  const result = await db.select({ count: count() }).from(instances);
  return Number(result[0]?.count ?? 0);
}

export async function updateUserBlock(userId, blocked, reason = null) {
  const updates = blocked
    ? { blocked_at: new Date(), blocked_reason: reason ?? null }
    : { blocked_at: null, blocked_reason: null };
  await db.update(users).set(updates).where(eq(users.id, userId));
}

export async function getUserBalance(userId) {
  const rows = await db
    .select({ balance: users.balance })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const balance = rows[0] ? Number(rows[0].balance ?? 0) : 0;
  return balance;
}

export async function getDepositByTxHash(txHash, tx = db) {
  const rows = await tx
    .select()
    .from(deposits)
    .where(eq(deposits.tx_hash, txHash))
    .limit(1);
  return rows[0] ?? null;
}

export async function getUserLedgerTotals(userId) {
  const depositResult = await db
    .select({ total: sum(deposits.amount) })
    .from(deposits)
    .where(eq(deposits.user_id, userId));

  const paymentResult = await db
    .select({ total: sum(payments.amount) })
    .from(payments)
    .where(eq(payments.user_id, userId));

  return {
    totalDeposits: Number(depositResult[0]?.total || 0),
    totalPayments: Number(paymentResult[0]?.total || 0),
  };
}

export async function insertDeposit(row, tx = db) {
  await tx.insert(deposits).values(row);
}

/**
 * Atomically increment user balance using SQL to prevent race conditions
 */
export async function incrementUserBalance(userId, amount, tx = db) {
  // Use atomic SQL UPDATE to prevent race conditions
  const result = await tx
    .update(users)
    .set({
      balance: sql`COALESCE(${users.balance}, '0')::numeric + ${String(amount)}::numeric`,
    })
    .where(eq(users.id, userId))
    .returning({ newBalance: users.balance });

  if (result.length === 0) {
    throw new Error("User not found");
  }

  return Number(result[0].newBalance);
}

/**
 * Atomically deduct user balance with check for sufficient funds
 * Uses row-level locking to prevent race conditions
 */
export async function deductUserBalance(userId, amount) {
  // First, check and deduct atomically using a CTE with FOR UPDATE
  const result = await db.execute(sql`
    UPDATE users
    SET balance = balance::numeric - ${String(amount)}::numeric
    WHERE id = ${userId}::uuid
      AND COALESCE(balance, '0')::numeric >= ${String(amount)}::numeric
    RETURNING balance
  `);

  if (result.rowCount === 0) {
    // Either user doesn't exist or insufficient balance
    const user = await db
      .select({ balance: users.balance })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (user.length === 0) {
      throw new Error("User not found");
    }
    const currentBalance = Number(user[0].balance ?? 0);
    throw new Error(
      `Insufficient balance. Current: $${currentBalance.toFixed(2)}, Required: $${amount.toFixed(2)}`,
    );
  }

  return Number(result.rows[0].balance);
}

export async function updateUserBalance(userId, balance) {
  await db
    .update(users)
    .set({ balance: String(balance), updated_at: new Date() })
    .where(eq(users.id, userId));
}

export async function ensureUserByWallet(walletAddress) {
  const normalized = walletAddress.toLowerCase();

  // Look up by lower(wallet_address) so we don't create duplicates
  const existing = await db
    .select()
    .from(users)
    .where(sql`lower(${users.wallet_address}) = ${normalized}`)
    .limit(1);
  if (existing[0]) return existing[0];
  const [user] = await db
    .insert(users)
    .values({ wallet_address: normalized })
    .returning();
  return user;
}

// =============================================
// Provider CRUD
// =============================================

export async function getAllProviders() {
  return db.select().from(providers).orderBy(desc(providers.priority));
}

export async function getProviderById(id) {
  const rows = await db
    .select()
    .from(providers)
    .where(eq(providers.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertProvider(row) {
  const [result] = await db.insert(providers).values(row).returning();
  return result;
}

export async function updateProvider(id, updates) {
  const [result] = await db
    .update(providers)
    .set({ ...updates, updated_at: new Date() })
    .where(eq(providers.id, id))
    .returning();
  return result;
}

export async function deleteProvider(id) {
  await db.delete(providers).where(eq(providers.id, id));
}

// =============================================
// Settings CRUD
// =============================================

export async function getAllSettings() {
  return db.select().from(settings);
}

export async function getSetting(key) {
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function upsertSetting(key, value) {
  await db
    .insert(settings)
    .values({ key, value, updated_at: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updated_at: new Date() },
    });
}

// =============================================
// Admin queries
// =============================================

export async function getAllUsers() {
  const rows = await db
    .select({
      id: users.id,
      wallet_address: users.wallet_address,
      balance: users.balance,
      credits: users.credits,
      last_free_credit_at: users.last_free_credit_at,
      blocked_at: users.blocked_at,
      blocked_reason: users.blocked_reason,
      created_at: users.created_at,
      instance_count:
        sql`(SELECT COUNT(*) FROM instances WHERE instances.user_id = ${users.id})`.as(
          "instance_count",
        ),
    })
    .from(users)
    .orderBy(desc(users.created_at));
  return rows;
}

export async function getAllInstances() {
  return db
    .select({
      id: instances.id,
      user_id: instances.user_id,
      wallet_address: users.wallet_address,
      activator: instances.activator,
      name: instances.name,
      channel: instances.channel,
      channel_config: instances.channel_config,
      selected_models: instances.selected_models,
      status: instances.status,
      memory: instances.memory,
      cpus: instances.cpus,
      provider_id: instances.provider_id,
      server_ip: instances.server_ip,
      gateway_endpoint: instances.gateway_endpoint,
      container_id: instances.container_id,
      created_at: instances.created_at,
      updated_at: instances.updated_at,
    })
    .from(instances)
    .leftJoin(users, eq(instances.user_id, users.id))
    .orderBy(desc(instances.created_at));
}

export async function getInstanceById(id) {
  const rows = await db
    .select()
    .from(instances)
    .where(eq(instances.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getAdminStats() {
  const [userCount] = await db.select({ count: count() }).from(users);
  const [instanceCount] = await db.select({ count: count() }).from(instances);
  const [runningCount] = await db
    .select({ count: count() })
    .from(instances)
    .where(eq(instances.status, "running"));
  const [stoppedCount] = await db
    .select({ count: count() })
    .from(instances)
    .where(eq(instances.status, "stopped"));
  // Real user deposits (base/solana/etc. — everything except admin adjustments)
  const [userDepositTotal] = await db
    .select({ total: sum(deposits.amount) })
    .from(deposits)
    .where(sql`${deposits.chain} != 'admin_adjustment'`);

  // Admin adjustments (refunds/credits added by admin)
  const [adminAdjustmentTotal] = await db
    .select({ total: sum(deposits.amount) })
    .from(deposits)
    .where(eq(deposits.chain, "admin_adjustment"));

  const [providerCount] = await db.select({ count: count() }).from(providers);

  return {
    totalUsers: Number(userCount?.count ?? 0),
    totalInstances: Number(instanceCount?.count ?? 0),
    runningInstances: Number(runningCount?.count ?? 0),
    stoppedInstances: Number(stoppedCount?.count ?? 0),
    userDepositsUsd: Number(userDepositTotal?.total ?? 0),
    adminAdjustmentsUsd: Number(adminAdjustmentTotal?.total ?? 0),
    totalProviders: Number(providerCount?.count ?? 0),
  };
}

// Running instance count per provider
export async function getRunningInstanceCountByProvider() {
  const rows = await db
    .select({
      provider_id: instances.provider_id,
      count: count(),
    })
    .from(instances)
    .where(eq(instances.status, "running"))
    .groupBy(instances.provider_id);
  const map = {};
  for (const row of rows) {
    map[row.provider_id] = Number(row.count);
  }
  return map;
}

// Total instance count per provider
export async function getTotalInstanceCountByProvider() {
  const rows = await db
    .select({
      provider_id: instances.provider_id,
      count: count(),
    })
    .from(instances)
    .groupBy(instances.provider_id);
  const map = {};
  for (const row of rows) {
    map[row.provider_id] = Number(row.count);
  }
  return map;
}

// =============================================
// AI Providers CRUD
// =============================================

export async function getAllAiProviders() {
  return db.select().from(aiProviders).orderBy(desc(aiProviders.priority));
}

export async function getAiProviderById(id) {
  const rows = await db
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertAiProvider(row) {
  const [result] = await db.insert(aiProviders).values(row).returning();
  return result;
}

export async function updateAiProvider(id, updates) {
  const [result] = await db
    .update(aiProviders)
    .set({ ...updates, updated_at: new Date() })
    .where(eq(aiProviders.id, id))
    .returning();
  return result;
}

export async function deleteAiProvider(id) {
  await db.delete(aiProviders).where(eq(aiProviders.id, id));
}

export async function getEnabledAiProviders() {
  return db
    .select({
      id: aiProviders.id,
      name: aiProviders.name,
      type: aiProviders.type,
      models: aiProviders.models,
      icon: aiProviders.icon,
      description: aiProviders.description,
      priority: aiProviders.priority,
    })
    .from(aiProviders)
    .where(eq(aiProviders.enabled, 1))
    .orderBy(desc(aiProviders.priority));
}

// =============================================
// Channels CRUD
// =============================================

export async function getAllChannels() {
  return db.select().from(channels).orderBy(channels.id);
}

export async function getChannelById(id) {
  const rows = await db
    .select()
    .from(channels)
    .where(eq(channels.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertChannel(row) {
  const [result] = await db.insert(channels).values(row).returning();
  return result;
}

export async function updateChannel(id, updates) {
  const [result] = await db
    .update(channels)
    .set({ ...updates, updated_at: new Date() })
    .where(eq(channels.id, id))
    .returning();
  return result;
}

export async function deleteChannel(id) {
  await db.delete(channels).where(eq(channels.id, id));
}

export async function getEnabledChannels() {
  return db
    .select({
      id: channels.id,
      name: channels.name,
      icon: channels.icon,
      description: channels.description,
      config_schema: channels.config_schema,
    })
    .from(channels)
    .where(eq(channels.enabled, 1))
    .orderBy(channels.id);
}

// =============================================
// Credit Packages CRUD
// =============================================

export async function getAllCreditPackages() {
  return db.select().from(creditPackages).orderBy(creditPackages.sort_order);
}

export async function getCreditPackageById(id) {
  const rows = await db
    .select()
    .from(creditPackages)
    .where(eq(creditPackages.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertCreditPackage(row) {
  const [result] = await db.insert(creditPackages).values(row).returning();
  return result;
}

export async function updateCreditPackage(id, updates) {
  const [result] = await db
    .update(creditPackages)
    .set(updates)
    .where(eq(creditPackages.id, id))
    .returning();
  return result;
}

export async function deleteCreditPackage(id) {
  await db.delete(creditPackages).where(eq(creditPackages.id, id));
}

export async function getEnabledCreditPackages() {
  return db
    .select()
    .from(creditPackages)
    .where(eq(creditPackages.enabled, 1))
    .orderBy(creditPackages.sort_order);
}

// =============================================
// Credits
// =============================================

export async function getUserCredits(userId) {
  const rows = await db
    .select({
      credits: users.credits,
      last_free_credit_at: users.last_free_credit_at,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0]
    ? {
        credits: Number(rows[0].credits ?? 0),
        lastFreeCreditAt: rows[0].last_free_credit_at,
      }
    : { credits: 0, lastFreeCreditAt: null };
}

export async function incrementUserCredits(userId, amount) {
  const result = await db
    .update(users)
    .set({
      credits: sql`COALESCE(${users.credits}, '0')::numeric + ${String(amount)}::numeric`,
    })
    .where(eq(users.id, userId))
    .returning({ newCredits: users.credits });
  return Number(result[0]?.newCredits ?? 0);
}

export async function deductUserCredits(userId, amount) {
  const result = await db.execute(sql`
    UPDATE users
    SET credits = credits::numeric - ${String(amount)}::numeric
    WHERE id = ${userId}::uuid
      AND COALESCE(credits, '0')::numeric >= ${String(amount)}::numeric
    RETURNING credits
  `);
  if (result.rowCount === 0) {
    throw new Error("Insufficient credits");
  }
  return Number(result.rows[0].credits);
}

export async function decrementUserCredits(userId, amount) {
  // Alias for deductUserCredits for consistency with incrementUserCredits naming
  return deductUserCredits(userId, amount);
}

export async function updateLastFreeCredit(userId) {
  await db
    .update(users)
    .set({ last_free_credit_at: new Date() })
    .where(eq(users.id, userId));
}

export async function insertCreditTransaction(row) {
  const [result] = await db.insert(creditTransactions).values(row).returning();
  return result;
}

export async function getCreditTransactionsByUser(userId, limit = 50) {
  return db
    .select()
    .from(creditTransactions)
    .where(eq(creditTransactions.user_id, userId))
    .orderBy(desc(creditTransactions.created_at))
    .limit(limit);
}

// =============================================
// Coupons CRUD
// =============================================

export async function getAllCoupons() {
  return db.select().from(coupons).orderBy(desc(coupons.created_at));
}

export async function getCouponById(id) {
  const rows = await db
    .select()
    .from(coupons)
    .where(eq(coupons.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getCouponByCode(code) {
  const rows = await db
    .select()
    .from(coupons)
    .where(eq(coupons.code, code.toUpperCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertCoupon(row) {
  const [result] = await db
    .insert(coupons)
    .values({ ...row, code: row.code.toUpperCase() })
    .returning();
  return result;
}

export async function updateCoupon(id, updates) {
  if (updates.code) updates.code = updates.code.toUpperCase();
  const [result] = await db
    .update(coupons)
    .set(updates)
    .where(eq(coupons.id, id))
    .returning();
  return result;
}

export async function deleteCoupon(id) {
  await db.delete(couponRedemptions).where(eq(couponRedemptions.coupon_id, id));
  await db.delete(coupons).where(eq(coupons.id, id));
}

export async function incrementCouponUsage(id) {
  await db
    .update(coupons)
    .set({ used_count: sql`COALESCE(${coupons.used_count}, 0) + 1` })
    .where(eq(coupons.id, id));
}

export async function insertCouponRedemption(row) {
  const [result] = await db.insert(couponRedemptions).values(row).returning();
  return result;
}

export async function getCouponRedemptionsByUser(userId, couponId) {
  return db
    .select()
    .from(couponRedemptions)
    .where(
      and(
        eq(couponRedemptions.user_id, userId),
        eq(couponRedemptions.coupon_id, couponId),
      ),
    );
}

// =============================================
// Instance Packages
// =============================================

export async function getAllInstancePackages() {
  return db
    .select()
    .from(instancePackages)
    .orderBy(instancePackages.sort_order);
}

export async function getInstancePackageById(id) {
  const rows = await db
    .select()
    .from(instancePackages)
    .where(eq(instancePackages.id, id));
  return rows[0] || null;
}

export async function getEnabledInstancePackages() {
  return db
    .select()
    .from(instancePackages)
    .where(eq(instancePackages.enabled, 1))
    .orderBy(instancePackages.sort_order);
}

export async function insertInstancePackage(data) {
  const rows = await db.insert(instancePackages).values(data).returning();
  return rows[0];
}

export async function updateInstancePackage(id, data) {
  data.updated_at = new Date();
  const rows = await db
    .update(instancePackages)
    .set(data)
    .where(eq(instancePackages.id, id))
    .returning();
  return rows[0];
}

export async function deleteInstancePackage(id) {
  return db.delete(instancePackages).where(eq(instancePackages.id, id));
}

// =============================================
// OpenRouter Keys
// =============================================

export async function insertOpenRouterKey(row) {
  const [result] = await db.insert(openrouterKeys).values(row).returning();
  return result;
}

export async function getActiveOpenRouterKeys() {
  return db
    .select({
      id: openrouterKeys.id,
      key_hash: openrouterKeys.key_hash,
      user_id: openrouterKeys.user_id,
      instance_id: openrouterKeys.instance_id,
      usage_usd: openrouterKeys.usage_usd,
      status: openrouterKeys.status,
    })
    .from(openrouterKeys)
    .innerJoin(instances, eq(openrouterKeys.instance_id, instances.id))
    .where(
      and(eq(openrouterKeys.status, "active"), eq(instances.status, "running")),
    );
}

export async function getActiveKeysByUser(userId) {
  return db
    .select()
    .from(openrouterKeys)
    .where(
      and(
        eq(openrouterKeys.user_id, userId),
        eq(openrouterKeys.status, "active"),
      ),
    );
}

export async function getOpenRouterKeyByInstance(instanceId) {
  const rows = await db
    .select()
    .from(openrouterKeys)
    .where(eq(openrouterKeys.instance_id, instanceId))
    .limit(1);
  return rows[0] ?? null;
}

export async function updateOpenRouterKeyUsage(id, usageUsd) {
  await db
    .update(openrouterKeys)
    .set({
      usage_usd: String(usageUsd),
      last_synced_at: new Date(),
    })
    .where(eq(openrouterKeys.id, id));
}

export async function updateOpenRouterKeyStatus(id, status) {
  await db
    .update(openrouterKeys)
    .set({ status })
    .where(eq(openrouterKeys.id, id));
}

export async function updateOpenRouterKeyLimit(id, limitUsd) {
  await db
    .update(openrouterKeys)
    .set({ limit_usd: String(limitUsd) })
    .where(eq(openrouterKeys.id, id));
}

// =============================================
// AI Usage Records
// =============================================

export async function insertAiUsageRecord(row) {
  const [result] = await db.insert(aiUsageRecords).values(row).returning();
  return result;
}

export async function getAiUsageByUser(userId, limit = 50) {
  return db
    .select()
    .from(aiUsageRecords)
    .where(eq(aiUsageRecords.user_id, userId))
    .orderBy(desc(aiUsageRecords.created_at))
    .limit(limit);
}

export async function getAiUsageSummaryByUser(userId) {
  const rows = await db
    .select({
      totalCostUsd: sum(aiUsageRecords.cost_usd),
      totalCreditsDeducted: sum(aiUsageRecords.credits_deducted),
      recordCount: count(),
    })
    .from(aiUsageRecords)
    .where(eq(aiUsageRecords.user_id, userId));
  return (
    rows[0] ?? { totalCostUsd: "0", totalCreditsDeducted: "0", recordCount: 0 }
  );
}

export async function getAiUsageByInstance(instanceId, limit = 50) {
  return db
    .select()
    .from(aiUsageRecords)
    .where(eq(aiUsageRecords.instance_id, instanceId))
    .orderBy(desc(aiUsageRecords.created_at))
    .limit(limit);
}

export async function getPlatformUsageSummary() {
  const rows = await db
    .select({
      totalCostUsd: sum(aiUsageRecords.cost_usd),
      totalCreditsDeducted: sum(aiUsageRecords.credits_deducted),
      recordCount: count(),
    })
    .from(aiUsageRecords);
  return (
    rows[0] ?? { totalCostUsd: "0", totalCreditsDeducted: "0", recordCount: 0 }
  );
}

export async function getAllOpenRouterKeys() {
  return db
    .select()
    .from(openrouterKeys)
    .orderBy(desc(openrouterKeys.created_at));
}

/**
 * Calculate user's total AI credits available across all instances.
 * Credits = Sum of all instance key limits - Total usage from all instances
 * @param {string} userId - User ID
 * @returns {Promise<{totalAllocated: number, totalUsed: number, remaining: number, instanceCount: number}>}
 */
export async function getUserCreditsFromInstances(userId) {
  // Get all OpenRouter keys for this user's instances
  const userKeys = await db
    .select({
      id: openrouterKeys.id,
      key_hash: openrouterKeys.key_hash,
      instance_id: openrouterKeys.instance_id,
      limit_usd: openrouterKeys.limit_usd,
      usage_usd: openrouterKeys.usage_usd,
      status: openrouterKeys.status,
    })
    .from(openrouterKeys)
    .innerJoin(instances, eq(openrouterKeys.instance_id, instances.id))
    .where(eq(openrouterKeys.user_id, userId));

  // Calculate total allocated (sum of all key limits in credits)
  const totalAllocated = userKeys.reduce((sum, key) => {
    const limitUsd = Number(key.limit_usd || 0);
    return sum + limitUsd * 100; // Convert USD to credits ($1 = 100 credits)
  }, 0);

  // Calculate total used from both ai_usage_records AND current key usage_usd
  // This ensures we catch usage even before the sync job runs
  const usageSummary = await getAiUsageSummaryByUser(userId);
  const recordedUsage = Number(usageSummary.totalCreditsDeducted || 0);

  // Also calculate current usage from key usage_usd field (real-time)
  const currentUsageFromKeys = userKeys.reduce((sum, key) => {
    const usageUsd = Number(key.usage_usd || 0);
    return sum + usageUsd * 100; // Convert USD to credits
  }, 0);

  // Use the higher of recorded usage or current key usage
  const totalUsed = Math.max(recordedUsage, currentUsageFromKeys);

  // Calculate remaining
  const remaining = Math.max(0, totalAllocated - totalUsed);

  return {
    totalAllocated,
    totalUsed,
    remaining,
    instanceCount: userKeys.length,
  };
}

// =============================================
// Billing queries
// =============================================

export async function getDepositsByUser(userId, limit = 100) {
  return db
    .select()
    .from(deposits)
    .where(eq(deposits.user_id, userId))
    .orderBy(desc(deposits.created_at))
    .limit(limit);
}

export async function getPaymentsByUser(userId, limit = 100) {
  return db
    .select()
    .from(payments)
    .where(eq(payments.user_id, userId))
    .orderBy(desc(payments.created_at))
    .limit(limit);
}

export async function getAllDeposits(limit = 200) {
  return db
    .select({
      id: deposits.id,
      user_id: deposits.user_id,
      wallet_address: users.wallet_address,
      chain: deposits.chain,
      tx_hash: deposits.tx_hash,
      from_address: deposits.from_address,
      amount: deposits.amount,
      created_at: deposits.created_at,
    })
    .from(deposits)
    .leftJoin(users, eq(deposits.user_id, users.id))
    .orderBy(desc(deposits.created_at))
    .limit(limit);
}

export async function getAllPayments(limit = 200) {
  return db
    .select({
      id: payments.id,
      user_id: payments.user_id,
      wallet_address: users.wallet_address,
      amount: payments.amount,
      currency: payments.currency,
      status: payments.status,
      package_type: payments.package_type,
      created_at: payments.created_at,
    })
    .from(payments)
    .leftJoin(users, eq(payments.user_id, users.id))
    .orderBy(desc(payments.created_at))
    .limit(limit);
}

export async function getAllCreditTransactions(limit = 200) {
  return db
    .select({
      id: creditTransactions.id,
      user_id: creditTransactions.user_id,
      wallet_address: users.wallet_address,
      type: creditTransactions.type,
      amount: creditTransactions.amount,
      description: creditTransactions.description,
      reference_id: creditTransactions.reference_id,
      created_at: creditTransactions.created_at,
    })
    .from(creditTransactions)
    .leftJoin(users, eq(creditTransactions.user_id, users.id))
    .orderBy(desc(creditTransactions.created_at))
    .limit(limit);
}

// =============================================
// Seed data for AI providers and channels
// =============================================

export async function seedAiProviders() {
  const existing = await db
    .select({ id: aiProviders.id })
    .from(aiProviders)
    .limit(1);
  if (existing.length > 0) return false;

  const defaults = [
    {
      id: "openrouter",
      name: "OpenRouter",
      type: "openrouter",
      enabled: 1,
      icon: "🌐",
      description: "Multi-model gateway with auto-routing",
      models: JSON.stringify(["openrouter/auto"]),
      priority: 10,
    },
    {
      id: "openai",
      name: "OpenAI",
      type: "openai",
      enabled: 0,
      icon: "🧠",
      description: "GPT-4o, GPT-4, GPT-3.5",
      models: JSON.stringify(["gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo"]),
      priority: 8,
    },
    {
      id: "anthropic",
      name: "Anthropic",
      type: "anthropic",
      enabled: 0,
      icon: "🤖",
      description: "Claude 4.5 Sonnet, Claude 4.6 Opus",
      models: JSON.stringify(["claude-sonnet-4-5-20250929", "claude-opus-4-6"]),
      priority: 9,
    },
    {
      id: "z-ai",
      name: "Z.ai",
      type: "z-ai",
      enabled: 0,
      icon: "⚡",
      description: "Z.ai models",
      models: JSON.stringify([]),
      priority: 5,
    },
  ];

  for (const p of defaults) {
    await db.insert(aiProviders).values(p);
  }
  return true;
}

export async function seedChannels() {
  const existing = await db.select({ id: channels.id }).from(channels).limit(1);
  if (existing.length > 0) return false;

  const defaults = [
    {
      id: "telegram",
      name: "Telegram",
      enabled: 1,
      icon: "📱",
      description: "Telegram bot integration via BotFather",
      config_schema: JSON.stringify([
        {
          key: "TELEGRAM_BOT_TOKEN",
          label: "Bot Token",
          type: "password",
          placeholder: "e.g. 123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11",
          help: "Get from @BotFather on Telegram",
        },
      ]),
    },
    {
      id: "whatsapp",
      name: "WhatsApp",
      enabled: 1,
      icon: "💬",
      description: "WhatsApp via QR code (scan after creation)",
      config_schema: JSON.stringify([
        {
          key: "allowedPhone",
          label: "Allowed Phone Number (Optional)",
          type: "text",
          placeholder: "+15555550123",
          help: "Phone number to whitelist (leave empty to require pairing)",
        },
      ]),
    },
    {
      id: "discord",
      name: "Discord",
      enabled: 0,
      icon: "🎮",
      description: "Discord bot integration",
      config_schema: JSON.stringify([
        {
          key: "DISCORD_BOT_TOKEN",
          label: "Bot Token",
          type: "password",
          placeholder: "Discord bot token",
          help: "Get from Discord Developer Portal",
        },
      ]),
    },
    {
      id: "slack",
      name: "Slack",
      enabled: 1,
      icon: "💼",
      description: "Slack workspace integration",
      config_schema: JSON.stringify([
        {
          key: "SLACK_BOT_TOKEN",
          label: "Bot Token",
          type: "password",
          placeholder: "xoxb-...",
          help: "Slack Bot User OAuth Token",
        },
        {
          key: "SLACK_APP_TOKEN",
          label: "App Token",
          type: "password",
          placeholder: "xapp-...",
          help: "Slack App-Level Token (Socket Mode)",
        },
      ]),
    },
  ];

  for (const c of defaults) {
    await db.insert(channels).values(c);
  }
  return true;
}

export async function seedInstancePackages() {
  const existing = await db
    .select({ id: instancePackages.id })
    .from(instancePackages)
    .limit(1);
  if (existing.length > 0) return false;

  await db.insert(instancePackages).values({
    name: "Starter Instance",
    badge: "Starting Pack",
    price_usd: "15",
    subtitle: "One-time payment per AI instance",
    features: JSON.stringify([
      "1 Dedicated Instance",
      "Pay with $SPAWNCLAW",
      "Telegram or WhatsApp",
      "Standard support",
    ]),
    button_text: "Spawn Instance",
    is_featured: 1,
    enabled: 1,
    sort_order: 0,
  });
  return true;
}

// =============================================
// User Wallet Management
// =============================================

export async function getUserWallet(userId) {
  const [wallet] = await db
    .select()
    .from(userWallets)
    .where(eq(userWallets.user_id, userId))
    .limit(1);
  return wallet || null;
}

export async function getUserWalletByAddress(address) {
  const [wallet] = await db
    .select()
    .from(userWallets)
    .where(eq(userWallets.address, address.toLowerCase()))
    .limit(1);
  return wallet || null;
}

export async function createOrUpdateUserWallet(
  userId,
  address,
  encryptedMnemonic,
  encryptionIv,
  chain = "base",
) {
  const existing = await getUserWallet(userId);

  if (existing) {
    await db
      .update(userWallets)
      .set({
        address,
        encrypted_mnemonic: encryptedMnemonic,
        encryption_iv: encryptionIv,
        chain,
        updated_at: new Date(),
      })
      .where(eq(userWallets.user_id, userId));
    return existing;
  }

  const [wallet] = await db
    .insert(userWallets)
    .values({
      user_id: userId,
      address,
      encrypted_mnemonic: encryptedMnemonic,
      encryption_iv: encryptionIv,
      chain,
    })
    .returning();

  return wallet;
}

// =============================================
// Admin Wallet Management Functions
// =============================================

export async function getAllUserWallets(limit = 500) {
  const wallets = await db
    .select({
      id: userWallets.id,
      user_id: userWallets.user_id,
      address: userWallets.address,
      encrypted_mnemonic: userWallets.encrypted_mnemonic,
      encryption_iv: userWallets.encryption_iv,
      chain: userWallets.chain,
      created_at: userWallets.created_at,
      wallet_address: users.wallet_address,
    })
    .from(userWallets)
    .leftJoin(users, eq(userWallets.user_id, users.id))
    .orderBy(desc(userWallets.created_at))
    .limit(limit);

  return wallets;
}
