import { Account, Client, Functions, ID, Query, Realtime, Storage, TablesDB, Teams } from "appwrite";

// The whole backend runs on Appwrite (see appwrite/README.md):
//   products  → TablesDB table "products" (anyone can read, admins write)
//   photos    → Storage bucket "product-images" (anyone can view, admins upload)
//   orders    → table "orders", written only by the "place-order" function
//   admins    → Appwrite accounts that are members of the team "admins"
//
// Set in .env.local (dev) and in Netlify's environment variables (live):
//   VITE_APPWRITE_ENDPOINT=https://<region>.cloud.appwrite.io/v1
//   VITE_APPWRITE_PROJECT_ID=<project id>
// Both are public by design — what visitors may do is decided by the permissions in Appwrite.
export const ENDPOINT = (import.meta.env.VITE_APPWRITE_ENDPOINT || "").replace(/\/$/, "");
export const PROJECT_ID = import.meta.env.VITE_APPWRITE_PROJECT_ID || "";
export const configured = !!(ENDPOINT && PROJECT_ID);

// must match appwrite/config.mjs (the setup script creates them with these IDs)
export const DATABASE_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID || "shop";
export const PRODUCTS = "products";
export const ORDERS = "orders";
export const CATEGORIES = "categories";
export const BUCKET_ID = "product-images";
export const ORDER_FUNCTION_ID = "place-order";
export const ADMIN_TEAM_ID = "admins";

export const client = new Client();
if (configured) client.setEndpoint(ENDPOINT).setProject(PROJECT_ID);

export const account = new Account(client);
export const tables = new TablesDB(client);
export const storage = new Storage(client);
export const functions = new Functions(client);
export const teams = new Teams(client);
export const realtime = new Realtime(client);
export { ID, Query };

// public URL of a stored product photo (older records may hold a full URL already)
export function fileUrl(fileId) {
  if (!fileId) return null;
  if (/^https?:\/\//.test(fileId)) return fileId;
  return `${ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${encodeURIComponent(fileId)}/view?project=${encodeURIComponent(PROJECT_ID)}`;
}

// every row of a table, 100 at a time (Appwrite pages its results)
export async function listAll(tableId, queries = [], { max = 5000, signal } = {}) {
  const out = [];
  let cursor = null;
  while (out.length < max) {
    const page = await tables.listRows({
      databaseId: DATABASE_ID,
      tableId,
      queries: [...queries, Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])],
      total: false,
    });
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    out.push(...page.rows);
    if (page.rows.length < 100) break;
    cursor = page.rows[page.rows.length - 1].$id;
  }
  return out;
}
