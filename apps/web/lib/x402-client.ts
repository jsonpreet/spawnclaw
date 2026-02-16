import { x402Client } from "@x402/core/client";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment } from "@x402/fetch";

export interface X402PaymentRequirements {
  scheme: string;
  price: string;
  network: string;
  payTo: string;
  description?: string;
  mimeType?: string;
  amount?: string;
  asset?: string;
}

export interface X402ClientWrapper {
  client: x402Client;
  fetchWithPayment: (url: string, init?: RequestInit) => Promise<Response>;
}

let x402ClientInstance: X402ClientWrapper | null = null;
let currentWalletAddress: string | null = null;

export function createX402Client(wallet: {
  address: string;
  signTypedData?: (
    domain: Record<string, unknown>,
    types: Record<string, unknown>,
    primaryType: string,
    message: Record<string, unknown>,
  ) => Promise<string>;
}): X402ClientWrapper {
  const client = new x402Client();

  const signer = {
    address: wallet.address as `0x${string}`,
    signTypedData: async (message: {
      domain: Record<string, unknown>;
      types: Record<string, unknown>;
      primaryType: string;
      message: Record<string, unknown>;
    }): Promise<`0x${string}`> => {
      if (!wallet.signTypedData) {
        throw new Error("Wallet does not support typed data signing");
      }
      const signature = await wallet.signTypedData(
        message.domain,
        message.types,
        message.primaryType,
        message.message,
      );
      return signature as `0x${string}`;
    },
  };

  registerExactEvmScheme(client, { signer });

  const fetchWithPayment = wrapFetchWithPayment(fetch, client);

  return {
    client,
    fetchWithPayment,
  };
}

export function initX402ClientFromWallet(wallet: {
  address: string;
  signTypedData?: (
    domain: Record<string, unknown>,
    types: Record<string, unknown>,
    primaryType: string,
    message: Record<string, unknown>,
  ) => Promise<string>;
}): X402ClientWrapper {
  if (x402ClientInstance && currentWalletAddress === wallet.address) {
    return x402ClientInstance;
  }

  x402ClientInstance = createX402Client(wallet);
  currentWalletAddress = wallet.address;

  return x402ClientInstance;
}

export function getX402Client(): X402ClientWrapper | null {
  return x402ClientInstance;
}

export function resetX402Client(): void {
  x402ClientInstance = null;
  currentWalletAddress = null;
}

export function decodePaymentRequirements(
  data: any,
): X402PaymentRequirements | null {
  try {
    if (data.accepts && data.accepts.length > 0) {
      const accept = data.accepts[0];
      return {
        scheme: accept.scheme,
        price:
          accept.price ||
          `$${(parseInt(accept.amount || "0") / 100000).toFixed(2)}`,
        network: accept.network,
        payTo: accept.payTo,
        description: data.resource?.description || data.description,
        amount: accept.amount,
        asset: accept.asset,
      };
    }
    return null;
  } catch (e) {
    console.error("[x402] Failed to decode payment requirements:", e);
    return null;
  }
}
