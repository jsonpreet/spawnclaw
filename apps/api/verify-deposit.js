/**
 * On-chain verification of token deposits: Base (ERC-20) and Solana (SPL).
 * Used by POST /api/deposits/verify.
 */

const ERC20_TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

function normalizeEvmAddress(addr) {
  if (!addr || typeof addr !== "string") return "";
  const hex = addr.startsWith("0x") ? addr.slice(2) : addr;
  return "0x" + hex.toLowerCase().padStart(40, "0").slice(-40);
}

/**
 * Verify a Base (EVM) ERC-20 transfer to a deposit wallet.
 * Accepts transfers from ANY sender to the deposit address.
 * Returns { amount, fromAddress } (raw token units) or throws.
 */
export async function verifyBaseDeposit(
  txHash,
  depositAddress,
  tokenAddress,
  rpcUrl,
) {
  const token = normalizeEvmAddress(tokenAddress);
  const targetAddress = normalizeEvmAddress(depositAddress);

  const body = (method, params) => ({ jsonrpc: "2.0", id: 1, method, params });

  const receiptRes = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body("eth_getTransactionReceipt", [txHash])),
  });
  const receiptJson = await receiptRes.json();
  if (receiptJson.error || !receiptJson.result) {
    throw new Error(
      receiptJson.error?.message || "Transaction not found or failed",
    );
  }
  const receipt = receiptJson.result;
  if (!receipt.logs || receipt.logs.length === 0) {
    throw new Error("No logs in transaction");
  }

  let totalAmount = 0n;
  let fromAddress = "";

  for (const log of receipt.logs) {
    const logAddr = normalizeEvmAddress(log.address);
    if (
      logAddr !== token ||
      !log.topics ||
      log.topics[0] !== ERC20_TRANSFER_TOPIC
    )
      continue;

    const toAddr = log.topics[2]
      ? normalizeEvmAddress("0x" + log.topics[2].slice(-40))
      : "";

    // Only check that USDC was sent TO the deposit address (any sender is fine)
    if (toAddr !== targetAddress) continue;

    fromAddress = log.topics[1]
      ? normalizeEvmAddress("0x" + log.topics[1].slice(-40))
      : "";

    // Parse hex value properly - handle both with and without 0x prefix
    const valueHex =
      log.data && log.data.startsWith("0x")
        ? log.data
        : "0x" + (log.data || "0");
    totalAmount += BigInt(valueHex);
  }

  if (totalAmount === 0n) {
    throw new Error(
      `No USDC transfer found to deposit address ${depositAddress} in this transaction`,
    );
  }

  return { amount: totalAmount, fromAddress };
}

/**
 * Legacy function for backwards compatibility
 * Verify a Base (EVM) ERC-20 transfer to one of the treasury addresses.
 * Returns { amount } (raw token units) or throws.
 */
export async function verifyBaseDepositLegacy(
  txHash,
  userWallet,
  treasuryList,
  tokenAddress,
  rpcUrl,
) {
  const user = normalizeEvmAddress(userWallet);
  const token = normalizeEvmAddress(tokenAddress);
  const treasuries = new Set(treasuryList.map(normalizeEvmAddress));

  const body = (method, params) => ({ jsonrpc: "2.0", id: 1, method, params });

  const receiptRes = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body("eth_getTransactionReceipt", [txHash])),
  });
  const receiptJson = await receiptRes.json();
  if (receiptJson.error || !receiptJson.result) {
    throw new Error(
      receiptJson.error?.message || "Transaction not found or failed",
    );
  }
  const receipt = receiptJson.result;
  if (!receipt.logs || receipt.logs.length === 0) {
    throw new Error("No logs in transaction");
  }

  let totalAmount = 0n;
  for (const log of receipt.logs) {
    const logAddr = normalizeEvmAddress(log.address);
    if (
      logAddr !== token ||
      !log.topics ||
      log.topics[0] !== ERC20_TRANSFER_TOPIC
    )
      continue;
    const fromAddr = log.topics[1]
      ? normalizeEvmAddress("0x" + log.topics[1].slice(-40))
      : "";
    const toAddr = log.topics[2]
      ? normalizeEvmAddress("0x" + log.topics[2].slice(-40))
      : "";
    if (fromAddr !== user || !treasuries.has(toAddr)) continue;
    const valueHex =
      log.data && log.data.startsWith("0x")
        ? log.data
        : "0x" + (log.data || "0");
    totalAmount += BigInt(valueHex);
  }
  if (totalAmount === 0n) {
    throw new Error(
      "No valid transfer to treasury from your wallet in this transaction",
    );
  }
  return { amount: totalAmount };
}

/**
 * Verify a Solana SPL token transfer to a treasury-owned token account.
 * Returns { amount } (raw token units) or throws.
 */
export async function verifySolanaDeposit(
  txHash,
  userWallet,
  treasuryList,
  tokenMint,
  rpcUrl,
) {
  const { Connection, PublicKey } = await import("@solana/web3.js");
  const { getAccount } = await import("@solana/spl-token");

  const connection = new Connection(rpcUrl);
  const tx = await connection.getParsedTransaction(txHash, {
    maxSupportedTransactionVersion: 0,
  });
  if (!tx || !tx.meta) {
    throw new Error("Transaction not found or not confirmed");
  }
  const user = userWallet.trim();
  const treasuries = new Set(treasuryList.map((a) => a.trim()));
  const mint = tokenMint.trim();

  const accountKeys = tx.transaction.message.accountKeys.map((k) =>
    typeof k.pubkey === "object" ? k.pubkey.toBase58() : k.pubkey,
  );

  const instructions = [
    ...(tx.transaction.message.instructions || []),
    ...(tx.meta.innerInstructions || []).flatMap((i) => i.instructions),
  ];

  let totalAmount = 0n;
  for (const ix of instructions) {
    const parsed = ix.parsed;
    if (!parsed || parsed.type !== "transfer" || parsed.program !== "spl-token")
      continue;
    const info = parsed.info;
    if (!info) continue;
    const source = info.source || (ix.accounts && accountKeys[ix.accounts[0]]);
    const destination =
      info.destination || (ix.accounts && accountKeys[ix.accounts[1]]);
    if (!source || !destination) continue;

    const sourcePubkey = new PublicKey(source);
    const destPubkey = new PublicKey(destination);
    let sourceOwner, destOwner, sourceMint, destMint;
    try {
      const sourceAcc = await getAccount(connection, sourcePubkey);
      sourceOwner = sourceAcc.owner.toBase58();
      sourceMint = sourceAcc.mint.toBase58();
    } catch (_) {
      continue;
    }
    try {
      const destAcc = await getAccount(connection, destPubkey);
      destOwner = destAcc.owner.toBase58();
      destMint = destAcc.mint.toBase58();
    } catch (_) {
      continue;
    }
    if (
      sourceOwner !== user ||
      !treasuries.has(destOwner) ||
      sourceMint !== mint ||
      destMint !== mint
    ) {
      continue;
    }
    const amount = info.amount ?? info.tokenAmount?.amount;
    if (amount != null) totalAmount += BigInt(amount);
  }
  if (totalAmount <= 0n) {
    throw new Error(
      "No valid SPL token transfer to treasury from your wallet in this transaction",
    );
  }
  // Return as BigInt to preserve precision - price-service.js handles conversion
  return { amount: totalAmount };
}
