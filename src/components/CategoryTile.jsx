import { Link } from "react-router-dom";
import { useCutout } from "../useCutout.js";
import { categoryImages } from "../data/categoryImages.js";
import CategoryIcon from "./CategoryIcon.jsx";

// a colour per category, so the section isn't all one colour
const ACCENTS = ["#2563eb", "#7c3aed", "#db2777", "#0d9488", "#d97706", "#be123c", "#4f46e5", "#0891b2"];
// fixed colours for the main categories (others get one from their name)
const FIXED = {
  "desk-organizers-pen-stand": "#2563eb",
  "table-set-wooden": "#7c3aed",
  "office-equipment": "#db2777",
  "office-table-accessories": "#0d9488",
  calculators: "#d97706",
  "diary-note-book": "#be123c",
  "ballpoint-pen": "#7c3aed",
  "binder-clips": "#2563eb",
  "sticky-notes": "#d97706",
  "bar-code-label-thermal-roll": "#db2777",
  "paper-products": "#7c3aed",
  "paper-cutter-scissors": "#0d9488",
  "magnifying-glass": "#0891b2",
  "stamp-pads-inks": "#be123c",
  "rubber-band": "#4f46e5",
};
export function categoryAccent(id) {
  if (FIXED[id]) return FIXED[id];
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ACCENTS[h % ACCENTS.length];
}

// the picture in the circle, first that exists: the category's own picture (Admin → Categories),
// a fixed photo from data/categoryImages.js, one of its products' photos (white background removed),
// or its illustration
function Picture({ category, products }) {
  const fixed = category.image || categoryImages[category.id];
  const productPhoto = fixed
    ? null
    : products.find((p) => (p.category === category.id || p.sub === category.id || p.leaf === category.id) && p.images[0])?.images[0];
  const cut = useCutout(productPhoto);
  if (fixed) return <img className="ctile__img ctile__img--cover" src={fixed} alt="" loading="lazy" />;
  if (productPhoto) return <img className={"ctile__img" + (cut ? " is-cut" : "")} src={cut || productPhoto} alt="" loading="lazy" />;
  return <CategoryIcon category={category.id} className="cat-icon ctile__icon" />;
}

export default function CategoryTile({ category, products }) {
  return (
    <Link to={`/shop?cat=${category.id}`} className="ctile" style={{ "--accent": categoryAccent(category.id) }}>
      <span className="ctile__circle">
        <Picture category={category} products={products} />
      </span>
      <span className="ctile__name">{category.name}</span>
    </Link>
  );
}
