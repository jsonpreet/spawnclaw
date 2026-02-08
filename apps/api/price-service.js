/**
 * Token Price Service - Fetches live token prices from DEX aggregators
 * Supports DexScreener for real-time pricing
 */

// Cache for token prices (5 minute TTL)
const priceCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Instance cost in USD
export const INSTANCE_COST_USD = 15;

/**
 * Fetch token price from DexScreener
 * @param {string} tokenAddress - Token contract address
 * @param {string} chain - Chain identifier (base, solana)
 * @returns {Promise<number>} - Token price in USD
 */
async function fetchDexScreenerPrice(tokenAddress, chain) {
  const chainMap = {
    base: 'base',
    solana: 'solana'
  };

  const dexChain = chainMap[chain];
  if (!dexChain) {
    throw new Error(`Unsupported chain: ${chain}`);
  }

  const url = `https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`;

  try {
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`DexScreener API error: ${response.status}`);
    }

    const data = await response.json();

    if (!data.pairs || data.pairs.length === 0) {
      throw new Error('No trading pairs found for token');
    }

    // Find the pair on the correct chain with highest liquidity
    const chainPairs = data.pairs.filter(p => p.chainId === dexChain);
    if (chainPairs.length === 0) {
      throw new Error(`No pairs found on ${chain}`);
    }

    // Sort by liquidity and get the best pair
    chainPairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    const bestPair = chainPairs[0];

    const priceUsd = parseFloat(bestPair.priceUsd);
    if (isNaN(priceUsd) || priceUsd <= 0) {
      throw new Error('Invalid price data from DexScreener');
    }

    return priceUsd;
  } catch (error) {
    console.error('DexScreener fetch error:', error.message);
    throw error;
  }
}

/**
 * Get cached or fresh token price
 * @param {string} tokenAddress - Token contract address
 * @param {string} chain - Chain identifier
 * @returns {Promise<number>} - Token price in USD
 */
export async function getTokenPrice(tokenAddress, chain) {
  const cacheKey = `${chain}:${tokenAddress.toLowerCase()}`;
  const cached = priceCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.price;
  }

  const price = await fetchDexScreenerPrice(tokenAddress, chain);

  priceCache.set(cacheKey, {
    price,
    timestamp: Date.now()
  });

  return price;
}

/**
 * Calculate USD value of token amount
 * @param {number|string|bigint} tokenAmount - Raw token amount (with decimals)
 * @param {number} decimals - Token decimals
 * @param {number} priceUsd - Token price in USD
 * @returns {number} - USD value
 */
export function calculateUsdValue(tokenAmount, decimals, priceUsd) {
  // Handle BigInt or string amounts
  const amount = typeof tokenAmount === 'bigint'
    ? tokenAmount
    : BigInt(String(tokenAmount).replace(/[^0-9]/g, '') || '0');

  // Convert to human-readable amount
  const divisor = BigInt(10 ** decimals);
  const wholePart = amount / divisor;
  const fractionalPart = amount % divisor;

  // Combine for precise calculation
  const humanAmount = Number(wholePart) + Number(fractionalPart) / Number(divisor);

  return humanAmount * priceUsd;
}

/**
 * Calculate how many tokens needed for a given USD amount
 * @param {number} usdAmount - USD amount needed
 * @param {number} priceUsd - Token price in USD
 * @param {number} decimals - Token decimals
 * @returns {bigint} - Token amount in raw units (with decimals)
 */
export function calculateTokensNeeded(usdAmount, priceUsd, decimals) {
  const tokensNeeded = usdAmount / priceUsd;
  const rawAmount = BigInt(Math.ceil(tokensNeeded * (10 ** decimals)));
  return rawAmount;
}

/**
 * Calculate number of instances that can be purchased with given token amount
 * @param {bigint} tokenAmount - Raw token amount
 * @param {number} decimals - Token decimals
 * @param {number} priceUsd - Token price in USD
 * @returns {{ instances: number, usdValue: number, remainder: number }}
 */
export function calculateInstances(tokenAmount, decimals, priceUsd) {
  const usdValue = calculateUsdValue(tokenAmount, decimals, priceUsd);
  const instances = Math.floor(usdValue / INSTANCE_COST_USD);
  const remainder = usdValue - (instances * INSTANCE_COST_USD);

  return {
    instances,
    usdValue,
    remainder,
    costPerInstance: INSTANCE_COST_USD
  };
}

/**
 * Verify deposit meets minimum threshold
 * @param {bigint} tokenAmount - Raw token amount
 * @param {number} decimals - Token decimals
 * @param {number} priceUsd - Token price in USD
 * @param {number} minUsd - Minimum USD value (default: INSTANCE_COST_USD)
 * @returns {{ valid: boolean, usdValue: number, instances: number, message?: string }}
 */
export function verifyDepositAmount(tokenAmount, decimals, priceUsd, minUsd = INSTANCE_COST_USD) {
  const usdValue = calculateUsdValue(tokenAmount, decimals, priceUsd);
  const instances = Math.floor(usdValue / INSTANCE_COST_USD);

  if (usdValue < minUsd) {
    return {
      valid: false,
      usdValue,
      instances: 0,
      message: `Deposit value ($${usdValue.toFixed(2)}) is below minimum ($${minUsd})`
    };
  }

  return {
    valid: true,
    usdValue,
    instances,
    message: `Deposit credited: $${usdValue.toFixed(2)} = ${instances} instance(s)`
  };
}

/**
 * Clear price cache (for testing or forced refresh)
 */
export function clearPriceCache() {
  priceCache.clear();
}
