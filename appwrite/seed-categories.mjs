// Adds the shop's category tree (up to 3 levels) with short descriptions.
// Safe to re-run: existing categories are updated; only the ones listed in `removed` are deleted.
//
//   npm run appwrite:categories
import { TablesDB } from "node-appwrite";
import { CATEGORIES, DATABASE_ID, makeClient } from "./config.mjs";

// Appwrite IDs are at most 36 characters (same rule as the admin's Categories page)
const slug = (s) =>
  String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36).replace(/-+$/, "");


// main categories (top menu) → sub-categories → one level deeper. [name, description, children?]
const tree = [
  ["Desk Organizers & Pen Stand", "Metal mesh, wooden and plastic organisers and pen stands that keep pens, notes and tools sorted and within reach."],
  ["Table Set Wooden", "Elegant wooden desk sets for executives and reception counters — pen holders, card stands and memo trays in one matching set."],
  [
    "Office Equipment",
    "Reliable machines for daily office work — stapling, punching, trimming, shredding and counting cash.",
    [
      ["Staplers & Pin Remover & Punch Machine", "Staplers for light and heavy use, pin removers and paper punch machines for neat, filed documents."],
      ["Paper Trimmer & Paper Shredder", "Clean, straight cuts with paper trimmers, and secure disposal of documents with paper shredders."],
      ["Cash Counting Machine", "Fast, accurate note counting machines for shops, offices and cash counters."],
    ],
  ],
  [
    "Office Table Accessories",
    "The finishing touches for an organised, professional office — boards, card holders, name plates and flags.",
    [
      ["Notice Board & Pins", "Cork and soft boards with push pins for notices, schedules and reminders."],
      ["Visiting Card Holders & Card Cover & Name Plate", "Card holders for desks and pockets, card covers and name plates for a professional first impression."],
      ["Flags", "Table and desk flags for offices, events and meeting rooms."],
    ],
  ],
  ["Calculators", "Basic, desktop and scientific calculators for shops, offices and students."],
  ["Diary & Note Book", "Diaries, planners and notebooks for meetings, daily notes and record keeping."],
  ["Ballpoint Pen", "Everyday and premium ballpoint pens — smooth writing in blue, black and red, singly or in office packs."],
  ["Binder Clips", "Strong binder clips in every size to hold papers, files and bundles firmly together."],
  ["Sticky Notes", "Self-stick notes and flags in bright colours for reminders, bookmarks and quick messages."],
  ["Bar Code Label & Thermal Roll", "Barcode labels and thermal paper rolls for POS printers, billing machines and label printers."],
  [
    "Paper Products",
    "Paper for every job — coloured paper for crafts and printing, photo paper and envelopes.",
    [
      ["Colour Paper", "Bright coloured sheets for printing, school projects, crafts and notices."],
      ["Photo Paper", "Glossy and matte photo paper for sharp, vivid prints at home or in the office."],
      ["Envelopes", "Envelopes in standard and large sizes for letters, documents and invitations."],
    ],
  ],
  ["Paper Cutter & Scissors", "Paper cutters, cutter blades and scissors for office, school and craft work."],
  ["Magnifying Glass", "Clear magnifying glasses for reading fine print, documents and detailed work."],
  ["Stamp Pads & Inks", "Stamp pads and refill inks in blue, black, red and violet for clear, even impressions."],
  ["Rubber Band", "Strong, stretchy rubber bands for bundling papers, notes and everyday items."],
];

// categories that were removed from the tree
const removed = ["office-supplies"];

const db = new TablesDB(makeClient());
let n = 0;
async function put(name, description, parent, sort) {
  const id = slug(name);
  await db.upsertRow({ databaseId: DATABASE_ID, tableId: CATEGORIES, rowId: id, data: { name, description, parent, sort } });
  n++;
  console.log(`  + ${name}`);
  return id;
}
for (const [i, [name, desc, subs = []]] of tree.entries()) {
  const top = await put(name, desc, "", i * 10);
  for (const [j, [sName, sDesc, kids = []]] of subs.entries()) {
    const sub = await put(sName, sDesc, top, j * 10);
    for (const [k, [kName, kDesc]] of kids.entries()) await put(kName, kDesc, sub, k * 10);
  }
}
for (const id of removed) {
  await db.deleteRow({ databaseId: DATABASE_ID, tableId: CATEGORIES, rowId: id }).then(
    () => console.log(`  - ${id} (removed)`),
    (err) => err.code !== 404 && console.warn(`  ! ${id}: ${err.message}`),
  );
}
console.log(`\nDone: ${n} categories.`);
process.exit(0);
