import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { configured, fileUrl, listAll, PRODUCTS, CATEGORIES, Query } from "./appwrite.js";

// Products live in Appwrite (table "products", photos in the "product-images" bucket).
export const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Appwrite row → the shape the storefront uses
export function toProduct(row) {
  // `images` holds the photos' file IDs, the featured one first
  const imageRecords = (row.images || [])
    .map((id, i) => ({ id, url: fileUrl(id), featured: i === 0 }))
    .filter((im) => im.url);
  const images = imageRecords.map((im) => im.url);
  const categoryName = (row.category || "").trim() || "Other";
  return {
    // migrated products keep their old numeric ID, so existing /product/… links still work
    id: `${slugify(row.name) || "product"}-${row.$id}`,
    apiId: row.$id,
    name: row.name,
    description: row.description || "",
    price: Number(row.price) || 0,
    images,
    imageRecords,
    category: slugify(categoryName),
    categoryName,
    // only "in stock or not" is tracked; null = in stock, count unknown
    stock: row.in_stock ? null : 0,
    inStock: !!row.in_stock,
    createdAt: row.$createdAt,
    updatedAt: row.$updatedAt,
  };
}

const countLabel = (n) => `${n} ${n === 1 ? "product" : "products"}`;
const bySort = (a, b) => a.sort - b.sort || a.name.localeCompare(b.name);

// Categories come from the "categories" table: up to 3 levels (e.g. Office Supplies → Office Equipment →
// Staplers). A product names its own (deepest) category; it then also belongs to the levels above it.
// A product whose category isn't in the table gets a top-level category of its own, as before.
function buildCatalog(rawProducts, rows) {
  const nodes = new Map(
    rows.map((r) => [
      r.$id,
      { id: r.$id, name: r.name, parent: r.parent || null, description: r.description || "", image: fileUrl(r.image), imageId: r.image || null, sort: r.sort ?? 999 },
    ]),
  );
  const bySlug = new Map([...nodes.values()].map((n) => [slugify(n.name), n]));
  const pathOf = (n) => {
    const out = [];
    for (let cur = n, guard = 0; cur && guard < 5; guard++, cur = cur.parent ? nodes.get(cur.parent) : null) out.unshift(cur);
    return out;
  };

  const products = rawProducts.map((p) => {
    const node = nodes.get(p.category) || bySlug.get(slugify(p.categoryName));
    if (!node) return { ...p, sub: null, leaf: null, leafName: p.categoryName, path: [p.categoryName] };
    const path = pathOf(node);
    return { ...p, category: path[0].id, sub: path[1]?.id || null, leaf: path[2]?.id || null, leafName: node.name, categoryName: node.name, path: path.map((x) => x.name) };
  });

  const count = (id) => products.filter((p) => p.category === id || p.sub === id || p.leaf === id).length;
  const kids = (id) => [...nodes.values()].filter((n) => n.parent === id).sort(bySort);
  const tops = [...nodes.values()].filter((n) => !n.parent || !nodes.has(n.parent));
  const categories = tops.map((t) => ({
    ...t,
    count: count(t.id),
    subs: kids(t.id).map((s) => ({ ...s, count: count(s.id), children: kids(s.id).map((c) => ({ ...c, count: count(c.id) })) })),
  }));
  // categories products use that aren't in the table yet
  for (const p of products) {
    if (nodes.has(p.category) || categories.some((c) => c.id === p.category)) continue;
    categories.push({ id: p.category, name: p.categoryName, parent: null, description: "", image: null, sort: 999, count: count(p.category), subs: [] });
  }
  // categories that have products come first (they fill the top menu), then the menu order
  categories.sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || a.sort - b.sort || b.count - a.count || a.name.localeCompare(b.name));
  for (const c of categories) c.blurb = c.description || countLabel(c.count);

  // every category at any level, for the admin's pickers: [{ id, name, label: "Office Supplies › Calculators", depth }]
  const options = [];
  for (const c of categories) {
    options.push({ id: c.id, name: c.name, label: c.name, depth: 0 });
    for (const s of c.subs) {
      options.push({ id: s.id, name: s.name, label: `${c.name} › ${s.name}`, depth: 1 });
      for (const k of s.children) options.push({ id: k.id, name: k.name, label: `${c.name} › ${s.name} › ${k.name}`, depth: 2 });
    }
  }
  return { products, categories, categoryOptions: options, categoryRows: [...nodes.values()] };
}

export const LOW_STOCK = 5;
export function stockStatus(product) {
  const n = product.stock;
  if (n == null) return { kind: "in", label: "In stock" };
  if (n <= 0) return { kind: "out", label: "Out of stock" };
  if (n <= LOW_STOCK) return { kind: "low", label: `Only ${n} left` };
  return { kind: "in", label: "In stock" };
}

const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const [state, setState] = useState({ status: "loading", products: [], categoryRows: [], error: null, loadedAt: null });

  const load = useCallback(async (signal) => {
    setState((s) => ({ ...s, status: s.products.length ? "refreshing" : "loading", error: null }));
    try {
      if (!configured) throw new Error("Appwrite isn't configured — set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID");
      const [rows, cats] = await Promise.all([
        listAll(PRODUCTS, [Query.orderDesc("$createdAt")], { signal }),
        // the shop still works (flat categories) if the categories table isn't there
        listAll(CATEGORIES, [], { signal }).catch((err) => (err.name === "AbortError" ? Promise.reject(err) : [])),
      ]);
      setState({ status: "ready", products: rows.map(toProduct), categoryRows: cats, error: null, loadedAt: new Date() });
    } catch (err) {
      if (err.name === "AbortError") return;
      setState((s) => ({ ...s, status: "error", error: err.message || "Could not load products" }));
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const value = useMemo(() => {
    const built = buildCatalog(state.products, state.categoryRows);
    const byId = new Map(built.products.map((p) => [p.id, p]));
    const byName = new Map(built.products.map((p) => [slugify(p.name), p]));
    return {
      ...state,
      ...built,
      loading: state.status === "loading",
      findProduct: (id) => byId.get(id),
      // match on the product's name, ignoring case and punctuation
      findByName: (name) => byName.get(slugify(name)),
      reload: () => load(),
    };
  }, [state, load]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error("useCatalog must be used inside <CatalogProvider>");
  return ctx;
}
