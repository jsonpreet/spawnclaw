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

export function createX402Client(
  getWallet: () => Promise<{
    address: string;
    signMessage?: (message: string) => Promise<string>;
    signTypedData?: (domain: any, types: any, value: any) => Promise<string>;
  } | null>,
): X402ClientWrapper {
  const client = new x402Client();

  const getSigner = async () => {
    const wallet = await getWallet();
    if (!wallet) {
      throw new Error("No wallet available");
    }
    return {
      address: wallet.address,
      signMessage: async (message: string): Promise<string> => {
        if (!wallet.signMessage) {
          throw new Error("Wallet does not support message signing");
        }
        return wallet.signMessage(message);
      },
      signTypedData: async (
        domain: any,
        types: any,
        value: any,
      ): Promise<string> => {
        if (!wallet.signTypedData) {
          throw new Error("Wallet does not support typed data signing");
        }
        return wallet.signTypedData(domain, types, value);
      },
    };
  };

  registerExactEvmScheme(client, { getSigner });

  const fetchWithPayment = wrapFetchWithPayment(fetch, client);

  return {
    client,
    fetchWithPayment,
  };
}

export function initX402Client(
  getWallet: () => Promise<any>,
): X402ClientWrapper {
  if (!x402ClientInstance) {
    x402ClientInstance = createX402Client(getWallet);
  }
  return x402ClientInstance;
}

export function getX402Client(): X402ClientWrapper | null {
  return x402ClientInstance;
}

export function resetX402Client(): void {
  x402ClientInstance = null;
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
