import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { registerExactEvmScheme } from "@x402/evm/exact/server";

let facilitatorClient = null;
let server = null;
let x402Routes = null;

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
  const payTo = process.env.X402_PAY_TO;

  const { createPrice, creditPrice, instancePkg, creditPkg } =
    await getDynamicPrices();

  // Use free public facilitators - no API keys required
  // Options:
  //   - Mogami: https://v2.facilitator.mogami.tech (free, reliable for Base mainnet)
  //   - OpenFacilitator: https://pay.openfacilitator.io (free, refund protection)
  //   - x402.org: https://x402.org/facilitator (testnet only)
  const facilitatorUrl = isMainnet
    ? "https://v2.facilitator.mogami.tech"
    : "https://x402.org/facilitator";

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

  x402Routes = {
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
  };

  return { server, routes: x402Routes };
}

// Refresh x402 route prices from DB (call after admin updates packages)
export async function refreshX402Prices() {
  if (!x402Routes) return;
  const { createPrice, creditPrice } = await getDynamicPrices();
  x402Routes["POST /api/instances/create"].accepts[0].price = createPrice;
  x402Routes["POST /api/credits/purchase"].accepts[0].price = creditPrice;
  console.log("[x402] Prices refreshed:", { createPrice, creditPrice });
}

// Middleware that sets the x402 route price per-request based on the actual
// package the user selected (supports multiple packages at different prices).
// Must run BEFORE paymentMiddleware.
export function dynamicPricingMiddleware() {
  return async (req, _res, next) => {
    if (!x402Routes) return next();

    try {
      const { db } = await import("./db.js");
      const { instancePackages, creditPackages } = await import("./schema.js");
      const { eq } = await import("drizzle-orm");

      // Credit purchase: look up price by packageId from request body
      if (req.method === "POST" && req.path === "/api/credits/purchase") {
        const { packageId } = req.body || {};
        if (packageId) {
          const [pkg] = await db
            .select()
            .from(creditPackages)
            .where(eq(creditPackages.id, packageId))
            .limit(1);
          if (pkg?.price_usd) {
            x402Routes["POST /api/credits/purchase"].accepts[0].price =
              `$${Number(pkg.price_usd).toFixed(2)}`;
          }
        }
      }

      // Instance creation: look up price by packageId if provided,
      // otherwise use the cheapest enabled instance package
      if (req.method === "POST" && req.path === "/api/instances/create") {
        const { packageId } = req.body || {};
        if (packageId) {
          const [pkg] = await db
            .select()
            .from(instancePackages)
            .where(eq(instancePackages.id, packageId))
            .limit(1);
          if (pkg?.price_usd) {
            x402Routes["POST /api/instances/create"].accepts[0].price =
              `$${Number(pkg.price_usd).toFixed(2)}`;
          }
        }
      }
    } catch (error) {
      console.error("[x402] Dynamic pricing lookup failed:", error.message);
    }

    next();
  };
}

export function getX402Server() {
  return server;
}

export async function getX402Config() {
  const { createPrice, creditPrice } = await getDynamicPrices();
  const network = process.env.X402_NETWORK || "eip155:8453";
  const isMainnet = network === "eip155:8453";

  return {
    enabled: process.env.X402_ENABLED === "true",
    payTo: process.env.X402_PAY_TO,
    network,
    createPrice,
    creditPrice,
    facilitatorUrl: isMainnet
      ? "https://v2.facilitator.mogami.tech"
      : "https://x402.org/facilitator",
  };
}

export function getFacilitatorUrl() {
  const network = process.env.X402_NETWORK || "eip155:8453";
  const isMainnet = network === "eip155:8453";
  return isMainnet
    ? "https://v2.facilitator.mogami.tech"
    : "https://x402.org/facilitator";
}

export function getX402Network() {
  return process.env.X402_NETWORK || "eip155:8453";
}

export function isX402Enabled() {
  return process.env.X402_ENABLED === "true";
}
