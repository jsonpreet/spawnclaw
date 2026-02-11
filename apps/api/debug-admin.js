import { config } from "dotenv";
import { resolve } from "path";

// Load .env
config({ path: resolve(process.cwd(), ".env") });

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
