import * as settingsCache from "./settings-cache.js";

const OPENROUTER_API_BASE = "https://openrouter.ai/api/v1";

function getProvisioningKey() {
  const key = settingsCache.get("OPENROUTER_PROVISIONING_KEY");
  if (!key)
    throw new Error("OPENROUTER_PROVISIONING_KEY not configured in settings");
  console.log(
    "[getProvisioningKey] Raw key from cache:",
    key,
    "Length:",
    key.length,
  );
  return key;
}

/**
 * Create a per-instance OpenRouter API key with a spending limit.
 * @param {string} name - Key name (e.g. "spawnclaw-{instanceId}")
 * @param {number} limitUsd - Spending limit in USD
 * @returns {Promise<{ key: string, hash: string, data: object }>}
 */
export async function createKey(name, limitUsd) {
  const resp = await fetch(`${OPENROUTER_API_BASE}/keys`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getProvisioningKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      limit: limitUsd,
      limit_reset: null,
    }),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`OpenRouter key creation failed (${resp.status}): ${err}`);
  }

  const result = await resp.json();
  return {
    key: result.key,
    hash: result.data?.hash || result.hash,
    data: result.data || result,
  };
}

/**
 * List all provisioned keys with usage stats.
 * @returns {Promise<Array<{ hash: string, name: string, usage: number, limit: number, limit_remaining: number, disabled: boolean }>>}
 */
export async function listKeys() {
  const key = getProvisioningKey();
  console.log(
    "[listKeys] Full key length:",
    key.length,
    "Starts with:",
    key.substring(0, 20),
  );

  const resp = await fetch(`${OPENROUTER_API_BASE}/keys`, {
    headers: { Authorization: `Bearer ${key}` },
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`OpenRouter list keys failed (${resp.status}): ${err}`);
  }

  const result = await resp.json();
  return result.data || result;
}

/**
 * Update the spending limit on an existing key.
 * @param {string} keyHash - Key hash from OpenRouter
 * @param {number} newLimitUsd - New spending limit in USD
 */
export async function updateKeyLimit(keyHash, newLimitUsd) {
  const resp = await fetch(`${OPENROUTER_API_BASE}/keys/${keyHash}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${getProvisioningKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ limit: newLimitUsd }),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`OpenRouter key update failed (${resp.status}): ${err}`);
  }

  return resp.json();
}

/**
 * Delete/revoke a provisioned key.
 * @param {string} keyHash - Key hash from OpenRouter
 */
export async function deleteKey(keyHash) {
  const resp = await fetch(`${OPENROUTER_API_BASE}/keys/${keyHash}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${getProvisioningKey()}` },
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`OpenRouter key deletion failed (${resp.status}): ${err}`);
  }

  return true;
}
