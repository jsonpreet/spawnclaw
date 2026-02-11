import { config } from "dotenv";
import { resolve } from "path";

// Load .env
config({ path: resolve(process.cwd(), ".env") });

const envId = process.env.DYNAMIC_ENVIRONMENT_ID;
console.log("DYNAMIC_ENVIRONMENT_ID:", envId ? "SET" : "MISSING");
if (envId) console.log("Environment ID value:", envId);

const raw = process.env.ADMIN_WALLETS;
console.log("Raw ADMIN_WALLETS from .env:", raw);

if (raw) {
  const parsed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  console.log("Parsed Admin Wallets:", parsed);
} else {
  console.log("ADMIN_WALLETS is empty or undefined!");
}
