import { configured, functions, tables, listAll, DATABASE_ID, ORDERS, ORDER_FUNCTION_ID, Query } from "./appwrite.js";

// Orders live in Appwrite (table "orders"). Visitors can't read or write that table:
//   • checkout and /track call the "place-order" function (appwrite/functions/place-order),
//     which re-prices the cart from the products table and saves the order;
//   • the admin dashboard reads and changes orders directly (members of the "admins" team).
// Set VITE_ORDERS_ONLINE=false to keep orders in the browser only (checkout still downloads an invoice).
export const ordersEnabled = configured && import.meta.env.VITE_ORDERS_ONLINE !== "false";

export const ADMIN_STATUSES = ["Received", "Confirmed", "Dispatched", "Delivered", "Cancelled"];

export class OrderError extends Error {
  constructor(message, { fields, code } = {}) {
    super(message);
    this.fields = fields || {};
    this.code = code;
  }
}

const parseItems = (items) => {
  if (Array.isArray(items)) return items;
  try {
    return JSON.parse(items || "[]");
  } catch {
    return [];
  }
};

// Appwrite row (or the function's reply) → the order shape the site's order components use
export function fromRow(r) {
  return {
    number: r.number || r.$id,
    date: r.created_at || r.$createdAt,
    updated: r.updated_at || r.$updatedAt,
    status: r.status,
    customer: {
      name: r.customer_name || "",
      phone: r.phone || "",
      email: r.email || "",
      method: r.method || "delivery",
      address: r.address || "",
      city: r.city || "",
      notes: r.notes || "",
    },
    items: parseItems(r.items).map((i) => ({ id: `api-${i.product_id}`, productId: i.product_id, name: i.name, price: Number(i.price), qty: i.qty, image: i.image })),
    subtotal: Number(r.subtotal ?? r.total),
    total: Number(r.total),
    delivery: r.delivery,
    emailed: !!r.email_sent_at || !!r.emailed,
  };
}

// runs the place-order function and returns { status, body }
async function runFunction(payload) {
  let exec;
  try {
    exec = await functions.createExecution({
      functionId: ORDER_FUNCTION_ID,
      body: JSON.stringify(payload),
      async: false,
      method: "POST",
      headers: { "content-type": "application/json" },
    });
  } catch (err) {
    console.error("place-order", err);
    throw new OrderError("unavailable", { code: "unavailable" });
  }
  let body = null;
  try {
    body = JSON.parse(exec.responseBody || "null");
  } catch {
    /* not JSON */
  }
  if (exec.status === "failed" || !exec.responseStatusCode || exec.responseStatusCode >= 500 || !body) {
    console.error("place-order", exec.responseStatusCode, exec.errors || exec.responseBody);
    throw new OrderError("unavailable", { code: "unavailable" });
  }
  return { status: exec.responseStatusCode, body };
}

/* ---------- checkout ---------- */
// cart lines: [{ product, qty }]; customer: the checkout form.
// Only product IDs and quantities are sent — names and prices are read from the database.
// Throws OrderError with code "unavailable" when the service isn't reachable,
// so checkout can fall back to keeping the order in this browser.
export async function placeOrder(customer, lines) {
  const { status, body } = await runFunction({
    action: "place",
    customer,
    items: lines.map((l) => ({ id: l.product.apiId, qty: l.qty })),
  });
  if (status >= 400) throw new OrderError(body.error || "Please check your order and try again.", { fields: body.fields, code: body.code });
  if (!body.number) throw new OrderError("unavailable", { code: "unavailable" });
  return body;
}

/* ---------- customer tracking ---------- */
export async function trackOrder(number, phone) {
  let res;
  try {
    res = await runFunction({ action: "track", number: number.trim(), phone });
  } catch {
    throw new OrderError("We couldn't check that order right now. Please try again.");
  }
  if (res.status === 404) return null;
  if (res.status >= 400) throw new OrderError(res.body.error || "We couldn't check that order right now. Please try again.");
  return fromRow({ ...res.body, phone });
}

/* ---------- admin (signed in through src/admin/auth.js) ---------- */
export async function listOrders() {
  try {
    const rows = await listAll(ORDERS, [Query.orderDesc("$createdAt")], { max: 2000 });
    return rows.map(fromRow);
  } catch (err) {
    throw new OrderError(err.message);
  }
}

// the row ID is the order number
export async function deleteOrder(number) {
  try {
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: ORDERS, rowId: number });
  } catch (err) {
    throw new OrderError(err.message);
  }
}

export async function setOrderStatus(number, status) {
  try {
    return fromRow(await tables.updateRow({ databaseId: DATABASE_ID, tableId: ORDERS, rowId: number, data: { status } }));
  } catch (err) {
    throw new OrderError(err.message);
  }
}
