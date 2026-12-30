// Imports the product range of the given stationers.pk collections into the shop's categories:
//   title  — the product's own name (the first part of the long listing title, tidied)
//   price  — the listed price (the lowest one when there are options; every option and its price
//            is listed in the description)
//   stock  — "out of stock" when every option is sold out there
//   description — written here from a template per category + the product's own title details.
// Their photos and descriptions are NOT copied. Products already in the shop are skipped, so
// prices / stock / photos changed in the admin are never overwritten.
//
//   npm run appwrite:import            add the products
//   npm run appwrite:import -- --dry   only print what would be added
import { TablesDB } from "node-appwrite";
import { DATABASE_ID, makeClient, PRODUCTS } from "./config.mjs";

const SOURCE = "https://stationers.pk";
const dry = process.argv.includes("--dry");

// collection handle → [our category, intro, two general features]
const collections = {
  "desk-organizers-1": ["Desk Organizers & Pen Stand", "keeps pens, papers and desk tools sorted and within easy reach.", ["Keeps the desk neat and clutter-free", "Suits office, school and home desks"]],
  "table-set-wooden": ["Table Set Wooden", "gives an executive desk a polished, professional look.", ["Smart look for executive and reception desks", "A popular corporate gift"]],
  "staplers-pins-punch-machine": ["Staplers & Pin Remover & Punch Machine", "is made for quick, neat stapling, punching and filing of documents.", ["Built for everyday office use", "Neat, professional-looking documents"]],
  "paper-trimmer-paper-shredder": ["Paper Trimmer & Paper Shredder", "makes straight cuts and secure document disposal easy.", ["Clean, accurate results", "For offices, print shops and homes"]],
  "cash-counting-machine": ["Cash Counting Machine", "counts notes quickly and accurately at the counter.", ["Saves time at busy counters", "Accurate counting you can rely on"]],
  "thumb-pin-push-pin-1": ["Notice Board & Pins", "keeps notices, schedules and reminders where everyone can see them.", ["For offices, classrooms and homes", "Easy to use every day"]],
  "card-holder-and-cover": ["Visiting Card Holders & Card Cover & Name Plate", "keeps visiting cards and ID cards neat and presentable.", ["Professional first impression", "For offices, staff and events"]],
  "all-country-flag": ["Flags", "is ideal for desks, meeting rooms, events and national days.", ["Bright, lasting colours", "For offices, schools and events"]],
  "color-paper-1": ["Colour Paper", "is great for printing, notices, school projects and craft work.", ["Bright, even colours", "For printing, projects and crafts"]],
  "photo-paper-2": ["Photo Paper", "gives sharp, vivid photo prints at home, in the office or the studio.", ["Sharp, vivid prints", "For inkjet printers"]],
  "letter-opener-1": ["Envelopes", "is right for letters, documents, invoices and invitations.", ["Neat and professional", "For office post and documents"]],
  "calculators-1": ["Calculators", "makes everyday sums quick and accurate for shops, offices and students.", ["Clear, easy-to-read display", "Comfortable keys"]],
  "office-diary": ["Diary & Note Book", "is ideal for meetings, planning and everyday notes.", ["Good-quality pages", "For office, school and personal use"]],
  "ball-pens": ["Ballpoint Pen", "writes smoothly for everyday office and school work.", ["Smooth, even ink flow", "Comfortable to write with"]],
  "binder-clips-1": ["Binder Clips", "holds papers, files and bundles firmly together.", ["Strong grip", "Reusable"]],
  "sticky-notes-1": ["Sticky Notes", "is perfect for reminders, bookmarks and quick messages.", ["Sticks and re-sticks cleanly", "Bright, easy-to-spot colours"]],
  "bar-code-label-thermal-roll": ["Bar Code Label & Thermal Roll", "is made for POS, billing and label printers.", ["Sharp, clear printing", "Smooth feeding in the printer"]],
  "paper-cutter-1": ["Paper Cutter & Scissors", "cuts paper, card and packaging cleanly.", ["Sharp, clean cuts", "Comfortable to hold"]],
  "magnifying-glass-1": ["Magnifying Glass", "makes fine print and small details easy to read.", ["Clear, sharp view", "Handy for reading and detail work"]],
  "stamp-pads-inks-1": ["Stamp Pads & Inks", "gives clear, even stamp impressions.", ["Even ink coverage", "For offices, banks and schools"]],
  "rubber-band-1": ["Rubber Band", "bundles papers, notes and everyday items quickly.", ["Strong and stretchy", "Handy for office and home"]],
};

// already in the shop, added by hand with photos ("Metal Mesh Desk Organizer Set | 3, 4 & 8 …")
const SKIP = new Set([8393885221177]);

const tidy = (s) => String(s || "").replace(/\s+/g, " ").replace(/\s*[–—]\s*/g, " — ").trim();
const rs = (n) => "Rs " + Math.round(n).toLocaleString("en-PK");

// "Karce KC-888 Pocket Calculator | 8 Digit … | Compact …" → name + the remaining parts as features
function splitTitle(title) {
  const parts = tidy(title)
    .split(/\s*\|\s*/)
    .map((p) => p.replace(/^[-–—,\s]+|[-–—,\s]+$/g, ""))
    .filter(Boolean);
  let name = parts.shift() || "Product";
  // a very short first part reads better with the next one, e.g. "Book End — Small & Large"
  if (name.length < 18 && parts.length) name = `${name} — ${parts.shift()}`;
  return { name: name.slice(0, 200), extras: parts };
}

function describe(p, [category, intro, general]) {
  const { name, extras } = splitTitle(p.title);
  const opts = p.variants.length > 1 ? p.variants : [];
  const prices = p.variants.map((v) => Number(v.price)).filter((n) => n > 0);
  const lines = [`This ${name.replace(/ — .*/, "")} ${intro}`];
  if (opts.length) lines.push("", `Available in ${opts.length} options — choose the one you need below, then tell us your choice when you order (or on WhatsApp). The price shown is for the lowest-priced option.`);
  lines.push("", "## Features");
  for (const e of [...extras, ...general].slice(0, 6)) lines.push(`- ${e}`);
  if (opts.length) {
    lines.push("", "## Options & prices");
    for (const v of opts) lines.push(`- ${tidy(v.title)} — **${rs(Number(v.price))}**${v.available ? "" : " (out of stock)"}`);
  }
  lines.push("", "## Specifications", `Category: ${category}`);
  // option name as "Size", "Colour"… (the source sometimes has "SIze", "COLOR")
  const optName = p.options[0]?.name && p.options[0].name !== "Title" ? tidy(p.options[0].name).toLowerCase().replace(/^./, (c) => c.toUpperCase()) : "Options";
  if (opts.length) lines.push(`${optName}: ${opts.map((v) => tidy(v.title)).join(", ")}`);
  if (prices.length > 1 && Math.min(...prices) !== Math.max(...prices)) lines.push(`Price range: ${rs(Math.min(...prices))} – ${rs(Math.max(...prices))}`);
  return { name, description: lines.join("\n") };
}

async function fetchCollection(handle) {
  const res = await fetch(`${SOURCE}/collections/${handle}/products.json?limit=250`, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } });
  if (!res.ok) throw new Error(`${handle}: HTTP ${res.status}`);
  return (await res.json()).products || [];
}

const db = dry ? null : new TablesDB(makeClient());
let added = 0;
let kept = 0;
const seen = new Set();
const all = [];
for (const [handle, meta] of Object.entries(collections)) {
  for (const p of await fetchCollection(handle)) all.push([p, meta]);
}
// two different products with the same short name get their next title part added
const nameCount = new Map();
for (const [p] of all) {
  const n = splitTitle(p.title).name.toLowerCase();
  nameCount.set(n, (nameCount.get(n) || 0) + 1);
}
let lastCategory = "";
for (const [p, meta] of all) {
  if (meta[0] !== lastCategory) console.log(`\n${(lastCategory = meta[0])}`);
  {
    if (seen.has(p.id) || SKIP.has(p.id)) continue;
    seen.add(p.id);
    let { name, description } = describe(p, meta);
    const { extras } = splitTitle(p.title);
    if (nameCount.get(name.toLowerCase()) > 1 && extras[0]) name = `${name} — ${extras[0]}`.slice(0, 200);
    const prices = p.variants.map((v) => Number(v.price)).filter((n) => n > 0);
    const row = {
      name,
      category: meta[0],
      price: prices.length ? Math.min(...prices) : 0,
      in_stock: p.variants.some((v) => v.available),
      description,
      images: [],
    };
    if (dry) {
      console.log(`  ${row.in_stock ? " " : "x"} ${rs(row.price).padStart(10)}  ${name}${p.variants.length > 1 ? `  (${p.variants.length} options)` : ""}`);
      continue;
    }
    try {
      await db.createRow({ databaseId: DATABASE_ID, tableId: PRODUCTS, rowId: `sp${p.id}`.slice(0, 36), data: row });
      added++;
    } catch (err) {
      if (err.code !== 409) throw new Error(`${name}: ${err.message}`);
      kept++;
    }
  }
}
console.log(dry ? `\n(dry run — nothing saved; ${seen.size} products)` : `\nDone: ${added} added, ${kept} already in the shop (left unchanged).`);
process.exit(0);
