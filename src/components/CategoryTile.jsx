import { Link } from "react-router-dom";
import { useCutout } from "../useCutout.js";
import { categoryImages } from "../data/categoryImages.js";
import CategoryIcon from "./CategoryIcon.jsx";

// A product photo with its white backdrop removed (plain photo until the cut-out is ready)
function CutImg({ src, className }) {
  const cut = useCutout(src);
  return <img src={cut || src} alt="" loading="lazy" className={className + (cut ? " is-cut" : "")} />;
}

// a soft colour per category, so a page of icons isn't all one colour
const ACCENTS = ["#1c3363", "#9a6f28", "#8c1d31", "#1f6f6b", "#3d5a8c", "#6b3f87", "#2f7a3e", "#b4532a"];
export function categoryAccent(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ACCENTS[h % ACCENTS.length];
}

// Home-page category tile, the first that exists:
//   the category's own picture (uploaded in Admin → Categories), a fixed photo from data/categoryImages.js,
//   a fan of up to three of its products' photos, or its illustrated icon.
export default function CategoryTile({ category, products }) {
  const fixed = category.image || categoryImages[category.id];
  const photos = fixed
    ? []
    : [
        ...new Set(
          products.filter((p) => (p.category === category.id || p.sub === category.id || p.leaf === category.id) && p.images[0]).map((p) => p.images[0]),
        ),
      ].slice(0, 3);
  // middle photo in front, the others behind it to the left and right
  const order = photos.length === 3 ? [photos[1], photos[0], photos[2]] : photos;

  return (
    <Link to={`/shop?cat=${category.id}`} className="tile">
      <span className={`tile__pic art--${category.id}` + (fixed ? " tile__pic--photo" : photos.length ? ` tile__pic--fan tile__pic--n${photos.length}` : "")}>
        {fixed ? (
          <img src={fixed} alt="" loading="lazy" />
        ) : photos.length ? (
          order.map((src, i) => <CutImg key={src} src={src} className={`tile__item tile__item--${photos.length === 1 ? "solo" : ["left", "front", "right"][photos.length === 2 ? i * 2 : i]}`} />)
        ) : (
          <span className="tile__art" style={{ "--accent": categoryAccent(category.id) }}>
            <CategoryIcon category={category.id} />
          </span>
        )}
      </span>
      <span className="tile__name">{category.name}</span>
    </Link>
  );
}
