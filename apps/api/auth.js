import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";

const DYNAMIC_ENVIRONMENT_ID = process.env.DYNAMIC_ENVIRONMENT_ID;

const client = DYNAMIC_ENVIRONMENT_ID
  ? jwksClient({
      jwksUri: `https://app.dynamic.xyz/api/v0/sdk/${DYNAMIC_ENVIRONMENT_ID}/.well-known/jwks`,
      cache: true,
      cacheMaxEntries: 5,
      cacheMaxAge: 600000, // 10 minutes
    })
  : null;

function getKey(header, callback) {
  if (!client) return callback(new Error("DYNAMIC_ENVIRONMENT_ID not set"));
  client.getSigningKey(header.kid, (err, key) => {
    if (err) return callback(err);
    const signingKey = key.getPublicKey();
    callback(null, signingKey);
  });
}

/**
 * Verify a Dynamic.xyz JWT and extract the wallet address.
 * Returns { wallet, decoded } on success, throws on failure.
 */
export function verifyDynamicJwt(token) {
  return new Promise((resolve, reject) => {
    jwt.verify(
      token,
      getKey,
      {
        algorithms: ["RS256"],
        clockTolerance: 60, // 60s tolerance for clock skew
      },
      (err, decoded) => {
        if (err) return reject(err);
        // Dynamic.xyz JWT: wallet address in verified_credentials or sub
        const wallet =
          decoded.verified_credentials?.[0]?.address ||
          decoded.wallet_address ||
          decoded.sub;
        if (!wallet) {
          return reject(new Error("No wallet address in JWT claims"));
        }
        resolve({ wallet: wallet.toLowerCase(), decoded });
      },
    );
  });
}

/**
 * Extract wallet from either a JWT (new) or raw wallet address (legacy).
 * JWTs contain dots (header.payload.signature); wallet addresses do not.
 */
export async function resolveAuthWallet(bearerToken) {
  if (!bearerToken) return null;

  // JWTs always have dots; raw wallet addresses (0x hex or Solana base58) never do
  if (bearerToken.includes(".")) {
    try {
      const { wallet } = await verifyDynamicJwt(bearerToken);
      return wallet;
    } catch (err) {
      console.warn("JWT verification failed:", err.message);
      return null;
    }
  }

  // Legacy: raw wallet address (accepted during transition)
  return bearerToken.toLowerCase();
}
