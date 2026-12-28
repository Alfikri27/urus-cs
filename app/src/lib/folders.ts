// Menyatukan folder produk (dari bridge) dengan statistik chat nyata CS Airin.
import type { Category, ProductProfile } from "./types";

export interface FolderStats {
  id: string;
  name: string;
  kind: "product" | "unsupported" | "unknown";
  chats: number | null;
  replies: number | null;
  unanswered: number | null;
  waitingOwner: number | null;
  lastActivityAt: string | null;
}

export interface CsStats {
  generatedAt: string;
  whatsapp: { connected: boolean | null; listenerActive: boolean | null; source: string };
  logSince: string | null;
  repliesUnlabeled: number | null;
  products: FolderStats[];
}

export interface Folder {
  key: string;
  name: string;
  kind: FolderStats["kind"];
  product: ProductProfile | null;
  stats: FolderStats | null;
}

// "Urus Absenku · Landing Page" dan "Urus Absenku" adalah folder yang sama.
const nameKey = (name: string) => name.split("·")[0].toLowerCase().replace(/[^a-z0-9]/g, "");

export function mergeFolders(products: ProductProfile[] | null, stats: CsStats | null): Folder[] {
  const rest = [...(stats?.products || [])];
  const folders: Folder[] = (products || []).map((product) => {
    const index = rest.findIndex(
      (s) => s.kind !== "unknown" && (s.id === product.id || s.id === product.airinId || nameKey(s.name) === nameKey(product.name))
    );
    const match = index === -1 ? null : rest.splice(index, 1)[0];
    return { key: product.id, name: product.name, kind: "product", product, stats: match };
  });
  for (const s of rest) folders.push({ key: s.id, name: s.name, kind: s.kind, product: null, stats: s });
  return folders;
}

export const LAINNYA_CATEGORY_ID = "lainnya";

export interface FolderCategoryTab {
  id: string;
  name: string;
}

const FALLBACK_TABS: FolderCategoryTab[] = [
  { id: "jualan", name: "Jualan" },
  { id: "internal", name: "Internal" },
];

/** Tombol Beranda: Jualan, Internal, kategori tambahan dari data, lalu Lainnya. */
export function folderCategoryTabs(categories: Category[]): FolderCategoryTab[] {
  const nameOf = (id: string, fallback: string) => categories.find((c) => c.id === id)?.name || fallback;
  const extras = categories.filter((c) => c.id !== "jualan" && c.id !== "internal" && c.id !== LAINNYA_CATEGORY_ID);
  return [
    { id: "jualan", name: nameOf("jualan", FALLBACK_TABS[0].name) },
    { id: "internal", name: nameOf("internal", FALLBACK_TABS[1].name) },
    ...extras.map((c) => ({ id: c.id, name: c.name })),
    { id: LAINNYA_CATEGORY_ID, name: "Lainnya" },
  ];
}

function knownCategoryIds(categories: Category[]): Set<string> {
  return new Set(["jualan", "internal", ...categories.map((c) => c.id).filter((id) => id !== LAINNYA_CATEGORY_ID)]);
}

/** Folder aktif satu kategori. Tanpa product atau categoryId tak dikenal masuk Lainnya. */
export function foldersInCategory(active: Folder[], categoryId: string, categories: Category[]): Folder[] {
  const known = knownCategoryIds(categories);
  if (categoryId === LAINNYA_CATEGORY_ID) {
    return active.filter((f) => !f.product || !f.product.categoryId || !known.has(f.product.categoryId));
  }
  return active.filter((f) => f.product?.categoryId === categoryId);
}

/** Default Jualan; jika kosong, kategori pertama yang berisi item. */
export function defaultFolderCategory(tabs: FolderCategoryTab[], counts: Record<string, number>): string {
  if ((counts.jualan || 0) > 0) return "jualan";
  return tabs.find((tab) => (counts[tab.id] || 0) > 0)?.id || "jualan";
}
