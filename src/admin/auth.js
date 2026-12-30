import { AppwriteException } from "appwrite";
import { account, teams, tables, storage, configured, DATABASE_ID, PRODUCTS, CATEGORIES, BUCKET_ID, ADMIN_TEAM_ID, ID } from "../appwrite.js";

// Admin sign-in with an Appwrite account (email + password). Only members of the
// Appwrite team "admins" may sign in — the same team the database permissions trust.
// Appwrite keeps the session itself; this file only remembers who is signed in, so the
// dashboard can render without waiting for the network. Passwords are never stored.

const USER_KEY = "rs-admin-user"; // { email, remember }
const TAB_KEY = "rs-admin-tab"; // set for this browser session (for "don't remember me")
const REMEMBER_USER_KEY = "rs-admin-email";

export class AuthError extends Error {}

export class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

const safe = (fn, fallback = null) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

function clearLocal() {
  safe(() => localStorage.removeItem(USER_KEY));
  safe(() => sessionStorage.removeItem(TAB_KEY));
}

// Appwrite error → AuthError (signed out) or ApiError (anything else)
function wrap(err) {
  if (err instanceof AuthError || err instanceof ApiError) return err;
  if (err instanceof AppwriteException) {
    if (err.code === 401) {
      clearLocal();
      return new AuthError("Your session has expired — please sign in again.");
    }
    return new ApiError(err.message, err.code);
  }
  return new ApiError(err?.message || "Can't reach Appwrite. Check your connection.");
}
async function call(fn) {
  try {
    return await fn();
  } catch (err) {
    throw wrap(err);
  }
}

async function isAdmin() {
  const list = await teams.list({ queries: [] });
  return list.teams.some((t) => t.$id === ADMIN_TEAM_ID);
}

export async function login(email, password, remember = false) {
  if (!configured) throw new ApiError("Appwrite isn't configured — set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID.");
  email = email.trim();
  try {
    await account.createEmailPasswordSession({ email, password });
  } catch (err) {
    // an older session is still open in this browser: replace it
    if (err?.type === "user_session_already_exists") {
      await account.deleteSession({ sessionId: "current" }).catch(() => {});
      await call(() => account.createEmailPasswordSession({ email, password }));
    } else if (err?.code === 401) throw new ApiError("That email and password don't match an admin account.", 401);
    else throw wrap(err);
  }
  if (!(await call(isAdmin))) {
    await account.deleteSession({ sessionId: "current" }).catch(() => {});
    throw new ApiError(`${email} isn't an admin. In Appwrite Console → Auth → Teams → "admins", add this user as a member.`, 403);
  }
  safe(() => localStorage.setItem(USER_KEY, JSON.stringify({ email, remember })));
  safe(() => sessionStorage.setItem(TAB_KEY, "1"));
  safe(() => (remember ? localStorage.setItem(REMEMBER_USER_KEY, email) : localStorage.removeItem(REMEMBER_USER_KEY)));
  return true;
}

// who is signed in, as last seen by this browser (checked against Appwrite by verifySession)
export function getSession() {
  const u = safe(() => JSON.parse(localStorage.getItem(USER_KEY)));
  if (!u?.email) return null;
  // "Remember me" was off and the browser has been closed since → signed out
  if (!u.remember && !safe(() => sessionStorage.getItem(TAB_KEY))) {
    logout();
    return null;
  }
  return { email: u.email };
}

// false when Appwrite no longer has a session for this browser (expired, signed out elsewhere…)
export async function verifySession() {
  try {
    await account.get();
    return true;
  } catch (err) {
    if (err?.code === 401) {
      clearLocal();
      return false;
    }
    return true; // offline etc. — don't sign the admin out for that
  }
}

export function rememberedEmail() {
  return safe(() => localStorage.getItem(REMEMBER_USER_KEY), "") || "";
}

export async function logout() {
  clearLocal();
  if (configured) await account.deleteSession({ sessionId: "current" }).catch(() => {});
}

/* ---------- products ---------- */
// data: { name, description, price, category, in_stock }
function toRow(data) {
  const row = {};
  if (data.name !== undefined) row.name = String(data.name).trim();
  if (data.description !== undefined) row.description = String(data.description || "");
  if (data.price !== undefined) row.price = Math.round(Number(data.price) * 100) / 100;
  if (data.category !== undefined) row.category = String(data.category).trim();
  if (data.in_stock !== undefined) row.in_stock = !!data.in_stock;
  return row;
}

// a product's gallery (max 5); the first file ID is the featured photo
export const MAX_IMAGES = 5;
export const imagesApi = {
  // → the new file's ID
  upload: (file) => call(async () => (await storage.createFile({ bucketId: BUCKET_ID, fileId: ID.unique(), file })).$id),
  remove: (fileId) =>
    call(() => storage.deleteFile({ bucketId: BUCKET_ID, fileId })).catch((err) => {
      if (err.status !== 404) throw err; // already gone is fine
    }),
  // the product's photos, in order (featured first)
  set: (productId, fileIds) => call(() => tables.updateRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId: productId, data: { images: fileIds } })),
};

export const productsApi = {
  create: (data) =>
    call(async () => {
      const row = await tables.createRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId: ID.unique(), data: { images: [], ...toRow(data) } });
      return { ...row, id: row.$id };
    }),
  update: (id, data) => call(() => tables.updateRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId: String(id), data: toRow(data) })),
  // deletes the product, then its photos (a photo that fails to delete never blocks this)
  remove: (id, fileIds = []) =>
    call(async () => {
      await tables.deleteRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId: String(id) });
      await Promise.all(fileIds.filter((f) => !/^https?:/.test(f)).map((fileId) => storage.deleteFile({ bucketId: BUCKET_ID, fileId }).catch(() => {})));
    }),
};

/* ---------- categories ---------- */
// row ID = the name's slug (max 36 characters, an Appwrite limit) — the same rule as appwrite/seed-categories.mjs
export const categoryId = (name) =>
  String(name || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36).replace(/-+$/, "");

// data: { name, parent, description, sort, image? (file ID or "") }
function toCategoryRow(data) {
  const row = {};
  if (data.name !== undefined) row.name = String(data.name).trim().slice(0, 100);
  if (data.parent !== undefined) row.parent = data.parent || "";
  if (data.description !== undefined) row.description = String(data.description || "");
  if (data.sort !== undefined) row.sort = Math.max(0, Math.round(Number(data.sort) || 0));
  if (data.image !== undefined) row.image = data.image || null;
  return row;
}

export const categoriesApi = {
  create: (data) =>
    call(async () => {
      const rowId = categoryId(data.name);
      if (!rowId) throw new ApiError("Enter a category name.", 400, { name: "Enter a category name." });
      try {
        return await tables.createRow({ databaseId: DATABASE_ID, tableId: CATEGORIES, rowId, data: toCategoryRow(data) });
      } catch (err) {
        if (err?.code === 409) throw new ApiError("A category with this name already exists.", 409, { name: "A category with this name already exists." });
        throw err;
      }
    }),
  update: (id, data) => call(() => tables.updateRow({ databaseId: DATABASE_ID, tableId: CATEGORIES, rowId: id, data: toCategoryRow(data) })),
  remove: (id, imageId) =>
    call(async () => {
      await tables.deleteRow({ databaseId: DATABASE_ID, tableId: CATEGORIES, rowId: id });
      if (imageId && !/^https?:/.test(imageId)) await storage.deleteFile({ bucketId: BUCKET_ID, fileId: imageId }).catch(() => {});
    }),
};
