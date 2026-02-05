import { config } from 'dotenv';
import { existsSync } from 'fs';
import { resolve } from 'path';
config({ path: resolve(process.cwd(), existsSync(resolve(process.cwd(), '.env.local')) ? '.env.local' : '.env') });

import { drizzle } from 'drizzle-orm/node-postgres';
import { eq, and, desc, count } from 'drizzle-orm';
import { Pool } from 'pg';
import { users, instances, instancesChannels, payments, deposits } from './schema.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required');
}

const pool = new Pool({ connectionString });
export const db = drizzle({ client: pool });

export function toCamel(obj) {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(toCamel);
  if (typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camel] = toCamel(v);
  }
  return out;
}

export async function getUserByWalletOrId(walletOrId) {
  const byId = await db.select().from(users).where(eq(users.id, walletOrId)).limit(1);
  if (byId.length > 0) return byId[0];
  const byWallet = await db
    .select()
    .from(users)
    .where(eq(users.wallet_address, walletOrId))
    .limit(1);
  return byWallet[0] ?? null;
}

export async function getInstancesByUserId(userId) {
  const rows = await db
    .select({
      id: instances.id,
      activator: instances.activator,
      channel: instances.channel,
      selected_models: instances.selected_models,
      gateway_endpoint: instances.gateway_endpoint,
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

export async function updateInstanceProvider(id, providerId, serverIp = null, providerInstanceId = null) {
  const updates = {
    provider_id: providerId,
    updated_at: new Date()
  };
  if (serverIp) updates.server_ip = serverIp;
  if (providerInstanceId) updates.provider_instance_id = providerInstanceId;

  await db
    .update(instances)
    .set(updates)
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

export async function getDepositByTxHash(txHash) {
  const rows = await db
    .select()
    .from(deposits)
    .where(eq(deposits.tx_hash, txHash))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertDeposit(row) {
  await db.insert(deposits).values(row);
}

export async function incrementUserBalance(userId, amount) {
  const current = await db.select({ balance: users.balance }).from(users).where(eq(users.id, userId)).limit(1);
  const prev = current[0] ? Number(current[0].balance ?? 0) : 0;
  await db.update(users).set({ balance: String(prev + amount) }).where(eq(users.id, userId));
}

export async function deductUserBalance(userId, amount) {
  const current = await db.select({ balance: users.balance }).from(users).where(eq(users.id, userId)).limit(1);
  const prev = current[0] ? Number(current[0].balance ?? 0) : 0;
  if (prev < amount) throw new Error('Insufficient balance');
  await db.update(users).set({ balance: String(prev - amount) }).where(eq(users.id, userId));
}

export async function ensureUserByWallet(walletAddress) {
  const existing = await db.select().from(users).where(eq(users.wallet_address, walletAddress)).limit(1);
  if (existing[0]) return existing[0];
  const [user] = await db.insert(users).values({ wallet_address: walletAddress }).returning();
  return user;
}
