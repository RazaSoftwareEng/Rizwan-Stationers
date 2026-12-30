// Shared by setup.mjs and migrate-products.mjs.
// IDs must match src/appwrite.js.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "node-appwrite";

export const HERE = fileURLToPath(new URL(".", import.meta.url));

// read appwrite/.env (copy appwrite/.env.example)
const envFile = new URL(".env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(fileURLToPath(envFile));

export const cfg = {
  endpoint: (process.env.APPWRITE_ENDPOINT || "").replace(/\/$/, ""),
  project: process.env.APPWRITE_PROJECT_ID || "",
  key: process.env.APPWRITE_API_KEY || "",
};

export const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "shop";
export const PRODUCTS = "products";
export const ORDERS = "orders";
export const COUNTERS = "counters";
export const CATEGORIES = "categories";
export const BUCKET_ID = "product-images";
export const FUNCTION_ID = "place-order";
export const ADMIN_TEAM_ID = "admins";

export function makeClient() {
  const missing = Object.entries({ APPWRITE_ENDPOINT: cfg.endpoint, APPWRITE_PROJECT_ID: cfg.project, APPWRITE_API_KEY: cfg.key })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) {
    console.error(`Missing ${missing.join(", ")} — copy appwrite/.env.example to appwrite/.env and fill it in.`);
    process.exit(1);
  }
  return new Client().setEndpoint(cfg.endpoint).setProject(cfg.project).setKey(cfg.key);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
