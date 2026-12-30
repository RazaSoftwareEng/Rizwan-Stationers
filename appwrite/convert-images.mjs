// Converts every product photo in Appwrite that isn't WebP yet into a WebP
// (longest side 1400 px, quality 80 — the same as uploads from the admin), then deletes the original.
// Saves storage space. Safe to re-run: WebP photos are skipped.
//
//   npm run appwrite:webp
import sharp from "sharp";
import { ID, Storage, TablesDB, Query } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { BUCKET_ID, DATABASE_ID, makeClient, PRODUCTS } from "./config.mjs";

const client = makeClient();
const db = new TablesDB(client);
const storage = new Storage(client);

const rows = [];
for (let cursor = null; ; ) {
  const page = await db.listRows({ databaseId: DATABASE_ID, tableId: PRODUCTS, queries: [Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])] });
  rows.push(...page.rows);
  if (page.rows.length < 100) break;
  cursor = page.rows.at(-1).$id;
}

let before = 0;
let after = 0;
let converted = 0;
for (const row of rows) {
  const ids = [...(row.images || [])];
  let changed = false;
  const old = [];
  for (const [i, fileId] of ids.entries()) {
    if (/^https?:/.test(fileId)) continue;
    try {
      const meta = await storage.getFile({ bucketId: BUCKET_ID, fileId });
      if (meta.mimeType === "image/webp") continue;
      const buf = Buffer.from(await storage.getFileView({ bucketId: BUCKET_ID, fileId }));
      const webp = await sharp(buf).rotate().resize(1400, 1400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const name = meta.name.replace(/\.[^.]+$/, "") + ".webp";
      const file = await storage.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file: InputFile.fromBuffer(webp, name) });
      ids[i] = file.$id;
      old.push(fileId);
      changed = true;
      before += buf.length;
      after += webp.length;
      converted++;
    } catch (err) {
      console.error(`x ${row.name}: ${err.message}`);
    }
  }
  if (!changed) continue;
  await db.updateRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId: row.$id, data: { images: ids } });
  for (const fileId of old) await storage.deleteFile({ bucketId: BUCKET_ID, fileId }).catch(() => {});
  console.log(`+ ${row.name} (${old.length} photo${old.length === 1 ? "" : "s"})`);
}
const kb = (n) => `${Math.round(n / 1024)} KB`;
console.log(`\nDone: ${converted} photos converted to WebP · ${kb(before)} → ${kb(after)}`);
