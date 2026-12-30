import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCatalog } from "../catalog.jsx";
import { formatRs } from "../cart.jsx";
import CategoryIcon from "../components/CategoryIcon.jsx";
import { PageHead, AdminIcon, Empty, CatalogNotice, formatDate } from "./ui.jsx";
import ProductForm from "./ProductForm.jsx";
import ImportProducts from "./ImportProducts.jsx";
import { descriptionText } from "../components/RichDescription.jsx";
import { AuthError, productsApi } from "./auth.js";

const sorts = {
  newest: { label: "Newest first", fn: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) },
  name: { label: "Name A–Z", fn: (a, b) => a.name.localeCompare(b.name) },
  priceLow: { label: "Price: low to high", fn: (a, b) => a.price - b.price },
  priceHigh: { label: "Price: high to low", fn: (a, b) => b.price - a.price },
};

function toCsv(rows) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["ID", "Name", "Category", "Price", "In stock", "Description", "Created", "Updated"];
  const lines = rows.map((p) =>
    [p.apiId, p.name, p.categoryName, p.price, p.inStock ? "yes" : "no", p.description, p.createdAt, p.updatedAt].map(cell).join(","),
  );
  return [head.map(cell).join(","), ...lines].join("\n");
}

export default function Products() {
  const { products, categories, categoryOptions, reload } = useCatalog();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // editing: null = closed, "new" = add form, product = edit form
  const [editing, setEditing] = useState(null);
  // confirm: the products waiting for "Delete?" (one, or the bulk selection)
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [progress, setProgress] = useState(0);
  // ticked rows, by product ID
  const [selected, setSelected] = useState(() => new Set());
  const [flash, setFlash] = useState(null);
  const [importing, setImporting] = useState(false);

  const notify = (text, kind = "ok") => {
    setFlash({ text, kind });
    setTimeout(() => setFlash(null), 4000);
  };
  const signedOut = () => navigate("/admin-login?next=/admin/products", { replace: true });

  async function onSaved(msg, kind = "ok") {
    setEditing(null);
    await reload();
    notify(msg, kind);
  }
  // deletes one by one, so a failure never stops the rest
  async function onDelete() {
    setDeleting(true);
    setProgress(0);
    const done = [];
    const failed = [];
    for (const p of confirm) {
      try {
        await productsApi.remove(p.apiId, p.imageRecords.map((im) => im.id));
        done.push(p);
      } catch (err) {
        if (err instanceof AuthError) return signedOut();
        failed.push({ p, message: err.message });
      }
      setProgress((n) => n + 1);
    }
    setSelected((sel) => {
      const next = new Set(sel);
      done.forEach((p) => next.delete(p.apiId));
      return next;
    });
    setConfirm(null);
    setDeleting(false);
    await reload();
    if (!failed.length) notify(done.length === 1 ? `“${done[0].name}” deleted.` : `${done.length} products deleted.`);
    else
      notify(
        `${done.length ? `${done.length} deleted. ` : ""}Couldn't delete ${failed.map((f) => `“${f.p.name}”`).join(", ")}: ${failed[0].message || "unknown error"}`,
        "bad",
      );
  }
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const cat = params.get("cat") || "all";
  const stock = params.get("stock") || "all";

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value === "all") next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter(
        (p) =>
          (cat === "all" || p.category === cat || p.sub === cat || p.leaf === cat) &&
          (stock === "all" || (stock === "in" ? p.inStock : !p.inStock)) &&
          (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)),
      )
      .sort(sorts[sort].fn);
  }, [products, cat, stock, query, sort]);

  // selection only counts rows that match the current filters
  const picked = list.filter((p) => selected.has(p.apiId));
  const allPicked = list.length > 0 && picked.length === list.length;
  const toggle = (id) =>
    setSelected((sel) => {
      const next = new Set(sel);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((sel) => {
      const next = new Set(sel);
      list.forEach((p) => (allPicked ? next.delete(p.apiId) : next.add(p.apiId)));
      return next;
    });

  function exportCsv() {
    const blob = new Blob([toCsv(list)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <PageHead title="Products" sub={`${products.length} products`}>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setImporting(true)}>
          <AdminIcon name="upload" />
          Import CSV
        </button>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={exportCsv} disabled={!list.length}>
          <AdminIcon name="download" />
          Export CSV
        </button>
        <button type="button" className="adm-btn adm-btn--primary" onClick={() => setEditing("new")}>
          <AdminIcon name="plus" />
          Add product
        </button>
      </PageHead>
      <CatalogNotice />
      {flash && (
        <div className={"adm-note " + (flash.kind === "bad" ? "adm-note--bad" : "adm-note--ok")} role="status">
          <AdminIcon name={flash.kind === "bad" ? "alert" : "check"} />
          <span>{flash.text}</span>
        </div>
      )}

      <div className="adm-card">
        <div className="adm-filters">
          <label className="adm-search">
            <AdminIcon name="search" />
            <input type="search" placeholder="Search name or description" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
          </label>
          <select className="adm-select" value={cat} onChange={(e) => setFilter("cat", e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {categoryOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {"   ".repeat(c.depth)}
                {c.name} ({products.filter((p) => p.category === c.id || p.sub === c.id || p.leaf === c.id).length})
              </option>
            ))}
          </select>
          <select className="adm-select" value={stock} onChange={(e) => setFilter("stock", e.target.value)} aria-label="Stock">
            <option value="all">Any stock</option>
            <option value="in">In stock</option>
            <option value="out">Out of stock</option>
          </select>
          <select className="adm-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            {Object.entries(sorts).map(([k, s]) => (
              <option key={k} value={k}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {picked.length > 0 && (
          <div className="adm-bulkbar" role="region" aria-label="Selected products">
            <span>
              <strong>{picked.length}</strong> selected
            </span>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setSelected(new Set())}>
              Clear
            </button>
            <button type="button" className="adm-btn adm-btn--danger" onClick={() => setConfirm(picked)}>
              <AdminIcon name="trash" />
              Delete selected
            </button>
          </div>
        )}

        {list.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th className="adm-check">
                    <input
                      type="checkbox"
                      checked={allPicked}
                      ref={(el) => el && (el.indeterminate = picked.length > 0 && !allPicked)}
                      onChange={toggleAll}
                      aria-label={allPicked ? "Unselect all" : "Select all shown products"}
                    />
                  </th>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="num">Price</th>
                  <th>Stock</th>
                  <th>Updated</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} className={selected.has(p.apiId) ? "is-selected" : ""}>
                    <td className="adm-check">
                      <input type="checkbox" checked={selected.has(p.apiId)} onChange={() => toggle(p.apiId)} aria-label={`Select ${p.name}`} />
                    </td>
                    <td>
                      <div className="adm-prod">
                        <span className={`adm-prod__img art--${p.category}`}>
                          {p.images[0] ? <img src={p.images[0]} alt="" loading="lazy" /> : <CategoryIcon category={p.category} />}
                        </span>
                        <span>
                          <span className="adm-strong">{p.name}</span>
                          {p.images.length > 1 && <span className="adm-prod__count">{p.images.length} images</span>}
                          {p.description && <span className="adm-prod__desc">{descriptionText(p.description)}</span>}
                        </span>
                      </div>
                    </td>
                    <td>{p.categoryName}</td>
                    <td className="num adm-strong">{formatRs(p.price)}</td>
                    <td>
                      <span className={"adm-status " + (p.inStock ? "adm-status--delivered" : "adm-status--out")}>
                        {p.inStock ? "In stock" : "Out of stock"}
                      </span>
                    </td>
                    <td className="adm-muted">{formatDate(p.updatedAt)}</td>
                    <td>
                      <div className="adm-actions">
                        <button type="button" className="adm-iconbtn" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} title="Edit">
                          <AdminIcon name="edit" />
                        </button>
                        <a className="adm-iconbtn" href={`/product/${p.id}`} target="_blank" rel="noreferrer" aria-label={`View ${p.name} in the store`} title="View in store">
                          <AdminIcon name="external" />
                        </a>
                        <button type="button" className="adm-iconbtn adm-iconbtn--bad" onClick={() => setConfirm([p])} aria-label={`Delete ${p.name}`} title="Delete">
                          <AdminIcon name="trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>{products.length ? "No products match these filters." : "No products yet."}</Empty>
        )}
      </div>

      {importing && <ImportProducts products={products} onClose={() => setImporting(false)} onDone={reload} onSignedOut={signedOut} />}

      {editing && (
        <ProductForm
          product={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          onSignedOut={signedOut}
        />
      )}

      {confirm && (
        <div className="adm-panel-wrap" role="alertdialog" aria-modal="true" aria-label="Delete product">
          <button type="button" className="adm-scrim" aria-label="Cancel" onClick={() => !deleting && setConfirm(null)} />
          <div className="adm-confirm">
            <span className="adm-confirm__icon">
              <AdminIcon name="trash" />
            </span>
            <h2>{confirm.length === 1 ? "Delete this product?" : `Delete ${confirm.length} products?`}</h2>
            <p>
              {confirm.length === 1 ? <strong>{confirm[0].name}</strong> : <strong>{confirm.length} products</strong>} and{" "}
              {confirm.length === 1 ? "its" : "their"} photos will be removed from the shop right away. This can&apos;t be undone.
            </p>
            <div className="adm-form__actions">
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setConfirm(null)} disabled={deleting} autoFocus>
                Cancel
              </button>
              <button type="button" className="adm-btn adm-btn--danger" onClick={onDelete} disabled={deleting}>
                {deleting ? (confirm.length > 1 ? `Deleting ${progress} of ${confirm.length}…` : "Deleting…") : confirm.length > 1 ? `Delete ${confirm.length}` : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
