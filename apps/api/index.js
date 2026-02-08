import express from "express";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";
import { verifyBaseDeposit, verifySolanaDeposit } from "./verify-deposit.js";
import {
  getTokenPrice,
  calculateUsdValue,
  INSTANCE_COST_USD as DEFAULT_INSTANCE_COST,
} from "./price-service.js";
import { rateLimiter } from "./rate-limiter.js";
import {
  getUserByWalletOrId,
  getInstancesByUserId,
  getInstanceByIdAndUser,
  getChannelsByInstanceId,
  insertInstance,
  insertInstanceChannels,
  updateInstanceStatus,
  updateInstanceProvider,
  insertPayment,
  getInstanceCount,
  updateUserBlock,
  getUserBalance,
  getDepositByTxHash,
  insertDeposit,
  incrementUserBalance,
  deductUserBalance,
  ensureUserByWallet,
  toCamel,
  getAllProviders as getDbProviders,
  getProviderById,
  insertProvider,
  updateProvider as updateDbProvider,
  deleteProvider as deleteDbProvider,
  getAllUsers,
  getAllInstances as getDbAllInstances,
  getInstanceById,
  getAdminStats,
} from "./db.js";
import * as settingsCache from "./settings-cache.js";
import * as provisioner from "./provisioner.js";
import { ComputePool, SchedulerStrategy } from "./providers/compute-pool.js";
import { DockerProvider } from "./providers/docker.js";

const app = express();
const PORT = process.env.PORT || 6702;
const SPAWN_AGENT_URL = process.env.SPAWN_AGENT_URL || "http://localhost:4000";
const SPAWN_AGENT_SECRET = process.env.SPAWN_AGENT_SECRET;

// Admin wallets (comma-separated wallet addresses)
const ADMIN_WALLETS = (process.env.ADMIN_WALLETS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

// Legacy admin secret fallback
const ADMIN_SECRET =
  process.env.ADMIN_SECRET || process.env.CONTROL_PLANE_ADMIN_SECRET;

// Initialize Compute Pool
const computePool = new ComputePool({
  strategy: process.env.SCHEDULER_STRATEGY || SchedulerStrategy.PRIORITY_FIRST,
  defaultRegion: process.env.DEFAULT_REGION || "default",
});

// Helper to register a provider in ComputePool from a DB row
function registerProviderFromDb(p) {
  computePool.registerProvider(
    p.id,
    new DockerProvider({
      id: p.id,
      name: p.name,
      url: p.url,
      secret: p.secret,
      region: p.region || "default",
      maxInstances: p.max_instances || 50,
      priority: p.priority || 5,
      enabled: !!p.enabled,
    }),
    {
      priority: p.priority || 5,
      costPerHour: parseFloat(p.cost_per_hour) || 0.01,
      region: p.region || "default",
    },
  );
}

// =============================================
// Middleware
// =============================================

app.use(cors());
app.use(express.json());
app.use(
  rateLimiter({
    skip: () => process.env.NODE_ENV === "test",
  }),
);

function getAuthHeader(req) {
  return req.headers.authorization?.replace("Bearer ", "");
}

function requireAdminWallet(req, res, next) {
  const wallet = getAuthHeader(req)?.toLowerCase();
  // Check wallet-based admin
  if (wallet && ADMIN_WALLETS.includes(wallet)) {
    req.adminWallet = wallet;
    return next();
  }
  // Fallback: legacy ADMIN_SECRET
  if (wallet && ADMIN_SECRET && wallet === ADMIN_SECRET) {
    return next();
  }
  return res.status(403).json({ error: "Forbidden: not an admin" });
}

// =============================================
// Public endpoints
// =============================================

app.get("/api/treasury", (_req, res) => {
  res.json({
    base: settingsCache.getList("TREASURY_BASE"),
    solana: settingsCache.getList("TREASURY_SOLANA"),
  });
});

app.get("/api/pricing", async (_req, res) => {
  try {
    const tokenAddressBase = settingsCache.get("TOKEN_ADDRESS_BASE");
    const tokenAddressSolana = settingsCache.get("TOKEN_ADDRESS_SOLANA");
    const instanceCostUsd = settingsCache.getNumber("INSTANCE_COST_USD") || DEFAULT_INSTANCE_COST;
    const decimalsBase = settingsCache.getNumber("TOKEN_DECIMALS_BASE") || 18;
    const decimalsSolana = settingsCache.getNumber("TOKEN_DECIMALS_SOLANA") || 6;

    let tokenPriceBase = null;
    let tokenPriceSolana = null;

    if (tokenAddressBase) {
      try {
        tokenPriceBase = await getTokenPrice(tokenAddressBase, "base");
      } catch (e) {
        console.warn("Failed to fetch Base token price:", e.message);
      }
    }
    if (tokenAddressSolana) {
      try {
        tokenPriceSolana = await getTokenPrice(tokenAddressSolana, "solana");
      } catch (e) {
        console.warn("Failed to fetch Solana token price:", e.message);
      }
    }

    res.json({
      instanceCostUsd,
      token: "SPAWNCLAW",
      chains: {
        base: tokenPriceBase
          ? {
              tokenAddress: tokenAddressBase,
              tokenPriceUsd: tokenPriceBase,
              tokensPerInstance: instanceCostUsd / tokenPriceBase,
              decimals: decimalsBase,
            }
          : null,
        solana: tokenPriceSolana
          ? {
              tokenAddress: tokenAddressSolana,
              tokenPriceUsd: tokenPriceSolana,
              tokensPerInstance: instanceCostUsd / tokenPriceSolana,
              decimals: decimalsSolana,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("Pricing fetch failed:", error.message);
    res.status(500).json({ error: "Failed to fetch pricing data" });
  }
});

// =============================================
// Authenticated user endpoints
// =============================================

app.get("/api/balance", async (req, res) => {
  const userId = getAuthHeader(req);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const instanceCostUsd = settingsCache.getNumber("INSTANCE_COST_USD") || DEFAULT_INSTANCE_COST;
    const balanceUsd = await getUserBalance(user.id);
    const instances = Math.floor(balanceUsd / instanceCostUsd);
    res.json({ balanceUsd, instances, instanceCostUsd });
  } catch (error) {
    console.error("Get balance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/deposits/verify", async (req, res) => {
  const wallet = getAuthHeader(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  const { chain, txHash } = req.body || {};
  if (!chain || !txHash || typeof txHash !== "string") {
    return res.status(400).json({ error: "Missing or invalid chain and txHash" });
  }
  const chainNorm = String(chain).toLowerCase();
  if (chainNorm !== "base" && chainNorm !== "solana") {
    return res.status(400).json({ error: "chain must be base or solana" });
  }
  const txHashTrim = txHash.trim();
  if (!txHashTrim) return res.status(400).json({ error: "txHash is required" });

  try {
    const user = await ensureUserByWallet(wallet);
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const instanceCostUsd = settingsCache.getNumber("INSTANCE_COST_USD") || DEFAULT_INSTANCE_COST;

    const existing = await getDepositByTxHash(txHashTrim);
    if (existing) {
      const balanceUsd = await getUserBalance(user.id);
      return res.json({
        balanceUsd,
        instances: Math.floor(balanceUsd / instanceCostUsd),
        creditedUsd: 0,
        alreadyCredited: true,
      });
    }

    const tokenAddress = chainNorm === "base"
      ? settingsCache.get("TOKEN_ADDRESS_BASE")
      : settingsCache.get("TOKEN_ADDRESS_SOLANA");
    const decimals = chainNorm === "base"
      ? settingsCache.getNumber("TOKEN_DECIMALS_BASE") || 18
      : settingsCache.getNumber("TOKEN_DECIMALS_SOLANA") || 6;

    let tokenPriceUsd;
    try {
      tokenPriceUsd = await getTokenPrice(tokenAddress, chainNorm);
    } catch (priceError) {
      console.error("Failed to fetch token price:", priceError.message);
      return res.status(503).json({ error: "Unable to fetch current $SPAWNCLAW price. Try again shortly." });
    }

    let tokenAmount;
    if (chainNorm === "base") {
      const treasuryBase = settingsCache.getList("TREASURY_BASE");
      const tokenAddrBase = settingsCache.get("TOKEN_ADDRESS_BASE");
      if (!treasuryBase.length || !tokenAddrBase) {
        return res.status(503).json({ error: "Base deposit not configured" });
      }
      const result = await verifyBaseDeposit(
        txHashTrim, wallet, treasuryBase, tokenAddrBase,
        settingsCache.get("BASE_RPC_URL"),
      );
      tokenAmount = result.amount;
    } else {
      const treasurySolana = settingsCache.getList("TREASURY_SOLANA");
      const tokenAddrSolana = settingsCache.get("TOKEN_ADDRESS_SOLANA");
      if (!treasurySolana.length || !tokenAddrSolana) {
        return res.status(503).json({ error: "Solana deposit not configured" });
      }
      const result = await verifySolanaDeposit(
        txHashTrim, wallet, treasurySolana, tokenAddrSolana,
        settingsCache.get("SOLANA_RPC_URL"),
      );
      tokenAmount = result.amount;
    }

    const usdValue = calculateUsdValue(tokenAmount, decimals, tokenPriceUsd);
    const instancesFromDeposit = Math.floor(usdValue / instanceCostUsd);

    if (usdValue < instanceCostUsd) {
      return res.status(400).json({
        error: `Deposit value ($${usdValue.toFixed(2)}) is below minimum ($${instanceCostUsd}). Need $${(instanceCostUsd - usdValue).toFixed(2)} more.`,
        tokenAmount, tokenPriceUsd, usdValue, minRequired: instanceCostUsd,
      });
    }

    await insertDeposit({
      id: uuidv4(), user_id: user.id, chain: chainNorm,
      tx_hash: txHashTrim, from_address: wallet, amount: String(usdValue),
    });
    await incrementUserBalance(user.id, usdValue);
    const balanceUsd = await getUserBalance(user.id);

    res.json({
      balanceUsd, instances: Math.floor(balanceUsd / instanceCostUsd),
      creditedUsd: usdValue, tokenAmount, tokenPriceUsd, instancesFromDeposit,
      alreadyCredited: false,
    });
  } catch (error) {
    console.error("Deposit verify failed:", error.message);
    res.status(400).json({ error: error.message || "Verification failed" });
  }
});

app.post("/api/instances/create", async (req, res) => {
  const userId = getAuthHeader(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const {
    activator = "general", channel, channelConfig,
    selectedModels = [], model = "openrouter/auto",
  } = req.body;

  if (!activator || !channel || !channelConfig) {
    return res.status(400).json({ error: "Missing required fields: activator, channel, channelConfig" });
  }

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const effectiveUserId = user.id;
    const instanceCostUsd = settingsCache.getNumber("INSTANCE_COST_USD") || DEFAULT_INSTANCE_COST;

    const balanceUsd = await getUserBalance(effectiveUserId);
    if (balanceUsd < instanceCostUsd) {
      return res.status(403).json({
        error: `Insufficient balance ($${balanceUsd.toFixed(2)}). Deposit $${instanceCostUsd} worth of $SPAWNCLAW tokens first.`,
        balanceUsd, instances: Math.floor(balanceUsd / instanceCostUsd), instanceCostUsd,
      });
    }

    await deductUserBalance(effectiveUserId, instanceCostUsd);
    let spawnResult = null;
    const instanceId = uuidv4();
    const ch = channel;
    const cc = channelConfig;
    const sm = selectedModels || [];

    const spawnConfig = {
      instanceId,
      memory: process.env.INSTANCE_MEMORY || "1g",
      cpus: process.env.INSTANCE_CPUS || "1",
      openrouterApiKeys: process.env.OPENROUTER_API_KEYS,
      openrouterApiKey: process.env.OPENROUTER_API_KEY,
      model,
    };

    switch (ch) {
      case "telegram":
        if (!cc.telegramBotToken) {
          await incrementUserBalance(effectiveUserId, instanceCostUsd);
          return res.status(400).json({ error: "telegramBotToken is required" });
        }
        spawnConfig.tgToken = cc.telegramBotToken;
        break;
      case "whatsapp":
        if (!cc.phoneNumber) {
          await incrementUserBalance(effectiveUserId, instanceCostUsd);
          return res.status(400).json({ error: "phoneNumber is required" });
        }
        spawnConfig.whatsappPhone = cc.phoneNumber;
        break;
      default:
        await incrementUserBalance(effectiveUserId, instanceCostUsd);
        return res.status(400).json({ error: `Channel ${ch} not supported` });
    }

    try {
      spawnResult = await computePool.spawn(spawnConfig);
    } catch (spawnError) {
      console.error("Spawn failed, refunding balance:", spawnError.message);
      await incrementUserBalance(effectiveUserId, instanceCostUsd);
      throw new Error(`Failed to spawn instance: ${spawnError.message}`);
    }

    try {
      await insertInstance({
        id: instanceId, user_id: effectiveUserId, activator, channel: ch,
        channel_config: JSON.stringify(cc), selected_models: JSON.stringify(sm),
        gateway_endpoint: spawnResult.gatewayEndpoint,
        container_id: spawnResult.containerId,
        status: spawnResult.status || "running",
        memory: spawnConfig.memory, cpus: spawnConfig.cpus,
        provider_id: spawnResult.providerId || "docker-default",
        server_ip: spawnResult.serverIp || null,
      });

      await insertInstanceChannels({
        id: uuidv4(), instance_id: instanceId, channel_type: ch,
        token: cc.telegramBotToken || null, allowlist: cc.phoneNumber || null,
      });

      await insertPayment({
        id: uuidv4(), user_id: effectiveUserId, amount: instanceCostUsd,
        currency: "USD", status: "completed", external_id: null,
        package_type: "instance_create",
      });

      res.json({
        instanceId, status: spawnResult.status || "running",
        gatewayEndpoint: spawnResult.gatewayEndpoint, activator, channel: ch,
        providerId: spawnResult.providerId, providerType: spawnResult.providerType,
        createdAt: new Date().toISOString(),
      });
    } catch (dbError) {
      console.error("DB insert failed, cleaning up container:", dbError.message);
      try {
        computePool.trackInstance(instanceId, spawnResult.providerId || "docker-default");
        await computePool.stop(instanceId);
      } catch (stopError) {
        console.error("Failed to stop orphaned container:", stopError.message);
      }
      await incrementUserBalance(effectiveUserId, instanceCostUsd);
      throw new Error(`Failed to save instance: ${dbError.message}`);
    }
  } catch (error) {
    console.error("Instance creation failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/instances", async (req, res) => {
  const userId = getAuthHeader(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const instances = await getInstancesByUserId(user.id);
    res.json(instances);
  } catch (error) {
    console.error("List instances failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/instances/:id", async (req, res) => {
  const userId = getAuthHeader(req);
  const { id } = req.params;
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const channelRows = await getChannelsByInstanceId(id);
    const out = toCamel(instance);
    out.selectedModels = JSON.parse(instance.selected_models || "[]");
    out.channelConfig = JSON.parse(instance.channel_config || "{}");
    out.gatewayEndpoint = instance.gateway_endpoint;
    out.channels = channelRows;
    res.json(out);
  } catch (error) {
    console.error("Get instance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/instances/:id/stop", async (req, res) => {
  const userId = getAuthHeader(req);
  const { id } = req.params;
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });
    if (instance.status === "stopped") return res.json({ status: "already_stopped" });

    const providerId = instance.provider_id || "docker-default";
    computePool.trackInstance(id, providerId);
    await computePool.stop(id);
    await updateInstanceStatus(id, "stopped");

    res.json({ instanceId: id, status: "stopped", providerId, stoppedAt: new Date().toISOString() });
  } catch (error) {
    console.error("Stop instance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/instances/:id/status", async (req, res) => {
  const userId = getAuthHeader(req);
  const { id } = req.params;
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at) return res.status(403).json({ error: "Account is blocked" });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const providerId = instance.provider_id || "docker-default";
    computePool.trackInstance(id, providerId);
    const statusData = await computePool.status(id);
    await updateInstanceStatus(id, statusData.status);

    res.json({
      instanceId: id, status: statusData.status,
      gatewayEndpoint: instance.gateway_endpoint,
      providerId: statusData.providerId, lastChecked: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Status check failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// Compute Pool public endpoints
// =============================================

app.get("/api/compute/providers", async (_req, res) => {
  try {
    res.json({ providers: computePool.getProviders() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/compute/capacity", async (_req, res) => {
  try {
    res.json(await computePool.capacity());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/compute/health", async (_req, res) => {
  try {
    res.json(await computePool.health());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// Admin endpoints
// =============================================

app.get("/api/admin/auth/check", requireAdminWallet, (req, res) => {
  res.json({ isAdmin: true, wallet: req.adminWallet || "secret" });
});

app.get("/api/admin/stats", requireAdminWallet, async (_req, res) => {
  try {
    const stats = await getAdminStats();
    let poolHealth = { status: "unknown" };
    try { poolHealth = await computePool.health(); } catch {}
    res.json({ ...stats, computePool: poolHealth });
  } catch (error) {
    console.error("Admin stats failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Users ---

app.get("/api/admin/users", requireAdminWallet, async (_req, res) => {
  try {
    const users = await getAllUsers();
    res.json(users);
  } catch (error) {
    console.error("Admin list users failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.patch("/api/admin/users/:id/block", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  const { blocked, reason } = req.body ?? {};
  try {
    if (typeof blocked !== "boolean") {
      return res.status(400).json({ error: "body.blocked (boolean) is required" });
    }
    await updateUserBlock(id, blocked, reason);
    res.json({ userId: id, blocked, blockedAt: blocked ? new Date().toISOString() : null });
  } catch (error) {
    console.error("Block user failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Instances ---

app.get("/api/admin/instances", requireAdminWallet, async (_req, res) => {
  try {
    const instances = await getDbAllInstances();
    res.json(instances);
  } catch (error) {
    console.error("Admin list instances failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/admin/instances/:id", requireAdminWallet, async (req, res) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });
    const channelRows = await getChannelsByInstanceId(req.params.id);
    res.json({ ...toCamel(instance), channels: channelRows });
  } catch (error) {
    console.error("Admin get instance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/instances/:id/stop", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  try {
    const instance = await getInstanceById(id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });
    if (instance.status === "stopped") return res.json({ status: "already_stopped" });

    const providerId = instance.provider_id || "docker-default";
    computePool.trackInstance(id, providerId);
    try {
      await computePool.stop(id);
    } catch (stopErr) {
      console.error("Container stop failed (may already be stopped):", stopErr.message);
    }
    await updateInstanceStatus(id, "stopped");
    res.json({ instanceId: id, status: "stopped", stoppedAt: new Date().toISOString() });
  } catch (error) {
    console.error("Admin stop instance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Providers ---

app.get("/api/admin/providers", requireAdminWallet, async (_req, res) => {
  try {
    const dbRows = await getDbProviders();
    // Enrich with live health from ComputePool
    const providers = dbRows.map((p) => {
      const liveProvider = computePool.getProvider(p.id);
      return {
        ...p,
        live: !!liveProvider,
        enabled: !!p.enabled,
      };
    });
    res.json(providers);
  } catch (error) {
    console.error("Admin list providers failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/providers", requireAdminWallet, async (req, res) => {
  const { id, name, url, secret, region, maxInstances, priority, costPerHour, enabled } = req.body;
  if (!id || !name || !url || !secret) {
    return res.status(400).json({ error: "id, name, url, and secret are required" });
  }
  try {
    const existing = await getProviderById(id);
    if (existing) return res.status(409).json({ error: `Provider ${id} already exists` });

    const row = {
      id, name, type: "docker", url, secret,
      region: region || "default",
      max_instances: maxInstances || 50,
      priority: priority || 5,
      cost_per_hour: String(costPerHour || 0.01),
      enabled: enabled === false ? 0 : 1,
    };
    const result = await insertProvider(row);

    // Register in live ComputePool
    if (row.enabled) {
      try {
        registerProviderFromDb(row);
      } catch (regErr) {
        console.error(`Failed to register provider ${id} in pool:`, regErr.message);
      }
    }
    res.json(result);
  } catch (error) {
    console.error("Admin create provider failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/admin/providers/:id", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  const { name, url, secret, region, maxInstances, priority, costPerHour, enabled } = req.body;
  try {
    const existing = await getProviderById(id);
    if (!existing) return res.status(404).json({ error: "Provider not found" });

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (url !== undefined) updates.url = url;
    if (secret !== undefined) updates.secret = secret;
    if (region !== undefined) updates.region = region;
    if (maxInstances !== undefined) updates.max_instances = maxInstances;
    if (priority !== undefined) updates.priority = priority;
    if (costPerHour !== undefined) updates.cost_per_hour = String(costPerHour);
    if (enabled !== undefined) updates.enabled = enabled ? 1 : 0;

    const result = await updateDbProvider(id, updates);

    // Re-register in ComputePool
    try { computePool.unregisterProvider(id); } catch {}
    const updated = await getProviderById(id);
    if (updated && updated.enabled) {
      try { registerProviderFromDb(updated); } catch (regErr) {
        console.error(`Failed to re-register provider ${id}:`, regErr.message);
      }
    }
    res.json(updated);
  } catch (error) {
    console.error("Admin update provider failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/providers/:id", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  try {
    const existing = await getProviderById(id);
    if (!existing) return res.status(404).json({ error: "Provider not found" });

    await deleteDbProvider(id);
    try { computePool.unregisterProvider(id); } catch {}
    res.json({ deleted: true, id });
  } catch (error) {
    console.error("Admin delete provider failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.patch("/api/admin/providers/:id/enable", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  const { enabled } = req.body ?? {};
  if (typeof enabled !== "boolean") {
    return res.status(400).json({ error: "body.enabled (boolean) is required" });
  }
  try {
    await updateDbProvider(id, { enabled: enabled ? 1 : 0 });
    computePool.setProviderEnabled(id, enabled);

    // If enabling and not registered, register it
    if (enabled && !computePool.getProvider(id)) {
      const p = await getProviderById(id);
      if (p) {
        try { registerProviderFromDb(p); } catch {}
      }
    }
    res.json({ providerId: id, enabled });
  } catch (error) {
    console.error("Admin toggle provider failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Settings ---

app.get("/api/admin/settings", requireAdminWallet, (_req, res) => {
  res.json(settingsCache.getAll());
});

app.put("/api/admin/settings", requireAdminWallet, async (req, res) => {
  const { settings: entries } = req.body;
  if (!Array.isArray(entries)) {
    return res.status(400).json({ error: "body.settings must be an array of {key, value}" });
  }
  try {
    await settingsCache.setMultiple(entries);
    res.json(settingsCache.getAll());
  } catch (error) {
    console.error("Admin update settings failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: VPS Provisioning ---

app.post("/api/admin/providers/:id/provision", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  const { host, port, username, password, privateKey, repoUrl, githubToken } = req.body;
  if (!host) {
    return res.status(400).json({ error: "host is required" });
  }
  if (!password && !privateKey) {
    return res.status(400).json({ error: "password or privateKey is required" });
  }
  try {
    const provider = await getProviderById(id);
    if (!provider) return res.status(404).json({ error: "Provider not found" });

    // Build authenticated git URL if GitHub token provided
    let finalRepoUrl = repoUrl;
    if (githubToken && repoUrl) {
      try {
        const parsed = new URL(repoUrl);
        parsed.username = githubToken;
        parsed.password = 'x-oauth-basic';
        finalRepoUrl = parsed.toString();
      } catch {
        // If URL parsing fails, embed token directly
        finalRepoUrl = repoUrl.replace('https://', `https://${githubToken}@`);
      }
    }

    const result = await provisioner.startProvisioning(
      id,
      { host, port: port || 22, username: username || "root", password, privateKey },
      provider.secret,
      finalRepoUrl,
    );
    res.json(result);
  } catch (error) {
    console.error("Provisioning start failed:", error.message);
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/admin/providers/:id/provision/status", requireAdminWallet, (req, res) => {
  const job = provisioner.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: "No provisioning job found" });
  res.json(job);
});

app.get("/api/admin/providers/:id/provision/stream", requireAdminWallet, (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const interval = setInterval(() => {
    const job = provisioner.getJob(req.params.id);
    if (!job) {
      res.write(`data: ${JSON.stringify({ status: "not_found" })}\n\n`);
      clearInterval(interval);
      res.end();
      return;
    }
    res.write(`data: ${JSON.stringify(job)}\n\n`);
    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") {
      clearInterval(interval);
      res.end();
    }
  }, 1000);

  req.on("close", () => clearInterval(interval));
});

app.post("/api/admin/providers/:id/provision/cancel", requireAdminWallet, (req, res) => {
  const cancelled = provisioner.cancelJob(req.params.id);
  if (!cancelled) {
    return res.status(400).json({ error: "No active provisioning job to cancel" });
  }
  res.json({ status: "cancelled" });
});

// =============================================
// Health check
// =============================================

app.get("/health", async (_req, res) => {
  try {
    const count = await getInstanceCount();
    const poolHealth = await computePool.health();
    res.json({
      status: poolHealth.status === "ok" ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      database: { count },
      computePool: { status: poolHealth.status, providers: poolHealth.summary },
    });
  } catch {
    res.status(500).json({ status: "error", timestamp: new Date().toISOString() });
  }
});

// =============================================
// Bootstrap: load settings + providers from DB, then start
// =============================================

async function bootstrap() {
  // 1. Load settings from database
  try {
    await settingsCache.loadSettings();
  } catch (err) {
    console.warn("Could not load settings from DB (table may not exist yet):", err.message);
  }

  // 2. Load providers from database
  let dbProviderCount = 0;
  try {
    const dbProviders = await getDbProviders();
    for (const p of dbProviders) {
      if (!p.enabled) continue;
      try {
        registerProviderFromDb(p);
        dbProviderCount++;
      } catch (err) {
        console.error(`Failed to register provider ${p.id}:`, err.message);
      }
    }
    if (dbProviderCount > 0) {
      console.log(`Registered ${dbProviderCount} provider(s) from database`);
    }
  } catch (err) {
    console.warn("Could not load providers from DB (table may not exist yet):", err.message);
  }

  // 3. Env var fallback if no providers loaded from DB
  if (dbProviderCount === 0) {
    if (process.env.DOCKER_PROVIDERS) {
      try {
        const envProviders = JSON.parse(process.env.DOCKER_PROVIDERS);
        for (const p of envProviders) {
          if (!p.id || !p.url || !p.secret) continue;
          computePool.registerProvider(
            p.id,
            new DockerProvider({
              id: p.id, name: p.name || p.id, url: p.url, secret: p.secret,
              region: p.region || "default",
              maxInstances: parseInt(p.maxInstances) || 50,
              priority: parseInt(p.priority) || 5,
              enabled: p.enabled !== false,
            }),
            {
              priority: parseInt(p.priority) || 5,
              costPerHour: parseFloat(p.costPerHour) || 0.01,
              region: p.region || "default",
            },
          );
        }
        console.log(`Registered ${envProviders.length} provider(s) from DOCKER_PROVIDERS env`);
      } catch (err) {
        console.error("Failed to parse DOCKER_PROVIDERS:", err.message);
      }
    } else if (SPAWN_AGENT_SECRET) {
      computePool.registerProvider(
        "docker-default",
        new DockerProvider({
          id: "docker-default", name: "Default Docker Provider",
          url: SPAWN_AGENT_URL, secret: SPAWN_AGENT_SECRET,
          region: process.env.DOCKER_PROVIDER_REGION || "default",
          maxInstances: parseInt(process.env.DOCKER_PROVIDER_MAX_INSTANCES) || 50,
          priority: parseInt(process.env.DOCKER_PROVIDER_PRIORITY) || 5,
          enabled: process.env.DOCKER_PROVIDER_ENABLED !== "false",
        }),
        {
          priority: parseInt(process.env.DOCKER_PROVIDER_PRIORITY) || 5,
          costPerHour: parseFloat(process.env.DOCKER_PROVIDER_COST) || 0.01,
          region: process.env.DOCKER_PROVIDER_REGION || "default",
        },
      );
      console.log("Registered 1 provider from SPAWN_AGENT_URL env");
    } else {
      console.warn("No providers configured. Add via admin panel or env vars.");
    }
  }

  // 4. Start server
  app.listen(PORT, () => {
    console.log(`Control Plane API running on port ${PORT}`);
    console.log(`Admin wallets: ${ADMIN_WALLETS.length > 0 ? ADMIN_WALLETS.join(", ") : "(none - set ADMIN_WALLETS env)"}`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  });
}

bootstrap().catch((err) => {
  console.error("Bootstrap failed:", err);
  process.exit(1);
});
