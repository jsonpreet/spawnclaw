import express from "express";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";
import crypto from "crypto";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { handleChatConnection } from "./ws-chat-proxy.js";
import { callGatewayRpc } from "./ws-chat-proxy.js";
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
  getInstanceGatewayInfo,
  getChannelsByInstanceId,
  insertInstance,
  insertInstanceChannels,
  updateInstanceStatus,
  updateInstanceModels,
  updateInstanceName,
  deleteInstance,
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
  db,
  getAllProviders as getDbProviders,
  getUserLedgerTotals,
  updateUserBalance,
  getProviderById,
  insertProvider,
  updateProvider as updateDbProvider,
  deleteProvider as deleteDbProvider,
  getAllUsers,
  getAllInstances as getDbAllInstances,
  getInstanceById,
  getAdminStats,
  getRunningInstanceCountByProvider,
  getTotalInstanceCountByProvider,
  // AI Providers
  getAllAiProviders,
  getAiProviderById,
  insertAiProvider,
  updateAiProvider,
  deleteAiProvider,
  getEnabledAiProviders,
  // Channels
  getAllChannels,
  getChannelById as getChannelConfigById,
  insertChannel,
  updateChannel,
  deleteChannel,
  getEnabledChannels,
  // Credit Packages
  getAllCreditPackages,
  getCreditPackageById,
  insertCreditPackage,
  updateCreditPackage,
  deleteCreditPackage,
  getEnabledCreditPackages,
  // Credits
  getUserCredits,
  getUserCreditsFromInstances,
  incrementUserCredits,
  decrementUserCredits,
  deductUserCredits,
  updateLastFreeCredit,
  insertCreditTransaction,
  getCreditTransactionsByUser,
  // Coupons
  getAllCoupons,
  getCouponById,
  getCouponByCode,
  insertCoupon,
  updateCoupon,
  deleteCoupon,
  incrementCouponUsage,
  insertCouponRedemption,
  getCouponRedemptionsByUser,
  // Instance Packages
  getAllInstancePackages,
  getInstancePackageById,
  insertInstancePackage,
  updateInstancePackage,
  deleteInstancePackage,
  getEnabledInstancePackages,
  // OpenRouter Keys
  insertOpenRouterKey,
  getActiveKeysByUser,
  getOpenRouterKeyByInstance,
  updateOpenRouterKeyStatus,
  updateOpenRouterKeyLimit,
  getAllOpenRouterKeys,
  // AI Usage
  getAiUsageByUser,
  getAiUsageSummaryByUser,
  getAiUsageByInstance,
  getPlatformUsageSummary,
  // Billing
  getDepositsByUser,
  getPaymentsByUser,
  getAllDeposits,
  getAllPayments,
  getAllCreditTransactions,
  getAllUserWallets,
  // Wallets
  getUserWallet,
  createOrUpdateUserWallet,
  // Seed
  seedAiProviders,
  seedChannels,
  seedInstancePackages,
  getAllProviders,
} from "./db.js";
import * as openrouterKeysService from "./openrouter-keys.js";
import { startUsageSync } from "./usage-sync.js";
import * as settingsCache from "./settings-cache.js";
import * as provisioner from "./provisioner.js";
import { ComputePool, SchedulerStrategy } from "./providers/compute-pool.js";
import { DockerProvider } from "./providers/docker.js";
import { resolveAuthWallet, verifyDynamicJwt } from "./auth.js";
import {
  generateEncryptedWallet,
  getUsdcBalance,
  transferUsdcFromWallet,
} from "./wallet-utils.js";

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

// Register default Docker provider from environment
if (process.env.SPAWN_AGENT_URL && process.env.SPAWN_AGENT_SECRET) {
  const dockerEnabled = process.env.DOCKER_PROVIDER_ENABLED !== "false";
  computePool.registerProvider(
    "docker-default",
    new DockerProvider({
      id: "docker-default",
      name: "Default Docker Provider",
      url: process.env.SPAWN_AGENT_URL,
      secret: process.env.SPAWN_AGENT_SECRET,
      region: process.env.DOCKER_PROVIDER_REGION || "default",
      maxInstances: parseInt(process.env.DOCKER_PROVIDER_MAX_INSTANCES) || 50,
      priority: parseInt(process.env.DOCKER_PROVIDER_PRIORITY) || 5,
      enabled: dockerEnabled,
    }),
    {
      priority: parseInt(process.env.DOCKER_PROVIDER_PRIORITY) || 5,
      costPerHour: parseFloat(process.env.DOCKER_PROVIDER_COST) || 0.01,
      region: process.env.DOCKER_PROVIDER_REGION || "default",
      enabled: dockerEnabled,
    },
  );
}

// Helper to register a provider in ComputePool from a DB row
function registerProviderFromDb(p) {
  const secret = process.env.SPAWN_AGENT_SECRET || p.secret;
  computePool.registerProvider(
    p.id,
    new DockerProvider({
      id: p.id,
      name: p.name,
      url: p.url,
      secret: secret,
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

// CORS: restrict to known origins in production
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors(
    ALLOWED_ORIGINS.length > 0
      ? {
          origin: (origin, cb) => {
            // Allow requests with no origin (server-to-server, curl, mobile)
            if (!origin || ALLOWED_ORIGINS.includes(origin)) {
              cb(null, true);
            } else {
              cb(new Error("Not allowed by CORS"));
            }
          },
          credentials: true,
          exposedHeaders: [
            "PAYMENT-REQUIRED",
            "PAYMENT-RESPONSE",
            "X-PAYMENT-RESPONSE",
          ],
        }
      : {
          exposedHeaders: [
            "PAYMENT-REQUIRED",
            "PAYMENT-RESPONSE",
            "X-PAYMENT-RESPONSE",
          ],
        },
  ),
);

// Limit JSON body to 1MB to prevent large-payload DoS
app.use(express.json({ limit: "1mb" }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  next();
});
app.use(
  rateLimiter({
    skip: () => process.env.NODE_ENV === "test",
  }),
);

function getRawToken(req) {
  return req.headers.authorization?.replace("Bearer ", "");
}

// Resolve wallet from JWT or raw wallet address (legacy)
async function resolveWallet(req) {
  const token = getRawToken(req);
  if (!token) return null;
  return resolveAuthWallet(token);
}

const DEFAULT_OPENROUTER_MODEL = "openrouter/auto";

function normalizeOpenRouterModel(modelRef) {
  const trimmed = String(modelRef || "").trim();
  if (!trimmed) return DEFAULT_OPENROUTER_MODEL;

  if (trimmed.toLowerCase() === "auto") return DEFAULT_OPENROUTER_MODEL;
  if (trimmed.startsWith("openrouter/")) return trimmed;

  // OpenRouter model IDs are often "provider/model", while OpenClaw expects
  // refs in the form "openrouter/provider/model" when using OpenRouter auth.
  if (trimmed.includes("/")) return `openrouter/${trimmed}`;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("gpt-") || lower.startsWith("o")) {
    return `openrouter/openai/${trimmed}`;
  }
  if (lower.startsWith("claude")) {
    return `openrouter/anthropic/${trimmed}`;
  }
  if (lower.startsWith("gemini")) {
    return `openrouter/google/${trimmed}`;
  }

  return `openrouter/${trimmed}`;
}

function resolveRequestedModel({ model, selectedModels }) {
  const firstSelected = Array.isArray(selectedModels)
    ? selectedModels.find((m) => typeof m === "string" && m.trim())
    : null;
  const requested =
    typeof model === "string" && model.trim() ? model.trim() : firstSelected;

  return normalizeOpenRouterModel(requested);
}

function sanitizeSecret(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r/g, "").trim();
}

function normalizeChannelConfig(input) {
  if (!input || typeof input !== "object") return {};
  const normalized = {};
  for (const [key, value] of Object.entries(input)) {
    normalized[key] = typeof value === "string" ? sanitizeSecret(value) : value;
  }
  return normalized;
}

async function requireAdminWallet(req, res, next) {
  const token = getRawToken(req);
  if (!token) return res.status(403).json({ error: "Forbidden: not an admin" });

  let wallet;
  // Try JWT first (has dots)
  if (token.includes(".")) {
    try {
      const result = await verifyDynamicJwt(token);
      wallet = result.wallet;
    } catch (err) {
      console.error("JWT Verification failed:", err.message);
      return res
        .status(403)
        .json({ error: `Forbidden: invalid token (${err.message})` });
    }
  } else {
    // Legacy raw wallet
    wallet = token;
  }

  // Check wallet-based admin
  if (wallet) {
    const w = wallet.toLowerCase();
    // Debug logging for auth issues
    console.log(`[Auth] Checking wallet: '${w}'`);
    console.log(`[Auth] Admin list:`, ADMIN_WALLETS);

    if (ADMIN_WALLETS.includes(w)) {
      req.adminWallet = w;
      return next();
    }
  }
  // Fallback: legacy ADMIN_SECRET
  if (token && ADMIN_SECRET && token === ADMIN_SECRET) {
    return next();
  }
  return res.status(403).json({
    error: `Forbidden: ${wallet || "unknown"} is not an admin wallet.`,
  });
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

// Get user's balance
app.get("/api/balance", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(wallet);

    const balance = await getUserBalance(user.id);

    // Get minimum price from enabled instance packages
    const instancePkgs = await getEnabledInstancePackages();
    const minPrice =
      instancePkgs.length > 0
        ? Math.min(
            ...instancePkgs
              .map((p) => Number(p.price_usd) || 0)
              .filter((p) => p > 0),
          )
        : settingsCache.getNumber("INSTANCE_COST_USD") || 15;

    const packages = minPrice > 0 ? Math.floor(balance / minPrice) : 0;
    const ledger = await getUserLedgerTotals(user.id);

    res.json({
      balance,
      packages,
      minPackagePrice: minPrice,
      totalDeposits: ledger.totalDeposits,
      totalPayments: ledger.totalPayments,
    });
  } catch (error) {
    console.error("Get balance error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get or create user's deposit wallet
app.get("/api/wallet", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(wallet);

    // Check if user already has a deposit wallet
    let userWallet = await getUserWallet(user.id);

    if (!userWallet) {
      // Generate a new wallet for the user
      if (!process.env.WALLET_ENCRYPTION_KEY) {
        console.error(
          "WALLET_ENCRYPTION_KEY not set - cannot generate user wallet",
        );
        return res
          .status(500)
          .json({ error: "Wallet generation not configured" });
      }

      const newWallet = generateEncryptedWallet();
      userWallet = await createOrUpdateUserWallet(
        user.id,
        newWallet.address,
        newWallet.encryptedMnemonic,
        newWallet.encryptionIv,
        "base",
      );
      console.log(
        `[wallet] Generated new deposit wallet for user ${user.id}: ${newWallet.address}`,
      );
    }

    res.json({
      address: userWallet.address,
      chain: userWallet.chain,
      createdAt: userWallet.created_at,
    });
  } catch (error) {
    console.error("Get wallet error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get pricing info
app.get("/api/pricing", (_req, res) => {
  const instanceCostUsd = settingsCache.getNumber("INSTANCE_COST_USD") || 15;
  res.json({
    instanceCostUsd,
    chains: {},
  });
});

// =============================================
// Deposit Verification
// =============================================

app.post("/api/deposits/verify", async (req, res) => {
  const authWallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!authWallet) return res.status(401).json({ error: "Unauthorized" });

  const { txHash, chain } = req.body;
  if (!txHash || !chain) {
    return res.status(400).json({ error: "txHash and chain are required" });
  }

  try {
    const user = await ensureUserByWallet(authWallet);

    // Check if already verified
    const existingDeposit = await getDepositByTxHash(txHash);
    if (existingDeposit) {
      return res.status(400).json({ error: "Transaction already verified" });
    }

    // Get user's deposit wallet
    let userWallet = await getUserWallet(user.id);
    if (!userWallet) {
      // Generate a new wallet for the user if they don't have one
      if (!process.env.WALLET_ENCRYPTION_KEY) {
        return res
          .status(500)
          .json({ error: "Wallet generation not configured" });
      }
      const newWallet = generateEncryptedWallet();
      userWallet = await createOrUpdateUserWallet(
        user.id,
        newWallet.address,
        newWallet.encryptedMnemonic,
        newWallet.encryptionIv,
        "base",
      );
      console.log(
        `[wallet] Generated new deposit wallet for user ${user.id}: ${newWallet.address}`,
      );
    }

    const instanceCostUsd = settingsCache.getNumber("INSTANCE_COST_USD") || 15;

    let amount = 0n;
    let decimals = 6; // USDC decimals

    // Verify transfer to user's personal deposit wallet
    const depositAddress = userWallet.address;

    if (chain === "base") {
      const tokenAddress = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // USDC on Base
      const rpcUrl = "https://mainnet.base.org";
      // Verify that USDC was transferred TO the user's deposit wallet (from any sender)
      const result = await verifyBaseDeposit(
        txHash,
        depositAddress, // to address (the user's deposit wallet)
        tokenAddress,
        rpcUrl,
      );
      amount = result.amount;
    } else {
      return res.status(400).json({ error: "Unsupported chain. Use 'base'" });
    }

    // Calculate USD value (USDC is 1:1 with USD)
    const usdValue = Number(amount) / Math.pow(10, decimals);

    if (usdValue < 1) {
      return res.status(400).json({
        error: `Deposit amount too small: $${usdValue.toFixed(2)}. Minimum: $1.00`,
      });
    }

    // Record deposit
    await insertDeposit({
      user_id: user.id,
      chain,
      tx_hash: txHash,
      from_address: authWallet,
      amount: usdValue.toFixed(2),
      description: `USDC deposit via ${chain}`,
    });

    // Increment user's balance
    await incrementUserBalance(user.id, usdValue);

    const newBalance = await getUserBalance(user.id);
    const packages = Math.floor(newBalance / instanceCostUsd);

    res.json({
      success: true,
      amount: usdValue.toFixed(2),
      credited: usdValue,
      newBalance,
      packages,
      message: `Successfully deposited $${usdValue.toFixed(2)}`,
    });
  } catch (error) {
    console.error("Deposit verification error:", error.message);
    res.status(400).json({ error: error.message });
  }
});

// Get user's deposit history
app.get("/api/deposits", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(wallet);

    const deposits = await getDepositsByUser(user.id);
    res.json(deposits);
  } catch (error) {
    console.error("Get deposits error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// List user's instances
app.get("/api/instances", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(wallet);

    const instances = await getInstancesByUserId(user.id);
    res.json(instances);
  } catch (error) {
    console.error("List instances error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get single instance
app.get("/api/instances/:id", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    res.json(instance);
  } catch (error) {
    console.error("Get instance error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Delete instance (user)
app.delete("/api/instances/:id", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    // Delete the instance (this will also stop it on the provider)
    await deleteInstance(instance.id);

    res.json({ success: true, message: "Instance deleted successfully" });
  } catch (error) {
    console.error("Delete instance error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get instance logs
app.get("/api/instances/:id/logs", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const logs = await provider.logs(instance.id);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update instance name
app.patch("/api/instances/:id/name", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const { name } = req.body;
    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return res.status(400).json({ error: "Name is required" });
    }

    await updateInstanceName(instance.id, name.trim());

    res.json({ success: true, name: name.trim() });
  } catch (error) {
    console.error("Update instance name error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== CRON JOB MANAGEMENT ENDPOINTS =====

// List cron jobs for an instance
app.get("/api/instances/:id/cron/jobs", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.list",
      { includeDisabled: true },
    );

    res.json(result.jobs || []);
  } catch (error) {
    console.error("List cron jobs failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get cron job status
app.get("/api/instances/:id/cron/status", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.status",
      {},
    );

    res.json(result);
  } catch (error) {
    console.error("Get cron status failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Add a cron job
app.post("/api/instances/:id/cron/jobs", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.add",
      req.body,
    );

    res.json(result);
  } catch (error) {
    console.error("Add cron job failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Update a cron job
app.patch("/api/instances/:id/cron/jobs/:jobId", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.update",
      { id: req.params.jobId, patch: req.body },
    );

    res.json(result);
  } catch (error) {
    console.error("Update cron job failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Delete a cron job
app.delete("/api/instances/:id/cron/jobs/:jobId", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.remove",
      { id: req.params.jobId },
    );

    res.json(result);
  } catch (error) {
    console.error("Delete cron job failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Run a cron job
app.post("/api/instances/:id/cron/jobs/:jobId/run", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.run",
      { id: req.params.jobId, mode: "force" },
    );

    res.json(result);
  } catch (error) {
    console.error("Run cron job failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get cron job run history
app.get("/api/instances/:id/cron/jobs/:jobId/runs", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceGatewayInfo(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    if (!instance.gatewayendpoint) {
      return res
        .status(400)
        .json({ error: "Instance has no gateway endpoint" });
    }

    if (!instance.gatewaytoken) {
      return res.status(400).json({ error: "Instance has no gateway token" });
    }

    const result = await callGatewayRpc(
      instance.gatewayendpoint,
      instance.gatewaytoken,
      "cron.runs",
      { id: req.params.jobId, limit: 50 },
    );

    res.json(result.entries || []);
  } catch (error) {
    console.error("Get cron runs failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== WORKSPACE FILE MANAGEMENT ENDPOINTS =====
// Allow users to edit agent skill.md, heartbeat.md and other markdown files

// List workspace files
app.get("/api/instances/:id/workspace/files", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const subPath = req.query.path || ".";
    const data = await provider.listWorkspaceFiles(instance.id, subPath);
    res.json(data);
  } catch (error) {
    console.error("Workspace files list error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Read workspace file
app.get("/api/instances/:id/workspace/file", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const filePath = req.query.path;
    if (!filePath)
      return res.status(400).json({ error: "File path is required" });

    const data = await provider.readWorkspaceFile(instance.id, filePath);
    res.json(data);
  } catch (error) {
    console.error("Workspace file read error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Write workspace file
app.post("/api/instances/:id/workspace/file", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const { path: filePath, content } = req.body;
    if (!filePath || content === undefined) {
      return res
        .status(400)
        .json({ error: "File path and content are required" });
    }

    const data = await provider.writeWorkspaceFile(
      instance.id,
      filePath,
      content,
    );
    res.json(data);
  } catch (error) {
    console.error("Workspace file write error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Delete workspace file
app.delete("/api/instances/:id/workspace/file", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const filePath = req.query.path;
    if (!filePath)
      return res.status(400).json({ error: "File path is required" });

    const data = await provider.deleteWorkspaceFile(instance.id, filePath);
    res.json(data);
  } catch (error) {
    console.error("Workspace file delete error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Download workspace directory as zip
app.get("/api/instances/:id/workspace/zip", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const dirPath = req.query.path || "workspace";

    // Call spawn-agent to get zip
    const baseUrl = provider.url;
    const apiKey = process.env.SPAWN_AGENT_API_KEY;

    const response = await fetch(
      `${baseUrl}/workspace/${instance.id}/zip?path=${encodeURIComponent(dirPath)}`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      },
    );

    if (!response.ok) {
      const err = await response
        .json()
        .catch(() => ({ error: "Download failed" }));
      return res.status(response.status).json(err);
    }

    // Forward the zip file
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${dirPath.split("/").pop()}.zip"`,
    );

    const buffer = await response.arrayBuffer();
    res.send(Buffer.from(buffer));
  } catch (error) {
    console.error("Download workspace zip error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get instance status
app.post("/api/instances/:id/status", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    try {
      const statusData = await provider.status(instance.id);
      res.json({
        instanceId: instance.id,
        status: statusData.status || "error",
        lastChecked: new Date().toISOString(),
      });
    } catch (providerError) {
      // If provider check fails, return the stored status or error
      console.error("Provider status error:", providerError.message);
      res.json({
        instanceId: instance.id,
        status: instance.status || "error",
        lastChecked: new Date().toISOString(),
      });
    }
  } catch (error) {
    console.error("Instance status error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Heartbeat - ping container
app.post("/api/instances/:id/heartbeat", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(wallet);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const heartbeatData = await provider.ping(instance.id);
    res.json(heartbeatData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ===== AI MODEL MANAGEMENT =====
// Allow users to change the AI model for an instance

// Change AI model for an instance
app.post("/api/instances/:id/model", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const { model } = req.body;
  if (!model) {
    return res.status(400).json({ error: "Model identifier is required" });
  }

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    // Add openrouter/ prefix if not present (OpenRouter format)
    const modelId = model.startsWith("openrouter/")
      ? model
      : `openrouter/${model}`;

    // Save model to database so it persists across restarts
    await updateInstanceModels(instance.id, [modelId]);

    const data = await provider.changeModel(instance.id, modelId);
    res.json(data);
  } catch (error) {
    console.error("Model change error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== TELEGRAM RECONFIGURATION ENDPOINTS =====

// Get Telegram configuration
app.get("/api/instances/:id/telegram/config", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    try {
      const data = await provider.getTelegramConfig(instance.id);
      res.json(data);
    } catch (providerError) {
      // Instance not running or other provider error
      console.error("Provider error:", providerError.message);
      res.json({
        dmPolicy: "pairing",
        groupPolicy: "allowlist",
        allowFrom: [],
        error: "Instance is not running",
      });
    }
  } catch (error) {
    console.error("Get Telegram config error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Reconfigure Telegram bot
app.post("/api/instances/:id/telegram/reconfigure", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const { botToken, dmPolicy, groupPolicy, allowFrom } = req.body;

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const data = await provider.reconfigureTelegram(instance.id, {
      botToken,
      dmPolicy,
      groupPolicy,
      allowFrom,
    });
    res.json(data);
  } catch (error) {
    console.error("Telegram reconfigure error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// ===== CONFIG FILE MANAGEMENT ENDPOINTS =====
// Allow users to view and edit OpenClaw configuration files

// List directory contents in ~/.openclaw
app.get("/api/instances/:id/config/list", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const subPath = req.query.path || ".openclaw";
    const data = await provider.listConfigDirectory(instance.id, subPath);
    res.json(data);
  } catch (error) {
    console.error("Config list error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Read config file
app.get("/api/instances/:id/config/read", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const filePath = req.query.path || ".openclaw/openclaw.json";
    const data = await provider.readConfigFile(instance.id, filePath);
    res.json(data);
  } catch (error) {
    console.error("Config read error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get config file info (size, created, modified)
app.get("/api/instances/:id/config/info", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const filePath = req.query.path;
    if (!filePath) return res.status(400).json({ error: "path is required" });

    try {
      const data = await provider.getFileInfo(instance.id, filePath);
      res.json(data);
    } catch (err) {
      // Fallback: try to get info from read
      const fileData = await provider.readConfigFile(instance.id, filePath);
      res.json({
        path: filePath,
        size: fileData.size || 0,
        modified: fileData.modified || null,
        created: fileData.created || null,
      });
    }
  } catch (error) {
    console.error("Config info error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Write/update config file
app.post("/api/instances/:id/config/write", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const { path: filePath, content } = req.body;
    if (!filePath || content === undefined) {
      return res
        .status(400)
        .json({ error: "File path and content are required" });
    }

    const data = await provider.writeConfigFile(instance.id, filePath, content);
    res.json(data);
  } catch (error) {
    console.error("Config write error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Proxy endpoints for advanced features (Analytics, Pairing, WhatsApp)
// These route through the provider to the spawn-agent

app.get("/api/analytics/summary", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const providers = computePool.getProviders();
    if (!providers || providers.length === 0)
      return res.status(400).json({ error: "Provider not available" });

    const provider = computePool.getProvider(providers[0].id);
    const data = await provider.getAnalyticsSummary();

    // Enrich with instance names from database
    const instanceIds = data.instances?.map((i) => i.instanceId) || [];
    const instanceNames = {};
    for (const id of instanceIds) {
      const inst = await getInstanceById(id);
      if (inst) instanceNames[id] = inst.name;
    }

    // Add name to each instance
    if (data.instances) {
      data.instances = data.instances.map((i) => ({
        ...i,
        name: instanceNames[i.instanceId] || i.instanceId,
      }));
    }

    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/instances/:id/analytics", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId); // Fixed: pass userId string, not req
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const data = await provider.getInstanceAnalytics(instance.id);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/instances/:id/pairing/telegram", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    const data = await provider.getTelegramPairingRequests(instance.id);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/instances/:id/pairing/telegram/approve", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const { code, notify } = req.body;
    const provider = computePool.getProvider(instance.provider_id);
    const data = await provider.approveTelegramPairing(
      instance.id,
      code,
      notify,
    );
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/instances/:id/whatsapp/qr", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const { force } = req.body;
    const provider = computePool.getProvider(instance.provider_id);
    const data = await provider.generateWhatsAppQR(instance.id, force);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/instances/:id/whatsapp/status", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    console.log("[Model Change] Received model:", model);

    // Add openrouter/ prefix if not present (OpenRouter format)
    const modelId = model.startsWith("openrouter/")
      ? model
      : `openrouter/${model}`;
    console.log("[Model Change] Sending model to provider:", modelId);

    const data = await provider.changeModel(instance.id, modelId);
    console.log("[Model Change] Provider response:", data);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all skills for an instance
app.get("/api/instances/:id/skills", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const data = await provider.getSkills(instance.id);
    res.json(data);
  } catch (error) {
    console.error("Get skills error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Toggle a skill enabled/disabled
app.post("/api/instances/:id/skills/toggle", async (req, res) => {
  const userId = await resolveWallet(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const { skillName, enabled } = req.body;

  if (!skillName || typeof enabled !== "boolean") {
    return res
      .status(400)
      .json({ error: "skillName and enabled (boolean) are required" });
  }

  try {
    const user = await ensureUserByWallet(userId);
    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const data = await provider.toggleSkill(instance.id, skillName, enabled);
    res.json(data);
  } catch (error) {
    console.error("Toggle skill error:", error.message);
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
    try {
      poolHealth = await computePool.health();
    } catch {}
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

app.patch(
  "/api/admin/users/:id/block",
  requireAdminWallet,
  async (req, res) => {
    const { id } = req.params;
    const { blocked, reason } = req.body ?? {};
    try {
      if (typeof blocked !== "boolean") {
        return res
          .status(400)
          .json({ error: "body.blocked (boolean) is required" });
      }
      await updateUserBlock(id, blocked, reason);
      res.json({
        userId: id,
        blocked,
        blockedAt: blocked ? new Date().toISOString() : null,
      });
    } catch (error) {
      console.error("Block user failed:", error.message);
      res.status(500).json({ error: error.message });
    }
  },
);

// Admin: Manually adjust user platform balance (USD)
app.post("/api/admin/balance/grant", requireAdminWallet, async (req, res) => {
  const { userId, walletAddress, amount, description } = req.body ?? {};
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: "amount must be positive" });
  }
  if (!userId && !walletAddress) {
    return res.status(400).json({ error: "userId or walletAddress required" });
  }
  try {
    let user;
    if (walletAddress) {
      user = await ensureUserByWallet(walletAddress);
    } else {
      user = await getUserByWalletOrId(userId);
    }
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Record as a synthetic deposit + update balance in a single transaction
    await db.transaction(async (tx) => {
      const finalDescription =
        description && String(description).trim().length > 0
          ? String(description).trim()
          : "Admin balance adjustment";

      await insertDeposit(
        {
          id: uuidv4(),
          user_id: user.id,
          chain: "admin_adjustment",
          tx_hash: `admin-refund-${Date.now()}`,
          from_address: user.wallet_address || walletAddress || "admin",
          amount: String(amount),
          description: finalDescription,
        },
        tx,
      );
      await incrementUserBalance(user.id, amount, tx);
    });

    const balanceUsd = await getUserBalance(user.id);
    res.json({
      userId: user.id,
      balance: balanceUsd,
    });
  } catch (error) {
    console.error("Admin balance grant failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Instances ---

app.get("/api/admin/instances", requireAdminWallet, async (_req, res) => {
  try {
    let instances = await getDbAllInstances();
    // Fetch real status from spawn-agent for each instance that has a provider (so UI shows live Docker state)
    const withLiveStatus = await Promise.all(
      instances.map(async (inst) => {
        if (!inst.provider_id) {
          return { ...inst, live_status: inst.status };
        }
        const provider = computePool.getProvider(inst.provider_id);
        if (!provider) {
          return { ...inst, live_status: inst.status };
        }
        try {
          const statusData = await provider.status(inst.id);
          const live = statusData.status || inst.status;
          // Keep DB in sync when live status differs (e.g. container exited)
          if (live !== inst.status) {
            await updateInstanceStatus(inst.id, live);
          }
          return { ...inst, live_status: live };
        } catch (err) {
          // If Docker container not found or not running, mark as stopped
          const errMsg = err.message?.toLowerCase() || "";
          if (
            errMsg.includes("not running") ||
            errMsg.includes("not found") ||
            errMsg.includes("no such")
          ) {
            if (inst.status !== "stopped") {
              await updateInstanceStatus(inst.id, "stopped");
              return { ...inst, live_status: "stopped" };
            }
          }
          return { ...inst, live_status: inst.status };
        }
      }),
    );
    res.json(withLiveStatus);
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

app.delete("/api/admin/instances/:id", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  try {
    const instance = await getInstanceById(id);
    if (!instance) {
      console.warn("Admin delete instance: not found", id);
      return res.status(404).json({ error: "Instance not found" });
    }
    const providerId = instance.provider_id || "docker-default";
    computePool.trackInstance(id, providerId);
    try {
      await computePool.stop(id);
    } catch (stopErr) {
      console.error(
        "Container stop failed (may already be gone):",
        stopErr.message,
      );
    }
    await deleteInstance(id);
    res.json({ deleted: true, instanceId: id });
  } catch (error) {
    console.error("Admin delete instance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Create new instance (user-facing)
app.post("/api/instances/create", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  const {
    activator = "general",
    name,
    channel,
    channelConfig,
    selectedModels = [],
    model,
    packageId,
  } = req.body;

  if (!activator || !channel || !channelConfig) {
    return res.status(400).json({
      error: "Missing required fields: activator, channel, channelConfig",
    });
  }

  try {
    const user = await ensureUserByWallet(wallet);
    if (user.blocked_at)
      return res.status(403).json({ error: "Account is blocked" });

    const effectiveUserId = user.id;

    // Get package price - either from selected package or minimum available
    let instanceCostUsd = 0;
    let selectedPkg = null;

    if (packageId) {
      selectedPkg = await getInstancePackageById(packageId);
      if (!selectedPkg || !selectedPkg.enabled) {
        return res.status(400).json({ error: "Invalid or disabled package" });
      }
      instanceCostUsd = Number(selectedPkg.price_usd) || 0;
    } else {
      // Fallback: use minimum package price
      const instancePkgs = await getEnabledInstancePackages();
      if (instancePkgs.length === 0) {
        instanceCostUsd =
          settingsCache.getNumber("INSTANCE_COST_USD") || DEFAULT_INSTANCE_COST;
      } else {
        instanceCostUsd = Math.min(
          ...instancePkgs
            .map((p) => Number(p.price_usd) || 0)
            .filter((p) => p > 0),
        );
      }
    }

    if (instanceCostUsd <= 0) {
      return res.status(400).json({ error: "Invalid package price" });
    }

    // Check balance and deduct
    const balanceUsd = await getUserBalance(effectiveUserId);
    if (balanceUsd < instanceCostUsd) {
      return res.status(403).json({
        error: `Insufficient balance ($${balanceUsd.toFixed(2)}). Need $${instanceCostUsd.toFixed(2)} for this package.`,
        balanceUsd,
        requiredUsd: instanceCostUsd,
        packageName: selectedPkg?.name || "Default",
      });
    }
    await deductUserBalance(effectiveUserId, instanceCostUsd);

    const instanceId = uuidv4();
    const ch = channel;
    const cc = normalizeChannelConfig(channelConfig);
    const sm = Array.isArray(selectedModels) ? selectedModels : [];
    const requestedModel = resolveRequestedModel({ model, selectedModels: sm });
    const instanceName = name || `Instance-${instanceId.slice(0, 8)}`;
    let normalizedTelegramToken = null;
    let normalizedWhatsappPhone = null;

    let provisionedKeyData = null;
    const provisioningKey = settingsCache.get("OPENROUTER_PROVISIONING_KEY");
    let openrouterApiKeyForInstance =
      settingsCache.get("OPENROUTER_API_KEY") || process.env.OPENROUTER_API_KEY;

    if (provisioningKey) {
      try {
        const keyLimitUsd = selectedPkg
          ? Number(selectedPkg.credits) || 5
          : settingsCache.getNumber("MONTHLY_KEY_LIMIT_USD") || 5;
        const keyResult = await openrouterKeysService.createKey(
          `spawnclaw-${instanceId}`,
          keyLimitUsd,
        );
        provisionedKeyData = keyResult;
        openrouterApiKeyForInstance = keyResult.key;
      } catch (keyErr) {
        console.error(
          "OpenRouter key provisioning failed, using shared key:",
          keyErr.message,
        );
      }
    }

    const spawnConfig = {
      instanceId,
      channel: ch,
      config: cc,
      model: requestedModel,
      memory: process.env.INSTANCE_MEMORY || "1g",
      cpus: process.env.INSTANCE_CPUS || "1",
      gatewayToken: crypto.randomBytes(32).toString("hex"),
      openrouterApiKeys: provisionedKeyData
        ? undefined
        : process.env.OPENROUTER_API_KEYS,
      openrouterApiKey: openrouterApiKeyForInstance,
    };

    switch (ch) {
      case "telegram": {
        const tgToken = sanitizeSecret(
          cc.telegramBotToken ||
            cc.TELEGRAM_BOT_TOKEN ||
            cc.botToken ||
            cc.tgToken,
        );
        if (!tgToken) {
          await incrementUserBalance(effectiveUserId, instanceCostUsd);
          return res.status(400).json({
            error: "telegramBotToken (TELEGRAM_BOT_TOKEN) is required",
          });
        }
        normalizedTelegramToken = tgToken;
        spawnConfig.tgToken = tgToken;
        if (
          cc.pairingMode === "open" ||
          cc.dmPolicy === "open" ||
          cc.TELEGRAM_ALLOW_ALL === "true" ||
          cc.TELEGRAM_ALLOW_ALL === true ||
          cc.telegramAllowAll === "true" ||
          cc.telegramAllowAll === true
        ) {
          spawnConfig.telegramAllowAll = "true";
        }
        break;
      }
      case "whatsapp": {
        const waPhone = sanitizeSecret(
          cc.phoneNumber || cc.allowedPhone || cc.phone || cc.whatsappPhone,
        );
        if (!waPhone) {
          await incrementUserBalance(effectiveUserId, instanceCostUsd);
          return res.status(400).json({ error: "phoneNumber is required" });
        }
        normalizedWhatsappPhone = waPhone;
        spawnConfig.whatsappPhone = waPhone;
        break;
      }
      default:
        await incrementUserBalance(effectiveUserId, instanceCostUsd);
        return res.status(400).json({ error: `Channel ${ch} not supported` });
    }

    let spawnResult;
    try {
      spawnResult = await computePool.spawn(spawnConfig);
    } catch (spawnError) {
      console.error("Spawn failed:", spawnError.message);
      await incrementUserBalance(effectiveUserId, instanceCostUsd);
      return res
        .status(500)
        .json({ error: `Failed to spawn instance: ${spawnError.message}` });
    }

    try {
      await insertInstance({
        id: instanceId,
        user_id: effectiveUserId,
        activator,
        name: instanceName,
        channel: ch,
        channel_config: JSON.stringify(cc),
        selected_models: JSON.stringify([
          requestedModel,
          ...sm.filter((m) => m !== requestedModel),
        ]),
        gateway_endpoint: spawnResult.gatewayEndpoint,
        gateway_token: spawnConfig.gatewayToken,
        container_id: spawnResult.containerId,
        status: spawnResult.status || "running",
        memory: spawnConfig.memory,
        cpus: spawnConfig.cpus,
        provider_id: spawnResult.providerId || "docker-default",
        server_ip: spawnResult.serverIp || null,
      });

      await insertInstanceChannels({
        id: uuidv4(),
        instance_id: instanceId,
        channel_type: ch,
        token:
          ch === "telegram"
            ? sanitizeSecret(
                cc.telegramBotToken ||
                  cc.TELEGRAM_BOT_TOKEN ||
                  cc.botToken ||
                  cc.tgToken,
              )
            : null,
        allowlist:
          ch === "whatsapp"
            ? sanitizeSecret(
                cc.phoneNumber ||
                  cc.allowedPhone ||
                  cc.phone ||
                  cc.whatsappPhone,
              )
            : null,
      });

      await insertPayment({
        id: uuidv4(),
        user_id: effectiveUserId,
        amount: instanceCostUsd,
        currency: "USD",
        status: "completed",
        external_id: null,
        package_type: "instance_create",
        x402_payment_id: null,
        facilitator: null,
        network: null,
      });

      if (provisionedKeyData) {
        try {
          await insertOpenRouterKey({
            user_id: effectiveUserId,
            instance_id: instanceId,
            key_hash: provisionedKeyData.hash,
            key_name: `spawnclaw-${instanceId}`,
            limit_usd: String(provisionedKeyData.limit || 5),
          });
        } catch (keyDbErr) {
          console.error(
            "Failed to save provisioned key to DB:",
            keyDbErr.message,
          );
        }
      }

      res.json({
        instanceId,
        name: instanceName,
        status: spawnResult.status || "running",
        gatewayEndpoint: spawnResult.gatewayEndpoint,
        activator,
        channel: ch,
        model: requestedModel,
        createdAt: new Date().toISOString(),
      });
    } catch (dbError) {
      console.error(
        "DB insert failed, cleaning up container:",
        dbError.message,
      );
      try {
        computePool.trackInstance(
          instanceId,
          spawnResult.providerId || "docker-default",
        );
        await computePool.stop(instanceId);
      } catch (stopError) {
        console.error("Failed to stop orphaned container:", stopError.message);
      }
      await incrementUserBalance(effectiveUserId, instanceCostUsd);
      throw new Error(`Failed to save instance: ${dbError.message}`);
    }
  } catch (error) {
    console.error("Create instance error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Admin create instance for a specific user (optional skipCharge)
app.post("/api/admin/instances", requireAdminWallet, async (req, res) => {
  const {
    userId: bodyUserId,
    walletAddress,
    skipCharge = false,
    activator = "general",
    channel,
    channelConfig,
    selectedModels = [],
    model,
  } = req.body || {};

  const userIdentifier = bodyUserId || walletAddress;
  if (!userIdentifier) {
    return res.status(400).json({
      error: "userId or walletAddress is required",
    });
  }
  if (!activator || !channel || !channelConfig) {
    return res.status(400).json({
      error: "Missing required fields: activator, channel, channelConfig",
    });
  }

  try {
    const user = await getUserByWalletOrId(userIdentifier);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at)
      return res.status(403).json({ error: "Account is blocked" });

    const effectiveUserId = user.id;
    const instanceCostUsd =
      settingsCache.getNumber("INSTANCE_COST_USD") || DEFAULT_INSTANCE_COST;

    if (!skipCharge) {
      const balanceUsd = await getUserBalance(effectiveUserId);
      if (balanceUsd < instanceCostUsd) {
        return res.status(403).json({
          error: `Insufficient balance ($${balanceUsd.toFixed(2)}). Use skipCharge: true to create without charging.`,
          balanceUsd,
          instanceCostUsd,
        });
      }
      await deductUserBalance(effectiveUserId, instanceCostUsd);
    }

    let spawnResult = null;
    const instanceId = uuidv4();
    const ch = channel;
    const cc = normalizeChannelConfig(channelConfig);
    const sm = Array.isArray(selectedModels) ? selectedModels : [];
    const requestedModel = resolveRequestedModel({ model, selectedModels: sm });
    let normalizedTelegramToken = null;
    let normalizedWhatsappPhone = null;

    let provisionedKeyData = null;
    const provisioningKey = settingsCache.get("OPENROUTER_PROVISIONING_KEY");
    let openrouterApiKeyForInstance =
      settingsCache.get("OPENROUTER_API_KEY") || process.env.OPENROUTER_API_KEY;

    if (provisioningKey) {
      try {
        const keyLimitUsd =
          settingsCache.getNumber("MONTHLY_KEY_LIMIT_USD") || 5;
        const keyResult = await openrouterKeysService.createKey(
          `spawnclaw-${instanceId}`,
          keyLimitUsd,
        );
        provisionedKeyData = keyResult;
        openrouterApiKeyForInstance = keyResult.key;
      } catch (keyErr) {
        console.error(
          "OpenRouter key provisioning failed, using shared key:",
          keyErr.message,
        );
      }
    }

    const spawnConfig = {
      instanceId,
      memory: process.env.INSTANCE_MEMORY || "1g",
      cpus: process.env.INSTANCE_CPUS || "1",
      openrouterApiKeys: provisionedKeyData
        ? undefined
        : process.env.OPENROUTER_API_KEYS,
      openrouterApiKey: openrouterApiKeyForInstance,
      model: requestedModel,
      gatewayToken: crypto.randomBytes(32).toString("hex"),
    };

    switch (ch) {
      case "telegram": {
        const tgToken = sanitizeSecret(
          cc.telegramBotToken || cc.TELEGRAM_BOT_TOKEN,
        );
        if (!tgToken) {
          if (!skipCharge)
            await incrementUserBalance(effectiveUserId, instanceCostUsd);
          return res.status(400).json({
            error: "telegramBotToken (TELEGRAM_BOT_TOKEN) is required",
          });
        }
        normalizedTelegramToken = tgToken;
        spawnConfig.tgToken = tgToken;
        if (
          cc.pairingMode === "open" ||
          cc.dmPolicy === "open" ||
          cc.TELEGRAM_ALLOW_ALL === "true" ||
          cc.TELEGRAM_ALLOW_ALL === true
        ) {
          spawnConfig.telegramAllowAll = "true";
        }
        break;
      }
      case "whatsapp":
        normalizedWhatsappPhone = sanitizeSecret(
          cc.phoneNumber || cc.allowedPhone,
        );
        if (!normalizedWhatsappPhone) {
          if (!skipCharge)
            await incrementUserBalance(effectiveUserId, instanceCostUsd);
          return res.status(400).json({ error: "phoneNumber is required" });
        }
        spawnConfig.whatsappPhone = normalizedWhatsappPhone;
        break;
      default:
        if (!skipCharge)
          await incrementUserBalance(effectiveUserId, instanceCostUsd);
        return res.status(400).json({ error: `Channel ${ch} not supported` });
    }

    try {
      spawnResult = await computePool.spawn(spawnConfig);
    } catch (spawnError) {
      console.error("Spawn failed:", spawnError.message);
      if (!skipCharge)
        await incrementUserBalance(effectiveUserId, instanceCostUsd);
      throw new Error(`Failed to spawn instance: ${spawnError.message}`);
    }

    try {
      await insertInstance({
        id: instanceId,
        user_id: effectiveUserId,
        activator,
        channel: ch,
        channel_config: JSON.stringify(cc),
        selected_models: JSON.stringify(sm),
        gateway_endpoint: spawnResult.gatewayEndpoint,
        gateway_token: spawnConfig.gatewayToken,
        container_id: spawnResult.containerId,
        status: spawnResult.status || "running",
        memory: spawnConfig.memory,
        cpus: spawnConfig.cpus,
        provider_id: spawnResult.providerId || "docker-default",
        server_ip: spawnResult.serverIp || null,
      });

      await insertInstanceChannels({
        id: uuidv4(),
        instance_id: instanceId,
        channel_type: ch,
        token: normalizedTelegramToken,
        allowlist: normalizedWhatsappPhone,
      });

      if (!skipCharge) {
        await insertPayment({
          id: uuidv4(),
          user_id: effectiveUserId,
          amount: instanceCostUsd,
          currency: "USD",
          status: "completed",
          external_id: null,
          package_type: "instance_create",
          x402_payment_id: null,
          facilitator: null,
          network: null,
        });
      }

      if (provisionedKeyData) {
        try {
          await insertOpenRouterKey({
            user_id: effectiveUserId,
            instance_id: instanceId,
            key_hash: provisionedKeyData.hash,
            key_name: `spawnclaw-${instanceId}`,
            limit_usd: String(provisionedKeyData.limit || 5),
          });
        } catch (keyDbErr) {
          console.error(
            "Failed to save provisioned key to DB:",
            keyDbErr.message,
          );
        }
      }

      res.status(201).json({
        instanceId,
        status: spawnResult.status || "running",
        gatewayEndpoint: spawnResult.gatewayEndpoint,
        activator,
        channel: ch,
        providerId: spawnResult.providerId,
        providerType: spawnResult.providerType,
        userId: effectiveUserId,
        skipCharge: !!skipCharge,
        createdAt: new Date().toISOString(),
      });
    } catch (dbError) {
      console.error(
        "DB insert failed, cleaning up container:",
        dbError.message,
      );
      try {
        computePool.trackInstance(
          instanceId,
          spawnResult.providerId || "docker-default",
        );
        await computePool.stop(instanceId);
      } catch (stopError) {
        console.error("Failed to stop orphaned container:", stopError.message);
      }
      if (!skipCharge)
        await incrementUserBalance(effectiveUserId, instanceCostUsd);
      throw new Error(`Failed to save instance: ${dbError.message}`);
    }
  } catch (error) {
    console.error("Admin create instance failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post(
  "/api/admin/instances/:id/stop",
  requireAdminWallet,
  async (req, res) => {
    const { id } = req.params;
    try {
      const instance = await getInstanceById(id);
      if (!instance)
        return res.status(404).json({ error: "Instance not found" });
      if (instance.status === "stopped")
        return res.json({ status: "already_stopped" });

      const providerId = instance.provider_id || "docker-default";
      computePool.trackInstance(id, providerId);
      try {
        await computePool.stop(id);
      } catch (stopErr) {
        console.error(
          "Container stop failed (may already be stopped):",
          stopErr.message,
        );
      }
      await updateInstanceStatus(id, "stopped");
      res.json({
        instanceId: id,
        status: "running",
        restartedAt: new Date().toISOString(),
        message: "Instance restarted successfully.",
      });
    } catch (error) {
      console.error("Instance restart error:", error.message);
      res.status(500).json({ error: error.message });
    }
  },
);

// Restart container
app.post("/api/instances/:id/restart", async (req, res) => {
  const wallet = req.headers["authorization"]?.split(" ")[1]?.toLowerCase();
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const result = await provider.restart(instance.id);
    await updateInstanceStatus(req.params.id, "running");

    res.json({
      instanceId: req.params.id,
      status: "running",
      restartedAt: new Date().toISOString(),
      result,
    });
  } catch (error) {
    console.error("Instance restart error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Restart OpenClaw inside container (not the container itself)
app.post("/api/instances/:id/restart-openclaw", async (req, res) => {
  const wallet = await resolveWallet(req);
  const { id } = req.params;
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(id, user.id);
    if (!instance) return res.status(404).json({ error: "Instance not found" });

    const provider = computePool.getProvider(instance.provider_id);
    if (!provider)
      return res.status(400).json({ error: "Provider not available" });

    const result = await provider.restartOpenclaw(instance.id);
    res.json({
      instanceId: id,
      status: "running",
      message: "OpenClaw restarted successfully. Config changes preserved.",
    });
  } catch (error) {
    console.error("OpenClaw restart error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Providers ---

app.get("/api/admin/providers", requireAdminWallet, async (_req, res) => {
  try {
    const dbRows = await getDbProviders();
    const runningCounts = await getRunningInstanceCountByProvider();
    const totalCounts = await getTotalInstanceCountByProvider();
    const providers = await Promise.all(
      dbRows.map(async (p) => {
        const liveProvider = computePool.getProvider(p.id);
        let liveStatus = "unknown";
        if (liveProvider && p.enabled) {
          try {
            const health = await liveProvider.health();
            liveStatus =
              health.status === "ok"
                ? "healthy"
                : health.status === "degraded"
                  ? "degraded"
                  : "unhealthy";
          } catch {
            liveStatus = "unhealthy";
          }
        } else if (!p.enabled) {
          liveStatus = "disabled";
        }
        const { secret, ...safe } = p;
        return {
          ...safe,
          secret_set: !!secret,
          live: !!liveProvider,
          liveStatus,
          enabled: !!p.enabled,
          running_instances: runningCounts[p.id] || 0,
          total_instances: totalCounts[p.id] || 0,
        };
      }),
    );
    res.json(providers);
  } catch (error) {
    console.error("Admin list providers failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/providers", requireAdminWallet, async (req, res) => {
  const {
    id,
    name,
    url,
    secret,
    region,
    maxInstances,
    priority,
    costPerHour,
    enabled,
  } = req.body;
  if (!id || !name || !url || !secret) {
    return res
      .status(400)
      .json({ error: "id, name, url, and secret are required" });
  }
  try {
    const existing = await getProviderById(id);
    if (existing)
      return res.status(409).json({ error: `Provider ${id} already exists` });

    const row = {
      id,
      name,
      type: "docker",
      url,
      secret,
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
        console.error(
          `Failed to register provider ${id} in pool:`,
          regErr.message,
        );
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
  const {
    name,
    url,
    secret,
    region,
    maxInstances,
    priority,
    costPerHour,
    enabled,
  } = req.body;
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
    try {
      computePool.unregisterProvider(id);
    } catch {}
    const updated = await getProviderById(id);
    if (updated && updated.enabled) {
      try {
        registerProviderFromDb(updated);
      } catch (regErr) {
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
    try {
      computePool.unregisterProvider(id);
    } catch {}
    res.json({ deleted: true, id });
  } catch (error) {
    console.error("Admin delete provider failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

app.patch(
  "/api/admin/providers/:id/enable",
  requireAdminWallet,
  async (req, res) => {
    const { id } = req.params;
    const { enabled } = req.body ?? {};
    if (typeof enabled !== "boolean") {
      return res
        .status(400)
        .json({ error: "body.enabled (boolean) is required" });
    }
    try {
      await updateDbProvider(id, { enabled: enabled ? 1 : 0 });
      computePool.setProviderEnabled(id, enabled);

      // If enabling and not registered, register it
      if (enabled && !computePool.getProvider(id)) {
        const p = await getProviderById(id);
        if (p) {
          try {
            registerProviderFromDb(p);
          } catch {}
        }
      }
      res.json({ providerId: id, enabled });
    } catch (error) {
      console.error("Admin toggle provider failed:", error.message);
      res.status(500).json({ error: error.message });
    }
  },
);

// --- Admin: Settings ---

// Sensitive keys that should be masked in settings responses
const SENSITIVE_SETTINGS_KEYS = [
  "OPENROUTER_PROVISIONING_KEY",
  "SPAWN_AGENT_SECRET",
];

app.get("/api/admin/settings", requireAdminWallet, (_req, res) => {
  const all = settingsCache.getAll();
  const masked = { ...all };
  for (const key of SENSITIVE_SETTINGS_KEYS) {
    if (masked[key]) {
      const val = masked[key];
      masked[key] =
        val.length > 8 ? val.slice(0, 4) + "****" + val.slice(-4) : "****";
    }
  }
  res.json(masked);
});

app.put("/api/admin/settings", requireAdminWallet, async (req, res) => {
  const { settings: entries } = req.body;
  if (!Array.isArray(entries)) {
    return res
      .status(400)
      .json({ error: "body.settings must be an array of {key, value}" });
  }
  try {
    await settingsCache.setMultiple(entries);
    const all = settingsCache.getAll();
    const masked = { ...all };
    for (const key of SENSITIVE_SETTINGS_KEYS) {
      if (masked[key]) {
        const val = masked[key];
        masked[key] =
          val.length > 8 ? val.slice(0, 4) + "****" + val.slice(-4) : "****";
      }
    }
    res.json(masked);
  } catch (error) {
    console.error("Admin update settings failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: VPS Provisioning ---

app.post(
  "/api/admin/providers/:id/provision",
  requireAdminWallet,
  async (req, res) => {
    const { id } = req.params;
    const { host, port, username, password, privateKey, repoUrl, githubToken } =
      req.body;
    if (!host) {
      return res.status(400).json({ error: "host is required" });
    }
    if (!password && !privateKey) {
      return res
        .status(400)
        .json({ error: "password or privateKey is required" });
    }
    try {
      const provider = await getProviderById(id);
      if (!provider)
        return res.status(404).json({ error: "Provider not found" });

      // Build authenticated git URL if GitHub token provided
      let finalRepoUrl = repoUrl;
      if (githubToken && repoUrl) {
        try {
          const parsed = new URL(repoUrl);
          // If no username is set in URL, use token as username
          if (!parsed.username) {
            parsed.username = githubToken;
            // Leave password empty for PAT usage (token as username)
            parsed.password = "";
          }
          finalRepoUrl = parsed.toString();
        } catch {
          // Fallback: manual string replacement if URL parsing fails
          // Remove existing auth if any to prevent double auth
          const cleanUrl = repoUrl.replace(/^https?:\/\/[^@]+@/, "https://");
          finalRepoUrl = cleanUrl.replace(
            "https://",
            `https://${githubToken}@`,
          );
        }
      }

      const result = await provisioner.startProvisioning(
        id,
        {
          host,
          port: port || 22,
          username: username || "root",
          password,
          privateKey,
        },
        provider.secret,
        finalRepoUrl,
      );
      res.json(result);
    } catch (error) {
      console.error("Provisioning start failed:", error.message);
      res.status(400).json({ error: error.message });
    }
  },
);

app.get(
  "/api/admin/providers/:id/provision/status",
  requireAdminWallet,
  (req, res) => {
    const job = provisioner.getJob(req.params.id);
    if (!job)
      return res.status(404).json({ error: "No provisioning job found" });
    res.json(job);
  },
);

app.get(
  "/api/admin/providers/:id/provision/stream",
  requireAdminWallet,
  (req, res) => {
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
      if (
        job.status === "completed" ||
        job.status === "failed" ||
        job.status === "cancelled"
      ) {
        clearInterval(interval);
        res.end();
      }
    }, 1000);

    req.on("close", () => clearInterval(interval));
  },
);

app.post(
  "/api/admin/providers/:id/provision/cancel",
  requireAdminWallet,
  (req, res) => {
    const cancelled = provisioner.cancelJob(req.params.id);
    if (!cancelled) {
      return res
        .status(400)
        .json({ error: "No active provisioning job to cancel" });
    }
    res.json({ status: "cancelled" });
  },
);

// --- Admin: AI Providers ---

app.get("/api/admin/ai-providers", requireAdminWallet, async (_req, res) => {
  try {
    const providers = await getAllAiProviders();
    res.json(
      providers.map((p) => ({
        ...p,
        models: JSON.parse(p.models || "[]"),
      })),
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/ai-providers", requireAdminWallet, async (req, res) => {
  const {
    id,
    name,
    type,
    api_key,
    enabled,
    models,
    icon,
    description,
    config,
    priority,
  } = req.body;
  if (!id || !name || !type)
    return res.status(400).json({ error: "id, name, and type are required" });
  try {
    const existing = await getAiProviderById(id);
    if (existing)
      return res
        .status(409)
        .json({ error: `AI provider ${id} already exists` });
    const result = await insertAiProvider({
      id,
      name,
      type,
      api_key: api_key || "",
      enabled: enabled ? 1 : 0,
      models:
        typeof models === "string" ? models : JSON.stringify(models || []),
      icon: icon || "",
      description: description || "",
      config:
        typeof config === "string" ? config : JSON.stringify(config || {}),
      priority: priority || 5,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/admin/ai-providers/:id", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  try {
    const existing = await getAiProviderById(id);
    if (!existing)
      return res.status(404).json({ error: "AI provider not found" });
    const updates = {};
    for (const key of [
      "name",
      "type",
      "api_key",
      "icon",
      "description",
      "priority",
    ]) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (req.body.enabled !== undefined)
      updates.enabled = req.body.enabled ? 1 : 0;
    if (req.body.models !== undefined)
      updates.models =
        typeof req.body.models === "string"
          ? req.body.models
          : JSON.stringify(req.body.models);
    if (req.body.config !== undefined)
      updates.config =
        typeof req.body.config === "string"
          ? req.body.config
          : JSON.stringify(req.body.config);
    const result = await updateAiProvider(id, updates);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete(
  "/api/admin/ai-providers/:id",
  requireAdminWallet,
  async (req, res) => {
    try {
      const existing = await getAiProviderById(req.params.id);
      if (!existing)
        return res.status(404).json({ error: "AI provider not found" });
      await deleteAiProvider(req.params.id);
      res.json({ deleted: true, id: req.params.id });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.patch(
  "/api/admin/ai-providers/:id/enable",
  requireAdminWallet,
  async (req, res) => {
    const { enabled } = req.body ?? {};
    if (typeof enabled !== "boolean")
      return res
        .status(400)
        .json({ error: "body.enabled (boolean) is required" });
    try {
      await updateAiProvider(req.params.id, { enabled: enabled ? 1 : 0 });
      res.json({ id: req.params.id, enabled });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

// --- Admin: AI Provider - Fetch Models ---

app.post(
  "/api/admin/ai-providers/fetch-models",
  requireAdminWallet,
  async (req, res) => {
    const { type, api_key } = req.body;
    if (!type || !api_key)
      return res.status(400).json({ error: "type and api_key are required" });

    try {
      let models = [];

      if (type === "openrouter") {
        const resp = await fetch("https://openrouter.ai/api/v1/models", {
          headers: { Authorization: `Bearer ${api_key}` },
        });
        if (!resp.ok) throw new Error(`OpenRouter API error: ${resp.status}`);
        const data = await resp.json();
        models = (data.data || []).map((m) => ({
          id: m.id,
          name: m.name || m.id,
          context: m.context_length,
          pricing: m.pricing
            ? { prompt: m.pricing.prompt, completion: m.pricing.completion }
            : null,
        }));
      } else if (type === "openai") {
        const resp = await fetch("https://api.openai.com/v1/models", {
          headers: { Authorization: `Bearer ${api_key}` },
        });
        if (!resp.ok) throw new Error(`OpenAI API error: ${resp.status}`);
        const data = await resp.json();
        models = (data.data || [])
          .filter(
            (m) =>
              m.id.startsWith("gpt-") ||
              m.id.startsWith("o") ||
              m.id.startsWith("chatgpt"),
          )
          .map((m) => ({ id: m.id, name: m.id }));
      } else if (type === "anthropic") {
        // Anthropic doesn't have a list models endpoint, return known models
        models = [
          { id: "claude-opus-4-6", name: "Claude Opus 4.6" },
          { id: "claude-sonnet-4-5-20250929", name: "Claude Sonnet 4.5" },
          { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5" },
          { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet" },
          { id: "claude-3-haiku-20240307", name: "Claude 3 Haiku" },
        ];
      } else {
        return res.status(400).json({
          error: `Unknown provider type: ${type}. Supported: openrouter, openai, anthropic`,
        });
      }

      // Sort by name
      models.sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));

      res.json({ models, count: models.length });
    } catch (error) {
      console.error("Fetch models error:", error.message);
      res.status(500).json({ error: error.message });
    }
  },
);

// --- Admin: Channels ---

app.get("/api/admin/channels", requireAdminWallet, async (_req, res) => {
  try {
    res.json(await getAllChannels());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/channels", requireAdminWallet, async (req, res) => {
  const { id, name, enabled, icon, description, config_schema, global_config } =
    req.body;
  if (!id || !name)
    return res.status(400).json({ error: "id and name are required" });
  try {
    const existing = await getChannelConfigById(id);
    if (existing)
      return res.status(409).json({ error: `Channel ${id} already exists` });
    const result = await insertChannel({
      id,
      name,
      enabled: enabled ? 1 : 0,
      icon: icon || "",
      description: description || "",
      config_schema:
        typeof config_schema === "string"
          ? config_schema
          : JSON.stringify(config_schema || []),
      global_config:
        typeof global_config === "string"
          ? global_config
          : JSON.stringify(global_config || {}),
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/admin/channels/:id", requireAdminWallet, async (req, res) => {
  const { id } = req.params;
  try {
    const existing = await getChannelConfigById(id);
    if (!existing) return res.status(404).json({ error: "Channel not found" });
    const updates = {};
    for (const key of ["name", "icon", "description"]) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (req.body.enabled !== undefined)
      updates.enabled = req.body.enabled ? 1 : 0;
    if (req.body.config_schema !== undefined)
      updates.config_schema =
        typeof req.body.config_schema === "string"
          ? req.body.config_schema
          : JSON.stringify(req.body.config_schema);
    if (req.body.global_config !== undefined)
      updates.global_config =
        typeof req.body.global_config === "string"
          ? req.body.global_config
          : JSON.stringify(req.body.global_config);
    const result = await updateChannel(id, updates);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/channels/:id", requireAdminWallet, async (req, res) => {
  try {
    const existing = await getChannelConfigById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Channel not found" });
    await deleteChannel(req.params.id);
    res.json({ deleted: true, id: req.params.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.patch(
  "/api/admin/channels/:id/enable",
  requireAdminWallet,
  async (req, res) => {
    const { enabled } = req.body ?? {};
    if (typeof enabled !== "boolean")
      return res
        .status(400)
        .json({ error: "body.enabled (boolean) is required" });
    try {
      await updateChannel(req.params.id, { enabled: enabled ? 1 : 0 });
      res.json({ id: req.params.id, enabled });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

// --- Admin: Credit Packages ---

app.get("/api/admin/credit-packages", requireAdminWallet, async (_req, res) => {
  try {
    res.json(await getAllCreditPackages());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/credit-packages", requireAdminWallet, async (req, res) => {
  const { name, price_usd, credits, description, enabled, sort_order } =
    req.body;
  if (!name || price_usd === undefined || credits === undefined) {
    return res
      .status(400)
      .json({ error: "name, price_usd, and credits are required" });
  }
  try {
    const result = await insertCreditPackage({
      name,
      price_usd: String(price_usd),
      credits: String(credits),
      description: description || "",
      enabled: enabled === false ? 0 : 1,
      sort_order: sort_order || 0,
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put(
  "/api/admin/credit-packages/:id",
  requireAdminWallet,
  async (req, res) => {
    try {
      const existing = await getCreditPackageById(req.params.id);
      if (!existing)
        return res.status(404).json({ error: "Credit package not found" });
      const updates = {};
      if (req.body.name !== undefined) updates.name = req.body.name;
      if (req.body.price_usd !== undefined)
        updates.price_usd = String(req.body.price_usd);
      if (req.body.credits !== undefined)
        updates.credits = String(req.body.credits);
      if (req.body.description !== undefined)
        updates.description = req.body.description;
      if (req.body.enabled !== undefined)
        updates.enabled = req.body.enabled ? 1 : 0;
      if (req.body.sort_order !== undefined)
        updates.sort_order = req.body.sort_order;
      const result = await updateCreditPackage(req.params.id, updates);

      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.delete(
  "/api/admin/credit-packages/:id",
  requireAdminWallet,
  async (req, res) => {
    try {
      const existing = await getCreditPackageById(req.params.id);
      if (!existing)
        return res.status(404).json({ error: "Credit package not found" });
      await deleteCreditPackage(req.params.id);

      res.json({ deleted: true, id: req.params.id });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

// --- Admin: Coupons ---

app.get("/api/admin/coupons", requireAdminWallet, async (_req, res) => {
  try {
    res.json(await getAllCoupons());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/admin/coupons", requireAdminWallet, async (req, res) => {
  const {
    code,
    type,
    value,
    applies_to,
    max_uses,
    min_purchase,
    valid_from,
    valid_until,
    enabled,
  } = req.body;
  if (!code || !type || value === undefined) {
    return res
      .status(400)
      .json({ error: "code, type, and value are required" });
  }
  if (!["percent", "fixed"].includes(type)) {
    return res.status(400).json({ error: "type must be 'percent' or 'fixed'" });
  }
  try {
    const result = await insertCoupon({
      code,
      type,
      value: String(value),
      applies_to: applies_to || "both",
      max_uses: max_uses ?? null,
      min_purchase: String(min_purchase || 0),
      valid_from: valid_from ? new Date(valid_from) : new Date(),
      valid_until: valid_until ? new Date(valid_until) : null,
      enabled: enabled === false ? 0 : 1,
    });
    res.json(result);
  } catch (error) {
    if (error.message?.includes("unique")) {
      return res.status(409).json({ error: "Coupon code already exists" });
    }
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/admin/coupons/:id", requireAdminWallet, async (req, res) => {
  try {
    const existing = await getCouponById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Coupon not found" });
    const updates = {};
    if (req.body.code !== undefined) updates.code = req.body.code;
    if (req.body.type !== undefined) updates.type = req.body.type;
    if (req.body.value !== undefined) updates.value = String(req.body.value);
    if (req.body.applies_to !== undefined)
      updates.applies_to = req.body.applies_to;
    if (req.body.max_uses !== undefined) updates.max_uses = req.body.max_uses;
    if (req.body.min_purchase !== undefined)
      updates.min_purchase = String(req.body.min_purchase);
    if (req.body.valid_from !== undefined)
      updates.valid_from = new Date(req.body.valid_from);
    if (req.body.valid_until !== undefined)
      updates.valid_until = req.body.valid_until
        ? new Date(req.body.valid_until)
        : null;
    if (req.body.enabled !== undefined)
      updates.enabled = req.body.enabled ? 1 : 0;
    const result = await updateCoupon(req.params.id, updates);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/admin/coupons/:id", requireAdminWallet, async (req, res) => {
  try {
    const existing = await getCouponById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Coupon not found" });
    await deleteCoupon(req.params.id);
    res.json({ deleted: true, id: req.params.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Instance Packages ---

app.get(
  "/api/admin/instance-packages",
  requireAdminWallet,
  async (_req, res) => {
    try {
      res.json(await getAllInstancePackages());
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.post(
  "/api/admin/instance-packages",
  requireAdminWallet,
  async (req, res) => {
    const {
      name,
      badge,
      price_usd,
      credits,
      subtitle,
      features,
      button_text,
      is_featured,
      enabled,
      sort_order,
    } = req.body;
    if (!name || price_usd === undefined) {
      return res.status(400).json({ error: "name and price_usd are required" });
    }
    try {
      const pkg = await insertInstancePackage({
        name,
        badge: badge || "",
        price_usd: String(price_usd),
        credits: credits !== undefined ? String(credits) : "5",
        subtitle: subtitle || "",
        features:
          typeof features === "string"
            ? features
            : JSON.stringify(features || []),
        button_text: button_text || "Spawn Instance",
        is_featured: is_featured ? 1 : 0,
        enabled: enabled !== false ? 1 : 0,
        sort_order: sort_order || 0,
      });

      res.json(pkg);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.put(
  "/api/admin/instance-packages/:id",
  requireAdminWallet,
  async (req, res) => {
    const {
      name,
      badge,
      price_usd,
      credits,
      subtitle,
      features,
      button_text,
      is_featured,
      enabled,
      sort_order,
    } = req.body;
    try {
      const existing = await getInstancePackageById(req.params.id);
      if (!existing)
        return res.status(404).json({ error: "Package not found" });
      const data = {};
      if (name !== undefined) data.name = name;
      if (badge !== undefined) data.badge = badge;
      if (price_usd !== undefined) data.price_usd = String(price_usd);
      if (credits !== undefined) data.credits = String(credits);
      if (subtitle !== undefined) data.subtitle = subtitle;
      if (features !== undefined)
        data.features =
          typeof features === "string" ? features : JSON.stringify(features);
      if (button_text !== undefined) data.button_text = button_text;
      if (is_featured !== undefined) data.is_featured = is_featured ? 1 : 0;
      if (enabled !== undefined) data.enabled = enabled ? 1 : 0;
      if (sort_order !== undefined) data.sort_order = sort_order;
      const updated = await updateInstancePackage(req.params.id, data);

      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.delete(
  "/api/admin/instance-packages/:id",
  requireAdminWallet,
  async (req, res) => {
    try {
      const existing = await getInstancePackageById(req.params.id);
      if (!existing)
        return res.status(404).json({ error: "Package not found" });
      await deleteInstancePackage(req.params.id);

      res.json({ deleted: true, id: req.params.id });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

// --- Admin: Credits grant ---

app.post("/api/admin/credits/grant", requireAdminWallet, async (req, res) => {
  const { userId, walletAddress, amount, description } = req.body;
  if (!amount || amount <= 0)
    return res.status(400).json({ error: "amount must be positive" });
  if (!userId && !walletAddress)
    return res.status(400).json({ error: "userId or walletAddress required" });
  try {
    let user;
    if (walletAddress) {
      user = await ensureUserByWallet(walletAddress);
    } else {
      user = await getUserByWalletOrId(userId);
    }
    if (!user) return res.status(404).json({ error: "User not found" });
    const newCredits = await incrementUserCredits(user.id, amount);
    await insertCreditTransaction({
      user_id: user.id,
      type: "admin_grant",
      amount: String(amount),
      description: description || "Admin granted credits",
    });
    res.json({ userId: user.id, credits: newCredits });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Admin: Provider Metrics Proxy ---

app.get(
  "/api/admin/providers/:id/metrics",
  requireAdminWallet,
  async (req, res) => {
    try {
      const provider = await getProviderById(req.params.id);
      if (!provider)
        return res.status(404).json({ error: "Provider not found" });
      // Proxy the /metrics request to the spawn-agent
      const metricsUrl = `${provider.url}/metrics`;
      const response = await fetch(metricsUrl, {
        headers: { Authorization: `Bearer ${provider.secret}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        return res
          .status(502)
          .json({ error: `Spawn agent returned ${response.status}` });
      }
      const metrics = await response.json();
      res.json(metrics);
    } catch (error) {
      res
        .status(502)
        .json({ error: `Failed to fetch metrics: ${error.message}` });
    }
  },
);

// --- Admin: Provider Restart/Reinstall Proxy ---

app.post(
  "/api/admin/instances/:id/stop",
  requireAdminWallet,
  async (req, res) => {
    try {
      const instance = await getInstanceById(req.params.id);
      if (!instance)
        return res.status(404).json({ error: "Instance not found" });

      const provider = computePool.getProvider(instance.provider_id);
      if (!provider)
        return res.status(400).json({ error: "Provider not available" });

      await provider.stop(instance.id);
      await updateInstanceStatus(instance.id, "stopped");

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.post(
  "/api/admin/instances/:id/restart",
  requireAdminWallet,
  async (req, res) => {
    try {
      const instance = await getInstanceById(req.params.id);
      if (!instance)
        return res.status(404).json({ error: "Instance not found" });

      const provider = computePool.getProvider(instance.provider_id);
      if (!provider)
        return res.status(400).json({ error: "Provider not available" });

      const result = await provider.restart(instance.id);
      await updateInstanceStatus(instance.id, "running");

      res.json({
        success: true,
        message: "Instance restarted successfully.",
        result,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.get(
  "/api/admin/instances/:id/logs",
  requireAdminWallet,
  async (req, res) => {
    try {
      const instance = await getInstanceById(req.params.id);
      if (!instance)
        return res.status(404).json({ error: "Instance not found" });

      const provider = computePool.getProvider(instance.provider_id);
      if (!provider)
        return res.status(400).json({ error: "Provider not available" });

      const logs = await provider.logs(instance.id);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

app.post(
  "/api/admin/providers/:id/reinstall",
  requireAdminWallet,
  async (req, res) => {
    try {
      const provider = await getProviderById(req.params.id);
      if (!provider)
        return res.status(404).json({ error: "Provider not found" });
      const response = await fetch(`${provider.url}/reinstall`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${provider.secret}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(180000), // 3 min for git pull + npm install
      });
      if (!response.ok) {
        return res
          .status(502)
          .json({ error: `Spawn agent returned ${response.status}` });
      }
      const data = await response.json();
      res.json(data);
    } catch (error) {
      res
        .status(502)
        .json({ error: `Failed to reinstall agent: ${error.message}` });
    }
  },
);

app.post(
  "/api/admin/providers/:id/update",
  requireAdminWallet,
  async (req, res) => {
    try {
      const provider = await getProviderById(req.params.id);
      if (!provider)
        return res.status(404).json({ error: "Provider not found" });
      const response = await fetch(`${provider.url}/update`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${provider.secret}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(10000), // quick ack; actual work is async on VPS
      });
      if (!response.ok) {
        return res
          .status(502)
          .json({ error: `Spawn agent returned ${response.status}` });
      }
      const data = await response.json();
      res.json(data);
    } catch (error) {
      res
        .status(502)
        .json({ error: `Failed to trigger update: ${error.message}` });
    }
  },
);

// --- Admin: Docker Cleanup ---

app.post(
  "/api/admin/providers/:id/docker-cache/clear",
  requireAdminWallet,
  async (req, res) => {
    try {
      const provider = await getProviderById(req.params.id);
      if (!provider)
        return res.status(404).json({ error: "Provider not found" });

      const response = await fetch(`${provider.url}/admin/docker-cache/clear`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${provider.secret}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(30000), // 30 second timeout for cache prune
      });
      if (!response.ok) {
        return res
          .status(502)
          .json({ error: `VPS returned ${response.status}` });
      }
      const data = await response.json();
      res.json(data);
    } catch (error) {
      res
        .status(502)
        .json({ error: `Failed to clear Docker cache: ${error.message}` });
    }
  },
);

app.post(
  "/api/admin/providers/:id/docker-images/prune",
  requireAdminWallet,
  async (req, res) => {
    try {
      const provider = await getProviderById(req.params.id);
      if (!provider)
        return res.status(404).json({ error: "Provider not found" });

      const response = await fetch(
        `${provider.url}/admin/docker-images/prune`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${provider.secret}`,
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(60000), // 60 second timeout for image prune
        },
      );
      if (!response.ok) {
        return res
          .status(502)
          .json({ error: `VPS returned ${response.status}` });
      }
      const data = await response.json();
      res.json(data);
    } catch (error) {
      res
        .status(502)
        .json({ error: `Failed to prune Docker images: ${error.message}` });
    }
  },
);

// --- Admin: Usage & OpenRouter Keys ---

app.get("/api/admin/usage/summary", requireAdminWallet, async (_req, res) => {
  try {
    const summary = await getPlatformUsageSummary();
    res.json({
      totalCostUsd: Number(summary.totalCostUsd || 0),
      totalCreditsDeducted: Number(summary.totalCreditsDeducted || 0),
      totalRecords: Number(summary.recordCount || 0),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/admin/openrouter-keys", requireAdminWallet, async (_req, res) => {
  try {
    const keys = await getAllOpenRouterKeys();
    res.json(keys);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// Public config endpoints (read by frontend)
// =============================================

app.get("/api/config/ai-providers", async (_req, res) => {
  try {
    const providers = await getEnabledAiProviders();
    res.json(
      providers.map((p) => ({
        ...p,
        models: JSON.parse(p.models || "[]"),
      })),
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/config/instance-packages", async (_req, res) => {
  try {
    const pkgs = await getEnabledInstancePackages();
    res.json(
      pkgs.map((p) => ({
        ...p,
        features: JSON.parse(p.features || "[]"),
      })),
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/config/channels", async (_req, res) => {
  try {
    const chs = await getEnabledChannels();
    res.json(
      chs.map((c) => ({
        ...c,
        config_schema: JSON.parse(c.config_schema || "[]"),
      })),
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// User credits endpoints
// =============================================

app.get("/api/credits", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  try {
    const user = await ensureUserByWallet(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    // Get credits from user's instances (sum of all instance key limits minus usage)
    const instanceCredits = await getUserCreditsFromInstances(user.id);

    // Debug logging
    console.log(`[Credits API] User ${user.id.substring(0, 8)}:`, {
      instanceCount: instanceCredits.instanceCount,
      totalAllocated: instanceCredits.totalAllocated,
      totalUsed: instanceCredits.totalUsed,
      remaining: instanceCredits.remaining,
    });

    // Check and allocate monthly free credits
    const monthlyFree = settingsCache.getNumber("MONTHLY_FREE_CREDITS");
    const { credits: storedCredits, lastFreeCreditAt } = await getUserCredits(
      user.id,
    );
    let allocated = false;
    if (monthlyFree > 0) {
      const now = new Date();
      const needsAllocation =
        !lastFreeCreditAt ||
        lastFreeCreditAt.getMonth() !== now.getMonth() ||
        lastFreeCreditAt.getFullYear() !== now.getFullYear();
      if (needsAllocation) {
        const newCredits = await incrementUserCredits(user.id, monthlyFree);
        await updateLastFreeCredit(user.id);
        await insertCreditTransaction({
          user_id: user.id,
          type: "free_monthly",
          amount: String(monthlyFree),
          description: `Monthly free credits for ${now.toLocaleString("default", { month: "long", year: "numeric" })}`,
        });
        allocated = true;
      }
    }

    // Combine instance credits with stored credits
    const storedCreditsFinal = allocated
      ? storedCredits + monthlyFree
      : storedCredits;
    const totalCredits = instanceCredits.remaining + storedCreditsFinal;

    res.json({
      credits: totalCredits,
      instanceCredits: instanceCredits.remaining,
      storedCredits: storedCreditsFinal,
      monthlyFreeCredits: monthlyFree,
      allocated,
      instanceCount: instanceCredits.instanceCount,
      totalUsed: instanceCredits.totalUsed,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/credits/packages", async (_req, res) => {
  try {
    res.json(await getEnabledCreditPackages());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/credits/purchase", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  const { packageId, couponCode } = req.body;
  if (!packageId)
    return res.status(400).json({ error: "packageId is required" });
  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.blocked_at)
      return res.status(403).json({ error: "Account is blocked" });

    const pkg = await getCreditPackageById(packageId);
    if (!pkg || !pkg.enabled)
      return res
        .status(404)
        .json({ error: "Credit package not found or disabled" });

    let priceUsd = Number(pkg.price_usd);
    let discount = 0;
    let coupon = null;

    // Apply coupon if provided
    if (couponCode) {
      coupon = await getCouponByCode(couponCode);
      if (!coupon || !coupon.enabled)
        return res.status(400).json({ error: "Invalid coupon code" });
      if (coupon.applies_to !== "credits" && coupon.applies_to !== "both") {
        return res
          .status(400)
          .json({ error: "Coupon not applicable to credit purchases" });
      }
      if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
        return res.status(400).json({ error: "Coupon has reached max uses" });
      }
      if (coupon.valid_until && new Date(coupon.valid_until) < new Date()) {
        return res.status(400).json({ error: "Coupon has expired" });
      }
      if (Number(coupon.min_purchase) > priceUsd) {
        return res.status(400).json({
          error: `Minimum purchase amount is $${coupon.min_purchase}`,
        });
      }
      // Check if user already used this coupon
      const existing = await getCouponRedemptionsByUser(user.id, coupon.id);
      if (existing.length > 0) {
        return res
          .status(400)
          .json({ error: "You have already used this coupon" });
      }
      if (coupon.type === "percent") {
        discount = priceUsd * (Number(coupon.value) / 100);
      } else {
        discount = Math.min(Number(coupon.value), priceUsd);
      }
      priceUsd = Math.max(0, priceUsd - discount);
    }

    // Deduct USD balance
    if (priceUsd > 0) {
      const balanceUsd = await getUserBalance(user.id);
      if (balanceUsd < priceUsd) {
        return res.status(403).json({
          error: `Insufficient balance ($${balanceUsd.toFixed(2)}). Deposit more to purchase credits.`,
          balanceUsd,
          priceUsd,
        });
      }
      await deductUserBalance(user.id, priceUsd);
    }

    // Add credits to user balance
    const creditsAmount = Number(pkg.credits);
    const newCredits = await incrementUserCredits(user.id, creditsAmount);

    // Note: We no longer auto-recharge instance keys here.
    // Users must manually allocate credits to specific instances via
    // POST /api/instances/:id/credits/allocate

    // Record transaction
    await insertCreditTransaction({
      user_id: user.id,
      type: "purchase",
      amount: String(creditsAmount),
      description: `Purchased ${pkg.name}${discount > 0 ? ` (saved $${discount.toFixed(2)})` : ""}`,
      reference_id: pkg.id,
    });

    // Record payment for billing tracking
    const paymentId = uuidv4();
    await insertPayment({
      id: paymentId,
      user_id: user.id,
      amount: priceUsd,
      currency: "USD",
      status: "completed",
      external_id: null,
      package_type: `credit_purchase:${pkg.name}`,
      x402_payment_id: null,
      facilitator: null,
      network: null,
    });

    // Record coupon usage
    if (coupon && discount > 0) {
      await incrementCouponUsage(coupon.id);
      await insertCouponRedemption({
        coupon_id: coupon.id,
        user_id: user.id,
        amount_saved: String(discount),
      });
    }

    res.json({
      credits: newCredits,
      purchased: creditsAmount,
      paid: priceUsd,
      discount,
    });
  } catch (error) {
    res
      .status(error.message?.includes("Insufficient") ? 400 : 500)
      .json({ error: error.message });
  }
});

app.get("/api/credits/history", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });
    const history = await getCreditTransactionsByUser(user.id);
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// AI Usage / Key Balance endpoints
// =============================================

// Allocate credits to a specific instance
app.post("/api/instances/:id/credits/allocate", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  const { id: instanceId } = req.params;
  const { credits } = req.body;

  if (!credits || credits <= 0) {
    return res.status(400).json({ error: "Credits must be a positive number" });
  }

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    // Check if user has enough credits
    const userCredits = await getUserCredits(user.id);
    if (userCredits.credits < credits) {
      return res.status(400).json({
        error: "Insufficient credits",
        available: userCredits.credits,
        requested: credits,
      });
    }

    // Get instance and verify ownership
    const instance = await getInstanceByIdAndUser(instanceId, user.id);
    if (!instance) {
      return res.status(404).json({ error: "Instance not found" });
    }

    // Get OpenRouter key for this instance
    const orKey = await getOpenRouterKeyByInstance(instanceId);
    if (!orKey) {
      return res
        .status(404)
        .json({ error: "No API key found for this instance" });
    }

    // Calculate USD amount to add to key limit
    const usdAmount = credits / 100; // 1 credit = $0.01
    const currentLimit = Number(orKey.limit_usd || 0);
    const newLimit = currentLimit + usdAmount;

    // Update OpenRouter key limit
    await openrouterKeysService.updateKeyLimit(orKey.key_hash, newLimit);
    await updateOpenRouterKeyLimit(orKey.id, newLimit);

    // If key was exhausted, reactivate it
    if (orKey.status === "exhausted") {
      await updateOpenRouterKeyStatus(orKey.id, "active");
    }

    // Deduct credits from user balance
    await decrementUserCredits(user.id, credits);

    // Record transaction
    await insertCreditTransaction({
      user_id: user.id,
      type: "allocate",
      amount: String(-credits),
      description: `Allocated ${credits} credits to instance ${instanceId}`,
      reference_id: instanceId,
    });

    res.json({
      success: true,
      instanceId,
      creditsAllocated: credits,
      usdAdded: usdAmount,
      newLimitUsd: newLimit,
      previousLimitUsd: currentLimit,
      remainingCredits: userCredits.credits - credits,
    });
  } catch (error) {
    console.error("Credit allocation error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Get usage stats for a specific instance
app.get("/api/instances/:id/usage", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const instance = await getInstanceByIdAndUser(req.params.id, user.id);
    if (!instance) {
      return res.status(404).json({ error: "Instance not found" });
    }

    const orKey = await getOpenRouterKeyByInstance(instance.id);
    if (!orKey) {
      return res
        .status(404)
        .json({ error: "No API key found for this instance" });
    }

    const limit = Number(orKey.limit_usd || 0);
    const usage = Number(orKey.usage_usd || 0);
    const remaining = Math.max(0, limit - usage);

    res.json({
      instanceId: instance.id,
      keyHash: orKey.key_hash,
      keyName: orKey.key_name,
      status: orKey.status,
      limitUsd: limit,
      usageUsd: usage,
      remainingUsd: remaining,
      percentUsed: limit > 0 ? Math.round((usage / limit) * 100) : 0,
      lastSyncedAt: orKey.last_synced_at,
      createdAt: orKey.created_at,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all key balances for user's active instances (for progress bar)
app.get("/api/usage", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const keys = await getActiveKeysByUser(user.id);
    const result = keys.map((k) => {
      const limit = Number(k.limit_usd || 0);
      const usage = Number(k.usage_usd || 0);
      const remaining = Math.max(0, limit - usage);
      return {
        instanceId: k.instance_id,
        limitUsd: limit,
        usageUsd: usage,
        remainingUsd: remaining,
        percentUsed: limit > 0 ? Math.round((usage / limit) * 100) : 0,
        status: k.status,
        lastSyncedAt: k.last_synced_at,
      };
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Recharge: increase key limit for a specific instance
app.post("/api/usage/:instanceId/recharge", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  const { instanceId } = req.params;
  const { amountUsd } = req.body;
  if (!amountUsd || amountUsd <= 0)
    return res
      .status(400)
      .json({ error: "amountUsd is required and must be positive" });

  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const orKey = await getOpenRouterKeyByInstance(instanceId);
    if (!orKey)
      return res.status(404).json({ error: "No key found for this instance" });
    if (orKey.user_id !== user.id)
      return res.status(403).json({ error: "Not your instance" });

    const currentLimit = Number(orKey.limit_usd || 0);
    const newLimit = currentLimit + Number(amountUsd);

    await openrouterKeysService.updateKeyLimit(orKey.key_hash, newLimit);
    await updateOpenRouterKeyLimit(orKey.id, newLimit);
    if (orKey.status === "exhausted") {
      await updateOpenRouterKeyStatus(orKey.id, "active");
    }

    res.json({
      instanceId,
      previousLimitUsd: currentLimit,
      newLimitUsd: newLimit,
      status: "active",
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Estimate: what $5 buys per model
app.get("/api/usage/estimate", async (_req, res) => {
  const monthlyLimit = settingsCache.getNumber("MONTHLY_KEY_LIMIT_USD") || 5;
  const models = [
    {
      id: "google/gemini-3-flash-preview",
      name: "Gemini 3 Flash",
      inputPerMillion: 0.5,
      outputPerMillion: 3.0,
    },
    {
      id: "openai/gpt-4o",
      name: "GPT-4o",
      inputPerMillion: 2.5,
      outputPerMillion: 10.0,
    },
    {
      id: "anthropic/claude-opus-4.5",
      name: "Claude Opus 4.5",
      inputPerMillion: 5.0,
      outputPerMillion: 25.0,
    },
  ];

  const estimates = models.map((m) => {
    const costPerRequest =
      (800 / 1_000_000) * m.inputPerMillion +
      (400 / 1_000_000) * m.outputPerMillion;
    return {
      ...m,
      avgCostPerRequest: costPerRequest,
      requestsPerMonth: Math.floor(monthlyLimit / costPerRequest),
    };
  });

  res.json({ monthlyLimitUsd: monthlyLimit, models: estimates });
});

// =============================================
// Coupon validation (public user endpoint)
// =============================================

app.post("/api/coupons/validate", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  const { code, appliesTo } = req.body;
  if (!code) return res.status(400).json({ error: "code is required" });
  try {
    const coupon = await getCouponByCode(code);
    if (!coupon || !coupon.enabled)
      return res.status(404).json({ error: "Invalid coupon code" });
    if (
      appliesTo &&
      coupon.applies_to !== appliesTo &&
      coupon.applies_to !== "both"
    ) {
      return res
        .status(400)
        .json({ error: `Coupon not applicable to ${appliesTo}` });
    }
    if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
      return res.status(400).json({ error: "Coupon has reached max uses" });
    }
    if (coupon.valid_until && new Date(coupon.valid_until) < new Date()) {
      return res.status(400).json({ error: "Coupon has expired" });
    }
    const user = await getUserByWalletOrId(wallet);
    if (user) {
      const existing = await getCouponRedemptionsByUser(user.id, coupon.id);
      if (existing.length > 0) {
        return res
          .status(400)
          .json({ error: "You have already used this coupon" });
      }
    }
    res.json({
      valid: true,
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      applies_to: coupon.applies_to,
      min_purchase: Number(coupon.min_purchase),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// Billing endpoints (user)
// =============================================

app.get("/api/billing", async (req, res) => {
  const wallet = await resolveWallet(req);
  if (!wallet) return res.status(401).json({ error: "Unauthorized" });
  try {
    const user = await getUserByWalletOrId(wallet);
    if (!user) return res.status(404).json({ error: "User not found" });

    const [userDeposits, userPayments, userCreditTx] = await Promise.all([
      getDepositsByUser(user.id),
      getPaymentsByUser(user.id),
      getCreditTransactionsByUser(user.id, 100),
    ]);

    // Merge into unified timeline
    const transactions = [];

    for (const d of userDeposits) {
      const baseDesc =
        d.description && d.description.length > 0
          ? d.description
          : `Token deposit via ${d.chain}`;
      transactions.push({
        id: d.id,
        type: "deposit",
        category: "balance",
        description: baseDesc,
        amount: Number(d.amount),
        currency: "USD",
        chain: d.chain,
        txHash: d.tx_hash,
        createdAt: d.created_at,
      });
    }

    for (const p of userPayments) {
      transactions.push({
        id: p.id,
        type: "payment",
        category: "balance",
        description:
          p.package_type === "instance_create"
            ? "Instance creation"
            : p.package_type || "Payment",
        amount: -Number(p.amount),
        currency: p.currency,
        status: p.status,
        createdAt: p.created_at,
      });
    }

    for (const ct of userCreditTx) {
      transactions.push({
        id: ct.id,
        type: ct.type,
        category: "credits",
        description: ct.description || ct.type,
        amount: Number(ct.amount),
        currency: "credits",
        createdAt: ct.created_at,
      });
    }

    // Sort by date descending
    transactions.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// Admin billing endpoint
// =============================================

app.get("/api/admin/billing", requireAdminWallet, async (_req, res) => {
  try {
    const [allDeposits, allPaymentsList, allCreditTx] = await Promise.all([
      getAllDeposits(),
      getAllPayments(),
      getAllCreditTransactions(),
    ]);

    const transactions = [];

    for (const d of allDeposits) {
      transactions.push({
        id: d.id,
        userId: d.user_id,
        wallet: d.wallet_address,
        type: "deposit",
        category: "balance",
        description: `Token deposit via ${d.chain}`,
        amount: Number(d.amount),
        currency: "USD",
        chain: d.chain,
        txHash: d.tx_hash,
        createdAt: d.created_at,
      });
    }

    for (const p of allPaymentsList) {
      transactions.push({
        id: p.id,
        userId: p.user_id,
        wallet: p.wallet_address,
        type: "payment",
        category: "balance",
        description:
          p.package_type === "instance_create"
            ? "Instance creation"
            : p.package_type || "Payment",
        amount: -Number(p.amount),
        currency: p.currency,
        status: p.status,
        chain: p.network,
        txHash: p.external_id,
        createdAt: p.created_at,
      });
    }

    for (const ct of allCreditTx) {
      transactions.push({
        id: ct.id,
        userId: ct.user_id,
        wallet: ct.wallet_address,
        type: ct.type,
        category: "credits",
        description: ct.description || ct.type,
        amount: Number(ct.amount),
        currency: "credits",
        createdAt: ct.created_at,
      });
    }

    transactions.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// Admin Wallet Management
// =============================================

// Get all user deposit wallets with USDC balances
app.get("/api/admin/wallets", requireAdminWallet, async (_req, res) => {
  try {
    const wallets = await getAllUserWallets();

    // Get USDC balance for each wallet
    const walletsWithBalance = await Promise.all(
      wallets.map(async (w) => {
        try {
          const balance = await getUsdcBalance(w.address);
          return {
            ...w,
            encrypted_mnemonic: undefined, // Don't expose encrypted data in list
            encryption_iv: undefined,
            usdcBalance: balance.formatted,
            usdcBalanceRaw: balance.balance,
          };
        } catch (e) {
          const errorMessage =
            e.reason || e.message?.split("\n")[0] || "Failed to fetch balance";
          return {
            ...w,
            encrypted_mnemonic: undefined,
            encryption_iv: undefined,
            usdcBalance: "0",
            usdcBalanceRaw: "0",
            error: errorMessage,
          };
        }
      }),
    );

    res.json(walletsWithBalance);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk transfer USDC from selected wallets to admin wallet
app.post(
  "/api/admin/wallets/transfer",
  requireAdminWallet,
  async (req, res) => {
    const { walletIds, toAddress } = req.body;

    if (!walletIds || !Array.isArray(walletIds) || walletIds.length === 0) {
      return res.status(400).json({ error: "walletIds array is required" });
    }

    if (!toAddress) {
      return res.status(400).json({ error: "toAddress is required" });
    }

    // Validate toAddress is an admin wallet
    if (!ADMIN_WALLETS.includes(toAddress.toLowerCase())) {
      return res
        .status(403)
        .json({ error: "toAddress must be an admin wallet" });
    }

    try {
      const wallets = await getAllUserWallets();
      const results = [];

      for (const walletId of walletIds) {
        const wallet = wallets.find((w) => w.id === walletId);
        if (!wallet) {
          results.push({ walletId, error: "Wallet not found" });
          continue;
        }

        try {
          const result = await transferUsdcFromWallet(
            wallet.encrypted_mnemonic,
            wallet.encryption_iv,
            toAddress,
          );
          results.push({
            walletId,
            address: wallet.address,
            userId: wallet.user_id,
            ...result,
          });
        } catch (e) {
          results.push({
            walletId,
            address: wallet.address,
            error: e.message,
          });
        }
      }

      const successful = results.filter((r) => r.txHash);
      const skipped = results.filter((r) => r.skipped);
      const failed = results.filter((r) => r.error && !r.skipped);

      res.json({
        total: walletIds.length,
        successful: successful.length,
        skipped: skipped.length,
        failed: failed.length,
        results,
        summary: {
          totalTransferred: successful
            .reduce((sum, r) => sum + parseFloat(r.formatted || 0), 0)
            .toFixed(2),
          transactions: successful.map((r) => ({
            address: r.address,
            amount: r.formatted,
            txHash: r.txHash,
          })),
        },
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

// Get single wallet balance
app.get(
  "/api/admin/wallets/:id/balance",
  requireAdminWallet,
  async (req, res) => {
    try {
      const wallets = await getAllUserWallets();
      const wallet = wallets.find((w) => w.id === req.params.id);

      if (!wallet) {
        return res.status(404).json({ error: "Wallet not found" });
      }

      const balance = await getUsdcBalance(wallet.address);

      res.json({
        id: wallet.id,
        address: wallet.address,
        userId: wallet.user_id,
        chain: wallet.chain,
        usdcBalance: balance.formatted,
        usdcBalanceRaw: balance.balance,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
);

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
    res
      .status(500)
      .json({ status: "error", timestamp: new Date().toISOString() });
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
    console.warn(
      "Could not load settings from DB (table may not exist yet):",
      err.message,
    );
  }

  // 2. Seed AI providers and channels if empty
  try {
    const seededAi = await seedAiProviders();
    const seededCh = await seedChannels();
    const seededPkg = await seedInstancePackages();
    if (seededAi) console.log("Seeded default AI providers");
    if (seededCh) console.log("Seeded default channels");
    if (seededPkg) console.log("Seeded default instance packages");
  } catch (err) {
    console.warn("Could not seed AI providers/channels/packages:", err.message);
  }

  // 3. Load providers from database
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
    console.warn(
      "Could not load providers from DB (table may not exist yet):",
      err.message,
    );
  }

  // 4. Env var fallback if no providers loaded from DB
  if (dbProviderCount === 0) {
    if (process.env.DOCKER_PROVIDERS) {
      try {
        const envProviders = JSON.parse(process.env.DOCKER_PROVIDERS);
        for (const p of envProviders) {
          if (!p.id || !p.url || !p.secret) continue;
          computePool.registerProvider(
            p.id,
            new DockerProvider({
              id: p.id,
              name: p.name || p.id,
              url: p.url,
              secret: p.secret,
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
        console.log(
          `Registered ${envProviders.length} provider(s) from DOCKER_PROVIDERS env`,
        );
      } catch (err) {
        console.error("Failed to parse DOCKER_PROVIDERS:", err.message);
      }
    } else if (SPAWN_AGENT_SECRET) {
      computePool.registerProvider(
        "docker-default",
        new DockerProvider({
          id: "docker-default",
          name: "Default Docker Provider",
          url: SPAWN_AGENT_URL,
          secret: SPAWN_AGENT_SECRET,
          region: process.env.DOCKER_PROVIDER_REGION || "default",
          maxInstances:
            parseInt(process.env.DOCKER_PROVIDER_MAX_INSTANCES) || 50,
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

  // 5. Start usage sync job
  if (settingsCache.get("OPENROUTER_PROVISIONING_KEY")) {
    startUsageSync();
  }

  // 6. Container health check - auto-restart exited containers
  const HEALTH_CHECK_INTERVAL = 60000; // 1 minute
  setInterval(async () => {
    try {
      const allInstances = await getDbAllInstances();
      for (const inst of allInstances) {
        if (!inst.provider_id) continue;
        const provider = computePool.getProvider(inst.provider_id);
        if (!provider) continue;
        try {
          const statusData = await provider.status(inst.id);
          if (statusData.status === "exited") {
            console.log(`Container ${inst.id} exited, attempting restart...`);
            await provider.restart(inst.id);
            console.log(`Container ${inst.id} restarted`);
          }
        } catch (err) {
          // Container not found or other error, skip
        }
      }
    } catch (err) {
      console.error("Container health check error:", err.message);
    }
  }, HEALTH_CHECK_INTERVAL);
  console.log(
    `Container health check started (interval: ${HEALTH_CHECK_INTERVAL}ms)`,
  );

  // 6. Start server (bind to all interfaces so external clients can reach /health, etc.)
  const HOST = process.env.HOST || "0.0.0.0";
  const server = createServer(app);

  // 7. Set up WebSocket server for chat proxy
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const { pathname } = new URL(request.url, `http://${request.headers.host}`);

    if (pathname.startsWith("/ws/chat/")) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  // WebSocket chat proxy handler
  wss.on("connection", async (ws, request) => {
    const { pathname, searchParams } = new URL(
      request.url,
      `http://${request.headers.host}`,
    );
    const instanceId = pathname.split("/ws/chat/")[1];
    const token = searchParams.get("token");

    if (!instanceId || !token) {
      ws.close(1008, "Missing instanceId or token");
      return;
    }

    console.log(`[WS] Chat connection attempt for instance ${instanceId}`);
    await handleChatConnection(ws, instanceId, token);
  });

  server.listen(PORT, HOST, () => {
    console.log(`Control Plane API running on http://${HOST}:${PORT}`);
    console.log(
      `WebSocket chat proxy available at ws://${HOST}:${PORT}/ws/chat/:instanceId`,
    );
    console.log(
      `Admin wallets: ${ADMIN_WALLETS.length > 0 ? ADMIN_WALLETS.join(", ") : "(none - set ADMIN_WALLETS env)"}`,
    );
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  });
}

bootstrap().catch((err) => {
  console.error("Bootstrap failed:", err);
  process.exit(1);
});
