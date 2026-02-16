import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { registerExactEvmScheme } from "@x402/evm/exact/server";

let facilitatorClient = null;
let server = null;

async function getDynamicPrices() {
  try {
    const { db } = await import("./db.js");
    const { instancePackages, creditPackages } = await import("./schema.js");
    const { eq, asc } = await import("drizzle-orm");

    const instancePkg = await db
      .select()
      .from(instancePackages)
      .where(eq(instancePackages.enabled, 1))
      .orderBy(asc(instancePackages.price_usd))
      .limit(1);

    const creditPkg = await db
      .select()
      .from(creditPackages)
      .where(eq(creditPackages.enabled, 1))
      .orderBy(asc(creditPackages.price_usd))
      .limit(1);

    const createPrice = instancePkg[0]?.price_usd
      ? `$${Number(instancePkg[0].price_usd).toFixed(2)}`
      : "$1.00";

    const creditPrice = creditPkg[0]?.price_usd
      ? `$${Number(creditPkg[0].price_usd).toFixed(2)}`
      : "$1.00";

    return {
      createPrice,
      creditPrice,
      instancePkg: instancePkg[0],
      creditPkg: creditPkg[0],
    };
  } catch (error) {
    console.error("[x402] Failed to get dynamic prices:", error.message);
    return {
      createPrice: "$1.00",
      creditPrice: "$1.00",
      instancePkg: null,
      creditPkg: null,
    };
  }
}

export async function initX402() {
  const network = process.env.X402_NETWORK || "eip155:8453";
  const isMainnet = network === "eip155:8453";

  // Use CDP facilitator for mainnet, x402.org for testnet
  const defaultFacilitatorUrl = isMainnet
    ? "https://api.cdp.coinbase.com/platform/v2/x402"
    : "https://x402.org/facilitator";

  const facilitatorUrl =
    process.env.X402_FACILITATOR_URL || defaultFacilitatorUrl;
  const payTo = process.env.X402_PAY_TO;

  const { createPrice, creditPrice, instancePkg, creditPkg } =
    await getDynamicPrices();

  console.log("[x402] Initializing with config:", {
    facilitatorUrl,
    payTo: payTo
      ? `${payTo.substring(0, 6)}...${payTo.substring(payTo.length - 4)}`
      : "NOT SET",
    network,
    createPrice,
    creditPrice,
    instancePackage: instancePkg?.name || "None enabled",
    creditPackage: creditPkg?.name || "None enabled",
  });

  facilitatorClient = new HTTPFacilitatorClient({ url: facilitatorUrl });
  server = new x402ResourceServer(facilitatorClient);
  registerExactEvmScheme(server);

  return {
    server,
    routes: {
      "POST /api/instances/create": {
        accepts: [
          {
            scheme: "exact",
            price: createPrice,
            network: network,
            payTo: payTo,
          },
        ],
        description: "Create a new AI agent instance",
        mimeType: "application/json",
      },
      "POST /api/credits/purchase": {
        accepts: [
          {
            scheme: "exact",
            price: creditPrice,
            network: network,
            payTo: payTo,
          },
        ],
        description: "Purchase credits for AI agent usage",
        mimeType: "application/json",
      },
    },
  };
}

export function getX402Server() {
  return server;
}

export async function getX402Config() {
  const { createPrice, creditPrice } = await getDynamicPrices();
  const network = process.env.X402_NETWORK || "eip155:8453";
  const isMainnet = network === "eip155:8453";

  const defaultFacilitatorUrl = isMainnet
    ? "https://api.cdp.coinbase.com/platform/v2/x402"
    : "https://x402.org/facilitator";

  return {
    enabled: process.env.X402_ENABLED === "true",
    payTo: process.env.X402_PAY_TO,
    network,
    createPrice,
    creditPrice,
    facilitatorUrl: process.env.X402_FACILITATOR_URL || defaultFacilitatorUrl,
  };
}
