import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCatalog } from "../catalog.jsx";
import { formatRs } from "../cart.jsx";
import CategoryIcon from "../components/CategoryIcon.jsx";
import { PageHead, Empty, CatalogNotice, AdminIcon } from "./ui.jsx";
import { ApiError, AuthError, categoriesApi, imagesApi } from "./auth.js";
import { compressImage } from "./compressImage.js";

// Categories live in Appwrite (table "categories"), up to 3 levels:
// Office Supplies → Office Equipment → Staplers & Pin Remover & Punch Machine.
// Products pick one of them (any level) in their "Category" field.
export default function Categories() {
  const { products, categories, categoryRows, reload } = useCatalog();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null); // null | { parent } (new) | category row (edit)
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [flash, setFlash] = useState(null);
  const signedOut = () => navigate("/admin-login?next=/admin/categories", { replace: true });

  const notify = (text, kind = "ok") => {
    setFlash({ text, kind });
    setTimeout(() => setFlash(null), 4000);
  };
  const inCat = (id) => products.filter((p) => p.category === id || p.sub === id || p.leaf === id);
  const stats = (id) => {
    const items = inCat(id);
    const inStock = items.filter((p) => p.inStock).length;
    const avg = items.length ? Math.round(items.reduce((n, p) => n + p.price, 0) / items.length) : 0;
    return { count: items.length, inStock, out: items.length - inStock, avg };
  };
  const childrenOf = (id) => categoryRows.filter((r) => r.parent === id);
  const isStored = (id) => categoryRows.some((r) => r.id === id);

  async function onSaved(msg) {
    setEditing(null);
    await reload();
    notify(msg);
  }
  async function onDelete() {
    setDeleting(true);
    try {
      await categoriesApi.remove(confirm.id, confirm.imageId);
      setConfirm(null);
      await reload();
      notify(`“${confirm.name}” deleted.`);
    } catch (err) {
      if (err instanceof AuthError) return signedOut();
      notify(err.message || "Couldn't delete the category.", "bad");
      setConfirm(null);
    } finally {
      setDeleting(false);
    }
  }

  const tools = (c, depth) => (
    <span className="adm-actions">
      {depth < 2 && isStored(c.id) && (
        <button type="button" className="adm-iconbtn" onClick={() => setEditing({ parent: c.id })} aria-label={`Add a category inside ${c.name}`} title="Add inside">
          <AdminIcon name="plus" />
        </button>
      )}
      {isStored(c.id) && (
        <button type="button" className="adm-iconbtn" onClick={() => setEditing(categoryRows.find((r) => r.id === c.id))} aria-label={`Edit ${c.name}`} title="Edit">
          <AdminIcon name="edit" />
        </button>
      )}
      {isStored(c.id) && (
        <button type="button" className="adm-iconbtn adm-iconbtn--bad" onClick={() => setConfirm(categoryRows.find((r) => r.id === c.id))} aria-label={`Delete ${c.name}`} title="Delete">
          <AdminIcon name="trash" />
        </button>
      )}
    </span>
  );

  return (
    <>
      <PageHead title="Categories" sub={`${categoryRows.length} categories · up to 3 levels`}>
        <button type="button" className="adm-btn adm-btn--primary" onClick={() => setEditing({ parent: "" })}>
          <AdminIcon name="plus" />
          Add category
        </button>
      </PageHead>
      <CatalogNotice />
      {flash && (
        <div className={"adm-note " + (flash.kind === "bad" ? "adm-note--bad" : "adm-note--ok")} role="status">
          <AdminIcon name={flash.kind === "bad" ? "alert" : "check"} />
          <span>{flash.text}</span>
        </div>
      )}
      <div className="adm-note">
        <span>
          Main categories show in the store&apos;s top menu, with their sub-categories in the dropdown. A product belongs to the category picked in its
          &ldquo;Category&rdquo; field and to the levels above it.
        </span>
      </div>

      {categories.length ? (
        <div className="adm-catgrid">
          {categories.map((c) => {
            const s = stats(c.id);
            return (
              <article key={c.id} className="adm-cat">
                <div className="adm-cat__top">
                  <span className={`adm-cat__icon art--${c.id}`}>{c.image ? <img src={c.image} alt="" /> : <CategoryIcon category={c.id} />}</span>
                  <div>
                    <h2>{c.name}</h2>
                    <p className="adm-muted">{isStored(c.id) ? `/shop?cat=${c.id}` : "Only used by products — not in the category list yet"}</p>
                  </div>
                  {tools(c, 0)}
                </div>
                {c.description && <p className="adm-cat__desc">{c.description}</p>}
                <dl className="adm-cat__stats">
                  <div>
                    <dt>Products</dt>
                    <dd>{s.count}</dd>
                  </div>
                  <div>
                    <dt>In stock</dt>
                    <dd>{s.inStock}</dd>
                  </div>
                  <div>
                    <dt>Out</dt>
                    <dd className={s.out ? "adm-bad" : ""}>{s.out}</dd>
                  </div>
                  <div>
                    <dt>Avg price</dt>
                    <dd>{formatRs(s.avg)}</dd>
                  </div>
                </dl>
                {c.subs.length > 0 && (
                  <ul className="adm-subtree">
                    {c.subs.map((sub) => (
                      <li key={sub.id}>
                        <div className="adm-subtree__row">
                          <Link to={`/admin/products?cat=${sub.id}`} className="adm-link">
                            {sub.name}
                          </Link>
                          <span className="adm-subtree__count">{stats(sub.id).count}</span>
                          {tools(sub, 1)}
                        </div>
                        {sub.children.length > 0 && (
                          <ul>
                            {sub.children.map((k) => (
                              <li key={k.id} className="adm-subtree__row">
                                <Link to={`/admin/products?cat=${k.id}`} className="adm-link">
                                  {k.name}
                                </Link>
                                <span className="adm-subtree__count">{stats(k.id).count}</span>
                                {tools(k, 2)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="adm-cat__links">
                  <Link to={`/admin/products?cat=${c.id}`} className="adm-link">
                    View products
                  </Link>
                  <a href={`/shop?cat=${c.id}`} className="adm-link" target="_blank" rel="noreferrer">
                    Open in store
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="adm-card">
          <Empty>No categories yet — add one to build the store menu.</Empty>
        </div>
      )}

      {editing && (
        <CategoryForm
          category={editing.id ? editing : null}
          parent={editing.id ? editing.parent || "" : editing.parent}
          rows={categoryRows}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          onSignedOut={signedOut}
        />
      )}

      {confirm && (
        <div className="adm-panel-wrap" role="alertdialog" aria-modal="true" aria-label="Delete category">
          <button type="button" className="adm-scrim" aria-label="Cancel" onClick={() => !deleting && setConfirm(null)} />
          <div className="adm-confirm">
            <span className="adm-confirm__icon">
              <AdminIcon name="trash" />
            </span>
            <h2>Delete this category?</h2>
            {childrenOf(confirm.id).length ? (
              <p>
                <strong>{confirm.name}</strong> still has {childrenOf(confirm.id).length} categories inside it. Delete or move those first.
              </p>
            ) : (
              <p>
                <strong>{confirm.name}</strong> will be removed from the store menu. Its {inCat(confirm.id).length} products are kept — they show under their own
                category name until you move them.
              </p>
            )}
            <div className="adm-form__actions">
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setConfirm(null)} disabled={deleting} autoFocus>
                Cancel
              </button>
              <button type="button" className="adm-btn adm-btn--danger" onClick={onDelete} disabled={deleting || childrenOf(confirm.id).length > 0}>
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Add / edit a category: name, where it sits, description, menu order and an optional image
function CategoryForm({ category, parent, rows, onClose, onSaved, onSignedOut }) {
  const editing = !!category;
  const [form, setForm] = useState({
    name: category?.name || "",
    parent: parent || "",
    description: category?.description || "",
    sort: category ? String(category.sort ?? 100) : "100",
  });
  const [image, setImage] = useState({ id: category?.imageId || null, url: category?.image || null, file: null });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  // a category can sit under a main category or a sub-category (3 levels at most), never under itself
  const depth = (id) => {
    let d = 0;
    for (let cur = rows.find((r) => r.id === id); cur?.parent && d < 5; cur = rows.find((r) => r.id === cur.parent)) d++;
    return d;
  };
  const hasKids = category && rows.some((r) => r.parent === category.id);
  const parents = rows
    .filter((r) => r.id !== category?.id && depth(r.id) < (hasKids ? 1 : 2) && r.parent !== category?.id)
    .map((r) => ({ ...r, label: r.parent ? `${rows.find((x) => x.id === r.parent)?.name || r.parent} › ${r.name}` : r.name }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((errs) => ({ ...errs, [k]: undefined }));
  };

  async function pickImage(e) {
    const original = e.target.files?.[0];
    e.target.value = "";
    if (!original || !original.type.startsWith("image/")) return;
    const file = await compressImage(original, { maxSide: 800 });
    setImage((im) => {
      if (im.file) URL.revokeObjectURL(im.url);
      return { id: im.id, url: URL.createObjectURL(file), file, replaced: true };
    });
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) return setErrors({ name: "Enter a category name." });
    setBusy(true);
    setError("");
    try {
      let imageId = image.id;
      if (image.file) imageId = await imagesApi.upload(image.file);
      else if (image.removed) imageId = null;
      const data = { name: form.name, parent: form.parent, description: form.description.trim(), sort: form.sort, image: imageId || "" };
      if (editing) await categoriesApi.update(category.id, data);
      else await categoriesApi.create(data);
      // the old picture is no longer used
      if (editing && category.imageId && category.imageId !== imageId) await imagesApi.remove(category.imageId).catch(() => {});
      onSaved(editing ? `“${form.name.trim()}” updated.` : `“${form.name.trim()}” added.`);
    } catch (err) {
      setBusy(false);
      if (err instanceof AuthError) return onSignedOut();
      if (err instanceof ApiError) setErrors(err.fields || {});
      setError(err.message || "Couldn't save the category.");
    }
  }

  return (
    <div className="adm-panel-wrap" role="dialog" aria-modal="true" aria-label={editing ? "Edit category" : "Add category"}>
      <button type="button" className="adm-scrim" aria-label="Close" onClick={() => !busy && onClose()} />
      <form className="adm-panel adm-form" onSubmit={onSubmit} noValidate>
        <div className="adm-panel__head">
          <div>
            <h2>{editing ? "Edit category" : "Add category"}</h2>
            <p className="adm-muted">{editing ? `ID ${category.id}` : "Shown in the store menu straight away"}</p>
          </div>
          <button type="button" className="adm-iconbtn" onClick={onClose} aria-label="Close" disabled={busy}>
            <AdminIcon name="close" />
          </button>
        </div>

        {error && (
          <div className="adm-note adm-note--bad" role="alert">
            <AdminIcon name="alert" />
            <span>{error}</span>
          </div>
        )}

        <label className={"adm-field" + (errors.name ? " has-error" : "")}>
          <span>Name</span>
          <input className="adm-input" value={form.name} onChange={set("name")} autoFocus maxLength={100} placeholder="e.g. Calculators" />
          {editing && form.name.trim() !== category.name && (
            <small className="adm-muted">Products using the old name keep it — update them to the new name too.</small>
          )}
          {errors.name && <small className="adm-field__error">{errors.name}</small>}
        </label>

        <label className="adm-field">
          <span>Inside</span>
          <select className="adm-select" value={form.parent} onChange={set("parent")}>
            <option value="">— Main category (top menu) —</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="adm-field">
          <span>Description</span>
          <textarea className="adm-input" rows={4} value={form.description} onChange={set("description")} placeholder="One or two sentences shown on the category page and in the menu." />
        </label>

        <label className="adm-field">
          <span>Menu order</span>
          <input className="adm-input" type="number" min="0" step="10" value={form.sort} onChange={set("sort")} />
          <small className="adm-muted">Lower numbers come first.</small>
        </label>

        <div className="adm-field">
          <span>Image (optional)</span>
          <div className="adm-catimg">
            {image.url ? <img src={image.url} alt="" /> : <span className="adm-muted">No image — the category icon is used</span>}
            <label className="adm-btn adm-btn--ghost">
              <input type="file" accept="image/*" hidden onChange={pickImage} disabled={busy} />
              <AdminIcon name="upload" />
              {image.url ? "Change" : "Upload"}
            </label>
            {image.url && (
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setImage({ id: null, url: null, file: null, removed: true })} disabled={busy}>
                Remove
              </button>
            )}
          </div>
          <small className="adm-muted">Converted to WebP automatically.</small>
        </div>

        <div className="adm-form__actions">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save changes" : "Add category"}
          </button>
        </div>
      </form>
    </div>
  );
}
