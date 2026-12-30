// One-time (and safe to re-run) setup of the shop's Appwrite backend:
//   database "shop" → tables products, orders, counters
//   bucket "product-images", team "admins" (+ an admin account), function "place-order"
//
//   npm run appwrite:setup                 everything
//   npm run appwrite:setup -- --no-deploy  skip uploading the function's code
//
// Needs appwrite/.env (copy appwrite/.env.example). Things that already exist are left as they are.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { Functions, ID, Permission, Query, Role, Runtime, Storage, TablesDB, TablesDBIndexType, Teams, Users, Compression } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { ADMIN_TEAM_ID, BUCKET_ID, CATEGORIES, cfg, COUNTERS, DATABASE_ID, FUNCTION_ID, HERE, makeClient, ORDERS, PRODUCTS, sleep } from "./config.mjs";

const client = makeClient();
const db = new TablesDB(client);
const storage = new Storage(client);
const teams = new Teams(client);
const users = new Users(client);
const functions = new Functions(client);
const admins = Role.team(ADMIN_TEAM_ID);

// run `fn`; "already exists" (409) is fine. `exists` checks first — on the free plan creating
// something that's already there fails with "limit reached" instead of 409.
async function ensure(label, fn, exists) {
  if (exists && (await exists().then(() => true, () => false))) {
    console.log(`  = ${label} (already there)`);
    return false;
  }
  try {
    await fn();
    console.log(`  + ${label}`);
    return true;
  } catch (err) {
    if (err.code === 409) {
      console.log(`  = ${label} (already there)`);
      return false;
    }
    throw new Error(`${label}: ${err.message}`);
  }
}

/* ---------- columns ---------- */
// varchar/text are the current column types; older servers only have "string"
async function varchar(tableId, key, size, required = false, xdefault = null, array = false) {
  const base = { databaseId: DATABASE_ID, tableId, key, required, xdefault: required ? null : xdefault, array };
  try {
    await db.createVarcharColumn({ ...base, size });
  } catch (err) {
    if (err.code === 404 || err.code === 400 && /route|not found/i.test(err.message)) await db.createStringColumn({ ...base, size });
    else throw err;
  }
}
async function text(tableId, key) {
  const base = { databaseId: DATABASE_ID, tableId, key, required: false };
  try {
    await db.createTextColumn(base);
  } catch (err) {
    if (err.code === 404) await db.createStringColumn({ ...base, size: 100000 });
    else throw err;
  }
}

const schema = {
  [PRODUCTS]: {
    name: "Products",
    // anyone can read the catalogue; only admins change it
    permissions: [Permission.read(Role.any()), Permission.create(admins), Permission.update(admins), Permission.delete(admins)],
    columns: [
      ["name", () => varchar(PRODUCTS, "name", 200, true)],
      ["description", () => text(PRODUCTS, "description")],
      ["price", () => db.createFloatColumn({ databaseId: DATABASE_ID, tableId: PRODUCTS, key: "price", required: true, min: 0, max: 10000000 })],
      ["category", () => varchar(PRODUCTS, "category", 80, true)],
      ["in_stock", () => db.createBooleanColumn({ databaseId: DATABASE_ID, tableId: PRODUCTS, key: "in_stock", required: false, xdefault: true })],
      // photo file IDs in the "product-images" bucket, featured first
      ["images", () => varchar(PRODUCTS, "images", 300, false, null, true)],
    ],
    indexes: [["category_idx", TablesDBIndexType.Key, ["category"]]],
  },
  [CATEGORIES]: {
    name: "Categories",
    // the row ID is the category's slug, e.g. "office-supplies"; parent = the parent's slug ("" for top level)
    permissions: [Permission.read(Role.any()), Permission.create(admins), Permission.update(admins), Permission.delete(admins)],
    columns: [
      ["name", () => varchar(CATEGORIES, "name", 100, true)],
      ["parent", () => varchar(CATEGORIES, "parent", 100, false, "")],
      ["description", () => text(CATEGORIES, "description")],
      ["image", () => varchar(CATEGORIES, "image", 300)],
      ["sort", () => db.createIntegerColumn({ databaseId: DATABASE_ID, tableId: CATEGORIES, key: "sort", required: false, min: 0, max: 100000, xdefault: 100 })],
    ],
    indexes: [["parent_idx", TablesDBIndexType.Key, ["parent"]]],
  },
  [ORDERS]: {
    name: "Orders",
    // visitors have no access at all — the place-order function writes with its own key
    permissions: [Permission.read(admins), Permission.update(admins), Permission.delete(admins)],
    columns: [
      ["number", () => varchar(ORDERS, "number", 30, true)],
      ["status", () => varchar(ORDERS, "status", 20, false, "Received")],
      ["customer_name", () => varchar(ORDERS, "customer_name", 120, true)],
      ["phone", () => varchar(ORDERS, "phone", 20, true)],
      ["phone_key", () => varchar(ORDERS, "phone_key", 10, true)],
      ["email", () => varchar(ORDERS, "email", 200)],
      ["method", () => varchar(ORDERS, "method", 10, false, "delivery")],
      ["address", () => varchar(ORDERS, "address", 400)],
      ["city", () => varchar(ORDERS, "city", 60)],
      ["notes", () => text(ORDERS, "notes")],
      ["payment", () => varchar(ORDERS, "payment", 10, false, "cod")],
      // JSON: [{ product_id, name, price, qty, image }] — prices as charged
      ["items", () => text(ORDERS, "items")],
      ["subtotal", () => db.createFloatColumn({ databaseId: DATABASE_ID, tableId: ORDERS, key: "subtotal", required: true, min: 0 })],
      ["delivery", () => varchar(ORDERS, "delivery", 40, true)],
      ["total", () => db.createFloatColumn({ databaseId: DATABASE_ID, tableId: ORDERS, key: "total", required: true, min: 0 })],
      ["email_sent_at", () => db.createDatetimeColumn({ databaseId: DATABASE_ID, tableId: ORDERS, key: "email_sent_at", required: false })],
    ],
    indexes: [
      ["number_unique", TablesDBIndexType.Unique, ["number"]],
      ["phone_key_idx", TablesDBIndexType.Key, ["phone_key"]],
      ["status_idx", TablesDBIndexType.Key, ["status"]],
    ],
  },
  [COUNTERS]: {
    name: "Counters",
    permissions: [], // API keys only
    columns: [["value", () => db.createIntegerColumn({ databaseId: DATABASE_ID, tableId: COUNTERS, key: "value", required: true, min: 0 })]],
    indexes: [],
  },
};

// columns are built in the background; indexes need them to be "available"
async function waitForColumns(tableId) {
  for (let i = 0; i < 60; i++) {
    const { columns } = await db.listColumns({ databaseId: DATABASE_ID, tableId });
    const failed = columns.filter((c) => c.status === "failed");
    if (failed.length) throw new Error(`${tableId}: column(s) failed: ${failed.map((c) => `${c.key} (${c.error})`).join(", ")}`);
    if (columns.every((c) => c.status === "available")) return;
    await sleep(1000);
  }
  throw new Error(`${tableId}: columns still processing after a minute — re-run the setup`);
}

async function setupDatabase() {
  console.log("\nDatabase");
  // check first: on the free plan, creating a second copy fails with "limit reached" instead of 409
  const haveDb = await db.get({ databaseId: DATABASE_ID }).then(() => true, () => false);
  if (haveDb) console.log(`  = database "${DATABASE_ID}" (already there)`);
  else await ensure(`database "${DATABASE_ID}"`, () => db.create({ databaseId: DATABASE_ID, name: "Shop" }));
  for (const [tableId, t] of Object.entries(schema)) {
    const created = await ensure(`table "${tableId}"`, () =>
      db.createTable({ databaseId: DATABASE_ID, tableId, name: t.name, permissions: t.permissions, rowSecurity: false }),
    );
    if (!created) await db.updateTable({ databaseId: DATABASE_ID, tableId, name: t.name, permissions: t.permissions, rowSecurity: false });
    for (const [key, make] of t.columns) await ensure(`  ${tableId}.${key}`, make);
    await waitForColumns(tableId);
    for (const [key, type, columns] of t.indexes) await ensure(`  index ${tableId}.${key}`, () => db.createIndex({ databaseId: DATABASE_ID, tableId, key, type, columns }));
  }
  // order numbers start at RS-<yy>-10001
  await ensure("order counter", () => db.createRow({ databaseId: DATABASE_ID, tableId: COUNTERS, rowId: "orders", data: { value: 10000 } }));
}

async function setupStorage() {
  console.log("\nStorage");
  const bucket = {
    bucketId: BUCKET_ID,
    name: "Product images",
    permissions: [Permission.read(Role.any()), Permission.create(admins), Permission.update(admins), Permission.delete(admins)],
    fileSecurity: false,
    enabled: true,
    maximumFileSize: 10 * 1024 * 1024, // photos are shrunk to WebP in the browser first
    allowedFileExtensions: ["jpg", "jpeg", "png", "webp", "gif", "avif"],
    compression: Compression.None, // already compressed; keeps uploads fast
    encryption: false,
    antivirus: true,
  };
  if (!(await ensure(`bucket "${BUCKET_ID}"`, () => storage.createBucket(bucket), () => storage.getBucket({ bucketId: BUCKET_ID })))) await storage.updateBucket(bucket);
}

async function setupAdmins() {
  console.log("\nAdmins");
  await ensure(`team "${ADMIN_TEAM_ID}"`, () => teams.create({ teamId: ADMIN_TEAM_ID, name: "Admins" }), () => teams.get({ teamId: ADMIN_TEAM_ID }));
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email) return console.log("  (ADMIN_EMAIL not set — add admins in Console → Auth → Teams → admins)");
  let user = (await users.list({ queries: [Query.equal("email", email)] })).users[0];
  if (!user) {
    if (password.length < 8) throw new Error("ADMIN_PASSWORD must be at least 8 characters to create the admin account");
    user = await users.create({ userId: ID.unique(), email, password, name: "Admin" });
    console.log(`  + admin account ${email}`);
  } else console.log(`  = admin account ${email} (already there)`);
  await ensure(`${email} in "${ADMIN_TEAM_ID}"`, () => teams.createMembership({ teamId: ADMIN_TEAM_ID, roles: ["owner"], userId: user.$id }));
}

async function setupFunction(deploy) {
  console.log("\nFunction");
  const fn = {
    functionId: FUNCTION_ID,
    name: "Place order",
    runtime: Runtime.Node22,
    execute: [Role.any()], // the website calls it for checkout and tracking
    timeout: 20,
    logging: true,
    entrypoint: "src/main.js",
    commands: "npm install",
    scopes: ["rows.read", "rows.write"],
  };
  if (!(await ensure(`function "${FUNCTION_ID}"`, () => functions.create(fn), () => functions.get({ functionId: FUNCTION_ID })))) await functions.update(fn);

  const vars = {
    PUBLIC_ENDPOINT: cfg.endpoint,
    DATABASE_ID,
    SITE_URL: process.env.SITE_URL || "",
    SHOP_EMAIL: process.env.SHOP_EMAIL || "",
    EMAIL_SCRIPT_URL: process.env.EMAIL_SCRIPT_URL || "",
    EMAIL_SCRIPT_SECRET: process.env.EMAIL_SCRIPT_SECRET || "",
    RESEND_API_KEY: process.env.RESEND_API_KEY || "",
    RESEND_FROM: process.env.RESEND_FROM || "",
  };
  const existing = (await functions.listVariables({ functionId: FUNCTION_ID })).variables;
  for (const [key, value] of Object.entries(vars)) {
    if (!value) continue;
    const secret = /SECRET|KEY/.test(key);
    const found = existing.find((v) => v.key === key);
    if (found) await functions.updateVariable({ functionId: FUNCTION_ID, variableId: found.$id, key, value, secret });
    else await functions.createVariable({ functionId: FUNCTION_ID, variableId: ID.unique(), key, value, secret });
    console.log(`  ✓ variable ${key}`);
  }

  if (!deploy) return console.log("  (code not deployed: --no-deploy)");
  // package src/ + package.json; Appwrite runs `npm install` while building
  const dir = join(HERE, "functions", FUNCTION_ID);
  // relative paths only: GNU tar (Git Bash) misreads "D:\…" as a remote host
  const archive = ".deploy.tar.gz";
  try {
    execFileSync("tar", ["-czf", archive, "package.json", "src"], { cwd: dir, stdio: "inherit" });
    const d = await functions.createDeployment({ functionId: FUNCTION_ID, code: InputFile.fromPath(join(dir, archive), "code.tar.gz"), activate: true });
    console.log(`  + deployment ${d.$id} — building (watch it in Console → Functions → ${FUNCTION_ID})`);
  } finally {
    rmSync(join(dir, archive), { force: true });
  }
}

try {
  console.log(`Appwrite: ${cfg.endpoint} · project ${cfg.project}`);
  await setupDatabase();
  await setupStorage();
  await setupAdmins();
  await setupFunction(!process.argv.includes("--no-deploy"));
  console.log(`
Done. Still to do in the Appwrite Console (once):
  • Overview → Add platform → Web: add your site's hostname (and localhost for development),
    or the browser will be blocked by CORS.
  • Run "npm run appwrite:migrate" to copy the products and photos from the old API.`);
} catch (err) {
  console.error(`\nSetup failed: ${err.message}`);
  process.exit(1);
}
