// Appwrite Function: place-order  (runtime Node 22, entrypoint src/main.js)
// The website calls it for two things; visitors can't touch the orders table themselves.
//
//   { action: "place", customer: {...}, items: [{ id, qty }] }
//      1. checks the customer's details,
//      2. re-prices every line from the products table (the browser's prices are never trusted),
//      3. saves the order as RS-<yy>-<number> (e.g. RS-26-10001),
//      4. emails the customer (and the shop) when email is set up.
//   { action: "track", number, phone }
//      returns ONE order, only when the number and the phone both match.
//
// Variables (set by appwrite/setup.mjs, or Console → Functions → place-order → Settings):
//   PUBLIC_ENDPOINT     the Appwrite endpoint the website uses (for photo links in orders)
//   DATABASE_ID         default "shop"
//   SITE_URL            e.g. https://rizwanstationers.com (the "track your order" link)
//   SHOP_EMAIL          optional — a copy of every order goes here
//   Email, one of (emails are skipped if neither is set):
//     EMAIL_SCRIPT_URL + EMAIL_SCRIPT_SECRET   Gmail through Google Apps Script (appwrite/email/apps-script.gs)
//     RESEND_API_KEY + RESEND_FROM             Resend, once you have your own domain
// The function's API key comes from Appwrite itself (scopes rows.read + rows.write).

import { Client, Query, TablesDB } from "node-appwrite";

const FREE_DELIVERY_FROM = 2000;
const MAX_LINES = 50;
const MAX_QTY = 99;
const BUCKET_ID = "product-images";
const PRODUCTS = "products";
const ORDERS = "orders";
const COUNTERS = "counters";

const env = (k, fallback = "") => process.env[k] || fallback;
const clean = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const rs = (n) => "Rs " + Math.round(n).toLocaleString("en-PK");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// digits only, last 10 — so "0300 1234567", "+92 300 1234567" and "923001234567" all match
const phoneKey = (p) => String(p || "").replace(/\D/g, "").slice(-10);

function validate(c) {
  const errors = {};
  if (c.name.length < 3) errors.name = "Please enter your full name.";
  if (!/^(\+92|92|0)3\d{9}$/.test(c.phone.replace(/[\s-]/g, ""))) errors.phone = "Enter a mobile number like 0300 1234567.";
  if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) errors.email = "That email doesn't look right.";
  if (c.method === "delivery" && c.address.length < 8) errors.address = "Please enter your full address.";
  return errors;
}

function photoUrl(fileId) {
  if (!fileId) return null;
  if (/^https?:\/\//.test(fileId)) return fileId;
  const endpoint = env("PUBLIC_ENDPOINT", env("APPWRITE_FUNCTION_API_ENDPOINT")).replace(/\/$/, "");
  return `${endpoint}/storage/buckets/${BUCKET_ID}/files/${encodeURIComponent(fileId)}/view?project=${encodeURIComponent(env("APPWRITE_FUNCTION_PROJECT_ID"))}`;
}

function emailHtml(order, items, trackUrl) {
  const rows = items
    .map(
      (i) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #eee5d3">${esc(i.name)} <span style="color:#646b7a">× ${i.qty}</span></td>
        <td style="padding:10px 0;border-bottom:1px solid #eee5d3;text-align:right;white-space:nowrap">${rs(i.price * i.qty)}</td>
      </tr>`,
    )
    .join("");
  const where = order.method === "pickup" ? "Pickup from Main Urdu Bazar, Lahore" : `${esc(order.address)}, ${esc(order.city)}`;
  return `<!doctype html><html><body style="margin:0;background:#f6f1e7;font-family:Arial,Helvetica,sans-serif;color:#18223a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1e7;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
    <tr><td style="background:#14254a;padding:22px 28px;color:#d9bf85;font-family:Georgia,serif;font-size:22px">Rizwan Stationer</td></tr>
    <tr><td style="padding:28px">
      <p style="margin:0 0 6px;color:#b08a3e;font-size:12px;letter-spacing:2px;text-transform:uppercase">Order received</p>
      <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;color:#14254a">Thank you, ${esc(order.customer_name.split(" ")[0])}!</h1>
      <p style="margin:0 0 18px;line-height:1.6">Your order <strong>${esc(order.number)}</strong> has been received. We'll call you on <strong>${esc(order.phone)}</strong> to confirm it before dispatch.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}
        <tr><td style="padding:10px 0;color:#646b7a">Delivery</td><td style="padding:10px 0;text-align:right">${esc(order.delivery)}</td></tr>
        <tr><td style="padding:10px 0;font-weight:bold;font-size:16px">Total</td><td style="padding:10px 0;text-align:right;font-weight:bold;font-size:16px">${rs(order.total)}</td></tr>
      </table>
      <p style="margin:18px 0 4px;color:#646b7a;font-size:13px">${order.method === "pickup" ? "Pickup" : "Deliver to"}</p>
      <p style="margin:0 0 22px;line-height:1.5">${where}</p>
      <a href="${esc(trackUrl)}" style="display:inline-block;background:#b08a3e;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Track your order</a>
      <p style="margin:22px 0 0;color:#646b7a;font-size:12px;line-height:1.6">Keep your order number <strong>${esc(order.number)}</strong> and phone number — you need both to check the status on our website. Payment: cash on delivery.</p>
    </td></tr>
    <tr><td style="background:#f6f1e7;padding:16px 28px;color:#646b7a;font-size:12px">Rizwan Stationer · Main Urdu Bazar, Lahore · +92 300 8433723</td></tr>
  </table></td></tr></table></body></html>`;
}

async function sendEmail(to, subject, html, log) {
  if (!to.length) return false;
  // Gmail via Apps Script (the script sends from the Google account that deployed it)
  const scriptUrl = env("EMAIL_SCRIPT_URL");
  if (scriptUrl) {
    const res = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret: env("EMAIL_SCRIPT_SECRET"), to: to.join(","), subject, html, name: "Rizwan Stationer", replyTo: env("SHOP_EMAIL") }),
      redirect: "follow",
    });
    const text = await res.text();
    let ok = false;
    try {
      ok = JSON.parse(text).ok === true;
    } catch {
      /* not JSON — usually a Google sign-in page: the script isn't shared with "Anyone" */
    }
    if (!ok) log(`Apps Script email failed ${res.status} ${text.slice(0, 300)}`);
    return ok;
  }
  const key = env("RESEND_API_KEY");
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("RESEND_FROM", "Rizwan Stationer <onboarding@resend.dev>"), to, subject, html }),
  });
  if (!res.ok) log(`Resend error ${res.status} ${await res.text()}`);
  return res.ok;
}

// next order number: an atomic counter, so two orders never get the same one
async function nextNumber(db, DB) {
  const row = await db.incrementRowColumn({ databaseId: DB, tableId: COUNTERS, rowId: "orders", column: "value", value: 1 });
  const yy = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", year: "2-digit" }).format(new Date());
  return `RS-${yy}-${row.value}`;
}

async function place(db, DB, body, req, res, log, error) {
  const c = body.customer || {};
  const customer = {
    name: clean(c.name, 120),
    phone: clean(c.phone, 20),
    email: clean(c.email, 200).toLowerCase(),
    method: c.method === "pickup" ? "pickup" : "delivery",
    address: clean(c.address, 400),
    city: clean(c.city, 60) || "Lahore",
    notes: clean(c.notes, 1000),
  };
  const errors = validate(customer);
  if (Object.keys(errors).length) return res.json({ error: Object.values(errors)[0], fields: errors }, 422);

  // merge duplicate lines and cap quantities
  const wanted = new Map();
  for (const line of Array.isArray(body.items) ? body.items.slice(0, MAX_LINES) : []) {
    const id = clean(String(line?.id ?? ""), 36);
    const qty = Math.floor(Number(line?.qty));
    if (id && qty > 0) wanted.set(id, Math.min(MAX_QTY, (wanted.get(id) || 0) + qty));
  }
  if (!wanted.size) return res.json({ error: "Your cart is empty." }, 422);

  // 1. real prices and stock from the products table
  const found = await db.listRows({ databaseId: DB, tableId: PRODUCTS, queries: [Query.equal("$id", [...wanted.keys()]), Query.limit(MAX_LINES)] });
  const byId = new Map(found.rows.map((p) => [p.$id, p]));
  const items = [];
  const problems = [];
  for (const [id, qty] of wanted) {
    const p = byId.get(id);
    if (!p) problems.push("A product in your cart is no longer available.");
    else if (!p.in_stock) problems.push(`${p.name} is out of stock.`);
    else items.push({ product_id: p.$id, name: p.name, price: Number(p.price), qty, image: photoUrl(p.images?.[0]) });
  }
  if (problems.length) return res.json({ error: [...new Set(problems)].join(" ") + " Please refresh your cart.", code: "cart_changed" }, 409);

  // 2. simple spam guard: one order per phone number every 20 seconds
  const recent = await db.listRows({
    databaseId: DB,
    tableId: ORDERS,
    queries: [Query.equal("phone_key", phoneKey(customer.phone)), Query.greaterThan("$createdAt", new Date(Date.now() - 20000).toISOString()), Query.limit(1)],
  });
  if (recent.rows.length) return res.json({ error: "You just placed an order — please wait a few seconds before placing another." }, 429);

  const subtotal = Math.round(items.reduce((n, i) => n + i.price * i.qty, 0) * 100) / 100;
  const pickup = customer.method === "pickup";
  const delivery = pickup ? "Free (pickup)" : customer.city === "Lahore" && subtotal >= FREE_DELIVERY_FROM ? "Free" : "Confirmed on call";

  // 3. save — the row ID is the order number
  const data = {
    customer_name: customer.name,
    phone: customer.phone,
    phone_key: phoneKey(customer.phone),
    email: customer.email || null,
    method: customer.method,
    address: pickup ? null : customer.address,
    city: pickup ? null : customer.city,
    notes: customer.notes || null,
    payment: "cod",
    status: "Received",
    items: JSON.stringify(items),
    subtotal,
    delivery,
    total: subtotal,
  };
  let order;
  for (let attempt = 0; attempt < 3 && !order; attempt++) {
    const number = await nextNumber(db, DB);
    try {
      order = await db.createRow({ databaseId: DB, tableId: ORDERS, rowId: number, data: { ...data, number } });
    } catch (err) {
      if (err.code !== 409) throw err; // 409 = that number exists already: take the next one
    }
  }
  if (!order) throw new Error("Couldn't pick a free order number");

  // 4. emails (a failure here never loses the order)
  const origin = req.headers.origin || req.headers.referer || "";
  const site = env("SITE_URL", /^https?:\/\//.test(origin) ? new URL(origin).origin : "https://rizwanstationers.com").replace(/\/$/, "");
  const trackUrl = `${site}/track?n=${encodeURIComponent(order.number)}`;
  let emailed = false;
  try {
    if (order.email) {
      emailed = await sendEmail([order.email], `Order ${order.number} received — Rizwan Stationer`, emailHtml(order, items, trackUrl), log);
      if (emailed) await db.updateRow({ databaseId: DB, tableId: ORDERS, rowId: order.$id, data: { email_sent_at: new Date().toISOString() } });
    }
    const shop = env("SHOP_EMAIL");
    if (shop) await sendEmail([shop], `New order ${order.number} — ${rs(order.total)} — ${order.customer_name}`, emailHtml(order, items, trackUrl), log);
  } catch (err) {
    error(`email: ${err.message}`);
  }

  return res.json(
    {
      number: order.number,
      status: order.status,
      created_at: order.$createdAt,
      items,
      subtotal: order.subtotal,
      delivery: order.delivery,
      total: order.total,
      emailed,
    },
    201,
  );
}

async function track(db, DB, body, res) {
  const number = clean(String(body.number || ""), 30).toUpperCase();
  const key = phoneKey(body.phone);
  if (!/^RS-\d{2}-\d+$/.test(number) || key.length !== 10) return res.json({ error: "not found" }, 404);
  let o;
  try {
    o = await db.getRow({ databaseId: DB, tableId: ORDERS, rowId: number });
  } catch (err) {
    if (err.code === 404) return res.json({ error: "not found" }, 404);
    throw err;
  }
  if (o.phone_key !== key) return res.json({ error: "not found" }, 404);
  return res.json({
    number: o.number,
    status: o.status,
    created_at: o.$createdAt,
    updated_at: o.$updatedAt,
    customer_name: (o.customer_name || "").split(" ")[0], // first name only
    method: o.method,
    city: o.city,
    items: o.items,
    subtotal: o.subtotal,
    delivery: o.delivery,
    total: o.total,
  });
}

export default async ({ req, res, log, error }) => {
  if (req.method !== "POST") return res.json({ error: "Use POST" }, 405);
  let body;
  try {
    body = typeof req.bodyJson === "object" && req.bodyJson ? req.bodyJson : JSON.parse(req.bodyText || req.body || "{}");
  } catch {
    return res.json({ error: "Invalid request" }, 400);
  }

  const client = new Client()
    .setEndpoint(env("APPWRITE_FUNCTION_API_ENDPOINT"))
    .setProject(env("APPWRITE_FUNCTION_PROJECT_ID"))
    .setKey(req.headers["x-appwrite-key"] || env("APPWRITE_API_KEY"));
  const db = new TablesDB(client);
  const DB = env("DATABASE_ID", "shop");

  try {
    if (body.action === "track") return await track(db, DB, body, res);
    if (body.action === "place") return await place(db, DB, body, req, res, log, error);
    return res.json({ error: "Unknown action" }, 400);
  } catch (err) {
    error(`${body.action}: ${err.message}`);
    return res.json({ error: "We couldn't save your order. Please try again or order on WhatsApp." }, 500);
  }
};

