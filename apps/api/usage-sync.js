import * as settingsCache from "./settings-cache.js";
import { listKeys } from "./openrouter-keys.js";
import {
  getActiveOpenRouterKeys,
  updateOpenRouterKeyUsage,
  updateOpenRouterKeyStatus,
  deductUserCredits,
  insertAiUsageRecord,
} from "./db.js";

let syncInterval = null;

/**
 * Syncs usage from OpenRouter provisioned keys to our DB.
 * Polls key stats (usage, limit_remaining) and deducts credits based on actual usage.
 * OpenRouter handles enforcement natively — returns 402 when limit is exhausted.
 */
export async function syncUsage() {
  const provisioningKey = settingsCache.get("OPENROUTER_PROVISIONING_KEY");
  const apiKey = settingsCache.get("OPENROUTER_API_KEY");

  if (!provisioningKey) {
    if (apiKey) {
      console.log(
        "[UsageSync] OPENROUTER_PROVISIONING_KEY not set. Usage sync disabled. Set it to enable per-instance usage tracking.",
      );
    }
    return;
  }

  try {
    const provisioningKey = settingsCache.get("OPENROUTER_PROVISIONING_KEY");
    if (!provisioningKey) {
      console.log("[UsageSync] OPENROUTER_PROVISIONING_KEY not in cache");
      return;
    }

    const activeKeys = await getActiveOpenRouterKeys();
    if (activeKeys.length === 0) return;

    const orKeys = await listKeys();
    const orKeyMap = new Map(orKeys.map((k) => [k.hash, k]));

    for (const dbKey of activeKeys) {
      const orKey = orKeyMap.get(dbKey.key_hash);
      if (!orKey) {
        console.log(
          `[UsageSync] Key ${dbKey.key_hash?.substring(0, 8)}... not found in OpenRouter, skipping`,
        );
        continue;
      }

      const currentUsage = Number(orKey.usage || 0);
      const previousUsage = Number(dbKey.usage_usd || 0);
      const usageDelta = currentUsage - previousUsage;

      // Log all keys being checked (for debugging)
      console.log(
        `[UsageSync] Instance ${dbKey.instance_id?.substring(0, 8)}: currentUsage=$${currentUsage.toFixed(4)}, previousUsage=$${previousUsage.toFixed(4)}, delta=$${usageDelta.toFixed(4)}`,
      );

      // Update cached usage in our DB (for progress bar display)
      await updateOpenRouterKeyUsage(dbKey.id, currentUsage);

      // If there's new usage above minimum threshold, deduct credits from user
      // Ignore tiny amounts (< $0.001) that could be rounding errors
      const MIN_USAGE_THRESHOLD = 0.001;
      if (usageDelta >= MIN_USAGE_THRESHOLD) {
        const creditsToDeduct = Math.ceil(usageDelta * 100); // $1 = 100 credits

        try {
          // Deduct credits from user
          await deductUserCredits(dbKey.user_id, creditsToDeduct);

          // Record the usage
          await insertAiUsageRecord({
            user_id: dbKey.user_id,
            instance_id: dbKey.instance_id,
            openrouter_key_hash: dbKey.key_hash,
            cost_usd: String(usageDelta),
            credits_deducted: String(creditsToDeduct),
            description: `API usage for instance ${dbKey.instance_id}`,
          });

          console.log(
            `Usage sync: Deducted ${creditsToDeduct} credits from user ${dbKey.user_id} for instance ${dbKey.instance_id} (usage: $${usageDelta.toFixed(4)})`,
          );
        } catch (deductErr) {
          // User might not have enough credits - log but don't stop sync
          console.error(
            `Usage sync: Failed to deduct credits for user ${dbKey.user_id}:`,
            deductErr.message,
          );

          // Still record the usage even if deduction failed
          await insertAiUsageRecord({
            user_id: dbKey.user_id,
            instance_id: dbKey.instance_id,
            openrouter_key_hash: dbKey.key_hash,
            cost_usd: String(usageDelta),
            credits_deducted: "0",
            description: `API usage for instance ${dbKey.instance_id} (INSUFFICIENT CREDITS - ${creditsToDeduct} credits owed)`,
          });
        }
      }

      // Mark as exhausted if limit is reached
      const remaining = Number(orKey.limit_remaining ?? orKey.limit ?? 0);
      if (remaining <= 0 && dbKey.status === "active") {
        await updateOpenRouterKeyStatus(dbKey.id, "exhausted");
      } else if (remaining > 0 && dbKey.status === "exhausted") {
        await updateOpenRouterKeyStatus(dbKey.id, "active");
      }
    }
  } catch (err) {
    // Suppress verbose query errors in development
    if (err.message && !err.message.includes("select")) {
      console.error("Usage sync error:", err.message);
    }
  }
}

/**
 * Starts the periodic usage sync job.
 */
export function startUsageSync() {
  const intervalMs = settingsCache.getNumber("USAGE_SYNC_INTERVAL_MS") || 60000;
  if (syncInterval) clearInterval(syncInterval);
  syncInterval = setInterval(syncUsage, intervalMs);
  console.log(`Usage sync started (interval: ${intervalMs}ms)`);
}

/**
 * Stops the periodic usage sync job.
 */
export function stopUsageSync() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}
