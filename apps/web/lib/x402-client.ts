export interface X402PaymentRequirements {
  scheme: string;
  price: string;
  network: string;
  payTo: string;
  description?: string;
  mimeType?: string;
}

export interface X402PaymentResponse {
  signature?: string;
  payload?: string;
}

export class X402Client {
  private getWallet: () => Promise<any>;

  constructor(getWallet: () => Promise<any>) {
    this.getWallet = getWallet;
  }

  async handlePaymentRequired(response: Response): Promise<Response> {
    if (response.status !== 402) {
      return response;
    }

    try {
      const requirements: X402PaymentRequirements = await response.json();

      console.log("[x402] Received payment required:", requirements);

      const signature = await this.signPayment(requirements);

      if (!signature) {
        throw new Error("Failed to sign payment");
      }

      console.log("[x402] Payment signed, retrying request");

      const retryResponse = await fetch(response.url, {
        method: response.headers.get("x-original-method") || "POST",
        headers: {
          ...this.headersToObject(response.headers),
          "PAYMENT-SIGNATURE": signature,
        },
        body: JSON.stringify(requirements),
      });

      return retryResponse;
    } catch (error) {
      console.error("[x402] Payment handling failed:", error);
      throw error;
    }
  }

  private headersToObject(headers: Headers): Record<string, string> {
    const result: Record<string, string> = {};
    headers.forEach((value, key) => {
      if (key !== "PAYMENT-SIGNATURE" && key !== "x-original-method") {
        result[key] = value;
      }
    });
    return result;
  }

  async signPayment(
    requirements: X402PaymentRequirements,
  ): Promise<string | null> {
    try {
      const wallet = await this.getWallet();

      if (!wallet) {
        console.error("[x402] No wallet available");
        return null;
      }

      const paymentData = {
        scheme: requirements.scheme,
        price: requirements.price,
        network: requirements.network,
        payTo: requirements.payTo,
        description: requirements.description || "SpawnClaw Instance Creation",
      };

      if (wallet.signMessage) {
        const message = JSON.stringify(paymentData);
        const signature = await wallet.signMessage(message);
        return signature;
      }

      if (wallet.signTypedData) {
        const signature = await wallet.signTypedData(paymentData);
        return signature;
      }

      console.error("[x402] Wallet does not support signing");
      return null;
    } catch (error) {
      console.error("[x402] Sign payment error:", error);
      return null;
    }
  }
}

export function createX402Client(getWallet: () => Promise<any>): X402Client {
  return new X402Client(getWallet);
}
