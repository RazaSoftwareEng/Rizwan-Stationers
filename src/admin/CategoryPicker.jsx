import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AdminIcon } from "./ui.jsx";

// Searchable category dropdown for the product form.
// options: [{ id, name, label: "Office Equipment › Staplers…", depth }] (from useCatalog().categoryOptions)
// value / onChange: the category's name, as stored on the product.
export default function CategoryPicker({ value, onChange, options, invalid, disabled }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef(null);
  const search = useRef(null);
  const list = useRef(null);
  const listId = useId();

  const selected = options.find((o) => o.name.toLowerCase() === String(value || "").trim().toLowerCase());

  // search every level; a match keeps its parents visible (greyed) so the tree still reads
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.map((o) => ({ ...o, match: true }));
    const hits = new Set(options.filter((o) => o.label.toLowerCase().includes(q)).map((o) => o.id));
    const keep = new Set(hits);
    for (const o of options) if (hits.has(o.id)) for (const p of options) if (o.label.startsWith(p.label + " ›")) keep.add(p.id);
    return options.filter((o) => keep.has(o.id)).map((o) => ({ ...o, match: hits.has(o.id) }));
  }, [options, query]);
  const pickable = shown.filter((o) => o.match);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.id === selected?.id)));
    requestAnimationFrame(() => search.current?.focus());
    const onDown = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setActive(0), [query]);
  // keep the highlighted row in view
  useEffect(() => {
    list.current?.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function pick(o) {
    onChange(o.name);
    setOpen(false);
  }
  function onKey(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(pickable.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (pickable[active]) pick(pickable[active]);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
    }
  }

  // highlight the searched text
  const mark = (text) => {
    const q = query.trim();
    const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return text;
    return (
      <>
        {text.slice(0, i)}
        <mark>{text.slice(i, i + q.length)}</mark>
        {text.slice(i + q.length)}
      </>
    );
  };

  return (
    <div className={"catpick" + (open ? " is-open" : "")} ref={wrap}>
      <button
        type="button"
        className={"adm-input catpick__btn" + (invalid ? " is-invalid" : "")}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
      >
        {selected ? (
          <span className="catpick__value">
            {selected.depth > 0 && <small>{selected.label.split(" › ").slice(0, -1).join(" › ")} ›</small>}
            <span>{selected.name}</span>
          </span>
        ) : value ? (
          <span className="catpick__value">
            <span>{value}</span>
            <small className="catpick__warn">Not in the category list</small>
          </span>
        ) : (
          <span className="catpick__placeholder">Choose a category</span>
        )}
        <svg className="catpick__chev" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="catpick__pop" onKeyDown={onKey}>
          <label className="catpick__search">
            <AdminIcon name="search" />
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search categories…"
              aria-label="Search categories"
              aria-controls={listId}
              aria-activedescendant={pickable[active] ? `${listId}-${pickable[active].id}` : undefined}
            />
          </label>
          <ul className="catpick__list" role="listbox" id={listId} ref={list}>
            {shown.map((o) => {
              const idx = pickable.indexOf(o);
              const isSel = selected?.id === o.id;
              return (
                <li
                  key={o.id}
                  id={`${listId}-${o.id}`}
                  role="option"
                  aria-selected={isSel}
                  aria-disabled={!o.match}
                  className={
                    "catpick__opt catpick__opt--d" + o.depth + (o.match ? "" : " is-context") + (idx === active && o.match ? " is-active" : "") + (isSel ? " is-selected" : "")
                  }
                  onMouseEnter={() => o.match && setActive(idx)}
                  onClick={() => o.match && pick(o)}
                >
                  <span className="catpick__name">{mark(o.name)}</span>
                  {isSel && <AdminIcon name="check" />}
                </li>
              );
            })}
            {!shown.length && (
              <li className="catpick__empty">
                No category matches “{query.trim()}”.{" "}
                <Link to="/admin/categories" className="adm-link">
                  Add it in Categories
                </Link>
              </li>
            )}
          </ul>
          <div className="catpick__foot">
            <span>↑↓ to move · Enter to choose · Esc to close</span>
            <Link to="/admin/categories" className="adm-link">
              Manage categories
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
