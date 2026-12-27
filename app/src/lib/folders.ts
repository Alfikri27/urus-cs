// Menyatukan folder produk (dari bridge) dengan statistik chat nyata CS Airin.
import type { ProductProfile } from "./types";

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
