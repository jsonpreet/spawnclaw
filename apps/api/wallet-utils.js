/**
 * Wallet generation and encryption utilities.
 * Generates EVM-compatible wallets (Ethereum/Base) with encrypted mnemonic storage.
 */

import crypto from "crypto";
import { ethers } from "ethers";

// Encryption key from environment - should be 32 bytes (256 bits)
function getEncryptionKey() {
  const key = process.env.WALLET_ENCRYPTION_KEY;
  if (!key) {
    throw new Error("WALLET_ENCRYPTION_KEY environment variable is required");
  }
  // Derive a 32-byte key from the provided key using SHA-256
  return crypto.createHash("sha256").update(key).digest();
}

/**
 * Generate a new wallet with a random mnemonic
 * @returns {{ address: string, mnemonic: string, privateKey: string }}
 */
export function generateWallet() {
  const wallet = ethers.Wallet.createRandom();
  return {
    address: wallet.address,
    mnemonic: wallet.mnemonic.phrase,
    privateKey: wallet.privateKey,
  };
}

/**
 * Encrypt data using AES-256-GCM
 * @param {string} data - Data to encrypt
 * @returns {{ encrypted: string, iv: string }}
 */
export function encryptData(data) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  let encrypted = cipher.update(data, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return {
    encrypted: encrypted + ":" + authTag.toString("hex"),
    iv: iv.toString("hex"),
  };
}

/**
 * Decrypt data using AES-256-GCM
 * @param {string} encryptedData - Encrypted data (with auth tag)
 * @param {string} ivHex - Initialization vector in hex
 * @returns {string} Decrypted data
 */
export function decryptData(encryptedData, ivHex) {
  const key = getEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");

  const [encrypted, authTagHex] = encryptedData.split(":");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

/**
 * Generate a wallet and return encrypted storage data
 * @returns {{ address: string, encryptedMnemonic: string, encryptionIv: string }}
 */
export function generateEncryptedWallet() {
  const wallet = generateWallet();
  const { encrypted, iv } = encryptData(wallet.mnemonic);

  return {
    address: wallet.address,
    encryptedMnemonic: encrypted,
    encryptionIv: iv,
  };
}

/**
 * Restore wallet from encrypted mnemonic
 * @param {string} encryptedMnemonic - Encrypted mnemonic
 * @param {string} iv - Encryption IV
 * @returns {ethers.Wallet}
 */
export function restoreWallet(encryptedMnemonic, iv) {
  const mnemonic = decryptData(encryptedMnemonic, iv);
  return ethers.Wallet.fromPhrase(mnemonic);
}

/**
 * Sign a message with a restored wallet
 * @param {string} encryptedMnemonic - Encrypted mnemonic
 * @param {string} iv - Encryption IV
 * @param {string} message - Message to sign
 * @returns {Promise<string>} Signature
 */
export async function signMessage(encryptedMnemonic, iv, message) {
  const wallet = restoreWallet(encryptedMnemonic, iv);
  return wallet.signMessage(message);
}

// USDC contract ABI (only transfer function needed)
const USDC_ABI = [
  "function transfer(address to, uint256 amount) returns (bool)",
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
];

// Base mainnet USDC address
const USDC_ADDRESS_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const BASE_RPC_URL = "https://mainnet.base.org";

/**
 * Get USDC balance for a wallet address
 * @param {string} address - Wallet address
 * @returns {Promise<{ balance: string, decimals: number }>}
 */
export async function getUsdcBalance(address) {
  const provider = new ethers.JsonRpcProvider(BASE_RPC_URL);
  const usdcContract = new ethers.Contract(
    USDC_ADDRESS_BASE,
    USDC_ABI,
    provider,
  );

  const [balance, decimals] = await Promise.all([
    usdcContract.balanceOf(address),
    usdcContract.decimals(),
  ]);

  return {
    balance: balance.toString(),
    decimals: Number(decimals),
    formatted: ethers.formatUnits(balance, decimals),
  };
}

/**
 * Transfer all USDC from a user's deposit wallet to admin wallet
 * @param {string} encryptedMnemonic - Encrypted mnemonic of user's wallet
 * @param {string} iv - Encryption IV
 * @param {string} toAddress - Admin wallet to receive USDC
 * @returns {Promise<{ txHash: string, amount: string, formatted: string }>}
 */
export async function transferUsdcFromWallet(encryptedMnemonic, iv, toAddress) {
  const provider = new ethers.JsonRpcProvider(BASE_RPC_URL);
  const wallet = restoreWallet(encryptedMnemonic, iv);
  const connectedWallet = wallet.connect(provider);

  const usdcContract = new ethers.Contract(
    USDC_ADDRESS_BASE,
    USDC_ABI,
    connectedWallet,
  );

  // Get balance
  const balance = await usdcContract.balanceOf(wallet.address);
  const decimals = await usdcContract.decimals();

  if (balance === 0n) {
    return {
      txHash: null,
      amount: "0",
      formatted: "0",
      skipped: true,
      reason: "No USDC balance",
    };
  }

  // Transfer all USDC
  const tx = await usdcContract.transfer(toAddress, balance);
  const receipt = await tx.wait();

  return {
    txHash: receipt.hash,
    amount: balance.toString(),
    formatted: ethers.formatUnits(balance, decimals),
    skipped: false,
  };
}

/**
 * Get private key from encrypted mnemonic (for advanced use)
 * @param {string} encryptedMnemonic - Encrypted mnemonic
 * @param {string} iv - Encryption IV
 * @returns {string} Private key
 */
export function getPrivateKey(encryptedMnemonic, iv) {
  const wallet = restoreWallet(encryptedMnemonic, iv);
  return wallet.privateKey;
}
