// Copies every product (and its photos) from the old product API into Appwrite.
// Each product keeps its old numeric ID as its row ID, so existing /product/<name>-<id>
// links, carts and orders keep working.
//
//   npm run appwrite:migrate               copy what isn't in Appwrite yet (safe to re-run)
//   npm run appwrite:migrate -- --force    copy everything again (re-uploads photos)
//
// Needs appwrite/.env. OLD_PRODUCTS_API defaults to https://api.qomunix.com/api/public/products/
import { ID, Storage, TablesDB } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { BUCKET_ID, DATABASE_ID, makeClient, PRODUCTS } from "./config.mjs";

const OLD_API = process.env.OLD_PRODUCTS_API || "https://api.qomunix.com/api/public/products/";
const force = process.argv.includes("--force");

const client = makeClient();
const db = new TablesDB(client);
const storage = new Storage(client);

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

// all pages of the old API (plain list, or DRF { results, next })
async function oldProducts() {
  const out = [];
  let url = OLD_API;
  while (url) {
    const data = await getJson(url);
    if (Array.isArray(data)) return data;
    out.push(...(data.results || []));
    url = data.next || null;
  }
  return out;
}

const abs = (src) => (/^https?:\/\//.test(src) ? src : new URL(src, OLD_API).href);

// photo URLs, featured first, max 5
function photoUrls(item) {
  const list = (item.images || [])
    .slice()
    .sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured))
    .map((im) => im.image)
    .filter(Boolean);
  if (!list.length && item.image) list.push(item.image);
  return [...new Set(list.map(abs))].slice(0, 5);
}

async function copyPhoto(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`photo ${url} answered ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "photo.jpg").slice(-100);
  const file = await storage.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file: InputFile.fromBuffer(buf, name) });
  return file.$id;
}

async function existing(rowId) {
  try {
    return await db.getRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId });
  } catch (err) {
    if (err.code === 404) return null;
    throw err;
  }
}

console.log(`Reading products from ${OLD_API} …`);
const items = await oldProducts();
console.log(`${items.length} products found.\n`);

let copied = 0;
let skipped = 0;
const failed = [];
for (const [i, item] of items.entries()) {
  const rowId = String(item.id);
  const tag = `[${i + 1}/${items.length}] ${item.name}`;
  try {
    const have = await existing(rowId);
    if (have && !force) {
      skipped++;
      console.log(`= ${tag} (already in Appwrite)`);
      continue;
    }
    const images = [];
    for (const url of photoUrls(item)) {
      try {
        images.push(await copyPhoto(url));
      } catch (err) {
        console.warn(`  ! ${err.message}`);
      }
    }
    await db.upsertRow({
      databaseId: DATABASE_ID,
      tableId: PRODUCTS,
      rowId,
      data: {
        name: String(item.name || "").slice(0, 200),
        description: item.description || "",
        price: Number(item.price) || 0,
        category: (String(item.category || "").trim() || "Other").slice(0, 80),
        in_stock: !!item.in_stock,
        images,
      },
    });
    // a re-copy replaces the photos: remove the old files
    if (have && force) for (const fileId of have.images || []) await storage.deleteFile({ bucketId: BUCKET_ID, fileId }).catch(() => {});
    copied++;
    console.log(`+ ${tag} (${images.length} photo${images.length === 1 ? "" : "s"})`);
  } catch (err) {
    failed.push(item.name);
    console.error(`x ${tag}: ${err.message}`);
  }
}

console.log(`\nDone: ${copied} copied, ${skipped} already there, ${failed.length} failed.`);
if (failed.length) {
  console.log("Re-run the command to retry the failed ones.");
  process.exit(1);
}
