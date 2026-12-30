const paths = {
  "fine-writing": (
    <>
      <path d="M12 2.5l5 7-5 12-5-12 5-7z" />
      <path d="M12 9.5v5" />
      <circle cx="12" cy="9.5" r="1" />
    </>
  ),
  organisers: (
    <>
      <rect x="4" y="11" width="16" height="9" rx="2" />
      <path d="M8 11V4M11 11V6M15 11l2-6" />
      <path d="M10 11v9M14 11v9" />
    </>
  ),
  paper: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </>
  ),
  school: (
    <>
      <path d="M16.5 3.5l4 4L8 20H4v-4L16.5 3.5z" />
      <path d="M14 6l4 4" />
    </>
  ),
};

// the shop's categories (ids = name slugs, max 36 characters — see src/admin/auth.js categoryId)
const stapler = (
  <>
    <path d="M3 17.5h18V20H3z" />
    <path d="M4.5 17.5l1-5h11.5l3 2.2v2.8" />
    <path d="M6.5 12.5V10h9.5l1 2.5" />
  </>
);
Object.assign(paths, {
  "desk-organizers-pen-stand": (
    <>
      <path d="M5 11h8v9H5z" />
      <path d="M13 14h6v6h-6" />
      <path d="M7.5 11V5M10 11V3.5M11.5 11l2.5-6" />
      <path d="M15 14v-2.5M17 14v-3.5" />
    </>
  ),
  "table-set-wooden": (
    <>
      <rect x="3" y="16" width="18" height="4" rx="1" />
      <path d="M5.5 16v-5h4.5v5M13.5 16v-3h5.5v3" />
      <path d="M7 11V5.5M8.5 11l1.8-4.5" />
    </>
  ),
  "office-equipment": stapler,
  "staplers-pin-remover-punch-machine": stapler,
  "paper-trimmer-paper-shredder": (
    <>
      <rect x="4" y="4" width="16" height="9" rx="1.5" />
      <path d="M4 9h16" />
      <path d="M7 13v7M10 13v5M13 13v7M16 13v5" />
    </>
  ),
  "cash-counting-machine": (
    <>
      <rect x="3" y="9" width="18" height="10" rx="2" />
      <path d="M7 9V5h10v4" />
      <rect x="6" y="12" width="7" height="3" rx=".5" />
      <circle cx="17" cy="13.5" r="1.2" />
    </>
  ),
  "office-table-accessories": (
    <>
      <path d="M3 18l3-8h12l3 8z" />
      <path d="M8.5 14h7" />
    </>
  ),
  "notice-board-pins": (
    <>
      <rect x="3" y="4" width="18" height="14" rx="1.5" />
      <path d="M8 18l-2 3M16 18l2 3" />
      <circle cx="8" cy="9" r="1" />
      <circle cx="15.5" cy="10.5" r="1" />
      <path d="M7 13.5h5" />
    </>
  ),
  "visiting-card-holders-card-cover-nam": (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="8" cy="11" r="2" />
      <path d="M5.5 15.5c.8-1.4 4.2-1.4 5 0M13 10h5M13 13h3.5" />
    </>
  ),
  flags: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4.5h11l-2.5 3.5L17 11.5H6" />
      <path d="M3.5 21h5" />
    </>
  ),
  calculators: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <rect x="8" y="6" width="8" height="3.5" rx=".5" />
      <path d="M8.5 13h.5M11.75 13h.5M15 13h.5M8.5 16h.5M11.75 16h.5M15 16h.5M8.5 18.5h.5M11.75 18.5h3.75" />
    </>
  ),
  "diary-note-book": (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M8.5 3v18" />
      <path d="M11.5 8h4.5M11.5 11h3.5" />
      <path d="M19 7h1.5M19 11h1.5M19 15h1.5" />
    </>
  ),
  "ballpoint-pen": (
    <>
      <path d="M15.5 3.5l5 5L9 20l-5.5 1 1-5.5z" />
      <path d="M13.5 5.5l5 5" />
      <path d="M4.5 15.5l4 4" />
    </>
  ),
  "binder-clips": (
    <>
      <path d="M4 12h16l-2 8H6z" />
      <path d="M8.5 12V6.5a2.5 2.5 0 0 1 5 0M15.5 12V6.5a2.5 2.5 0 0 0-5 0" />
    </>
  ),
  "sticky-notes": (
    <>
      <path d="M4 4h16v11l-5 5H4z" />
      <path d="M20 15h-5v5" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  "bar-code-label-thermal-roll": (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M6.5 8v8M9 8v8M11 8v6M13.5 8v8M16 8v6M17.5 8v8" />
    </>
  ),
  "paper-products": (
    <>
      <path d="M8 3h8l4 4v12H8z" />
      <path d="M16 3v4h4" />
      <path d="M5 6v15h12" />
    </>
  ),
  "colour-paper": (
    <>
      <rect x="7" y="3" width="13" height="15" rx="1" />
      <path d="M4.5 6.5V20a1 1 0 0 0 1 1H17" />
      <path d="M10 8h7M10 11h7M10 14h4" />
    </>
  ),
  "photo-paper": (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <circle cx="8.5" cy="10" r="1.6" />
      <path d="M3.5 17.5l5-5 4 4 3-3 5 5" />
    </>
  ),
  envelopes: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <path d="M3.5 7l8.5 6 8.5-6" />
    </>
  ),
  "paper-cutter-scissors": (
    <>
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
      <path d="M8.5 16L19 4M15.5 16L5 4" />
    </>
  ),
  "magnifying-glass": (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5L20 20" />
      <path d="M7.5 8.5a3 3 0 0 1 2-2" />
    </>
  ),
  "stamp-pads-inks": (
    <>
      <path d="M10 3h4v5l2.5 3h-9L10 8z" />
      <rect x="5" y="11" width="14" height="4" rx="1" />
      <path d="M5 19h14" />
    </>
  ),
  "rubber-band": (
    <>
      <ellipse cx="12" cy="12" rx="8.5" ry="5.5" />
      <ellipse cx="12" cy="12" rx="5.5" ry="3" />
    </>
  ),
});

// any other category: a simple price tag
const fallback = (
  <>
    <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.8 7.8a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.8-7.8a1 1 0 0 1-.3-.7z" />
    <circle cx="8" cy="8" r="1.4" />
  </>
);

export default function CategoryIcon({ category, className = "cat-icon" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[category] || fallback}
    </svg>
  );
}
