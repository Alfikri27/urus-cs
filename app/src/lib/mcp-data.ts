// Definisi tool MCP Urus CS. Sumber data: snapshot tersamar data dashboard (CS Airin di CPU Box).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { McpServerDef } from "./mcp-server";
import type { buildSnapshot } from "../../scripts/mcp-snapshot.mjs";

export type Snapshot = Awaited<ReturnType<typeof buildSnapshot>>;
export type SnapshotLoader = () => Promise<Snapshot | null>;

const loadSnapshotFile: SnapshotLoader = async () => {
  const path = join(process.cwd(), "src", "lib", "mcp-snapshot.json");
  return JSON.parse(await readFile(path, "utf8")) as Snapshot;
};

const NO_SNAPSHOT = "Snapshot data Urus CS belum tersedia di deployment ini.";
const NO_SECTION = "Bagian data ini tidak terbaca saat snapshot dibuat.";

function page<T>(items: T[], args: Record<string, unknown>) {
  const int = (value: unknown, fallback: number) =>
    Number.isInteger(value) ? (value as number) : fallback;
  const limit = Math.min(Math.max(int(args.limit, 20), 1), 100);
  const offset = Math.max(int(args.offset, 0), 0);
  return { total: items.length, limit, offset, items: items.slice(offset, offset + limit) };
}

function countStatus(items: { status: string }[] | null) {
  if (!items) return null;
  const byStatus: Record<string, number> = {};
  for (const item of items) byStatus[item.status] = (byStatus[item.status] || 0) + 1;
  return { total: items.length, byStatus };
}

const noArgs = { type: "object", properties: {}, additionalProperties: false };
const pageArgs = {
  type: "object",
  properties: {
    limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    offset: { type: "integer", minimum: 0, default: 0 },
  },
  additionalProperties: false,
};

export function createUrusCsMcp(load: SnapshotLoader = loadSnapshotFile): McpServerDef {
  const read = async () => {
    try {
      return await load();
    } catch {
      return null;
    }
  };

  const listTool = <T>(pick: (snapshot: Snapshot) => T[] | null) =>
    async (args: Record<string, unknown>) => {
      const snapshot = await read();
      if (!snapshot) return { dataAvailable: false, note: NO_SNAPSHOT };
      const items = pick(snapshot);
      if (!items) return { dataAvailable: false, note: NO_SECTION };
      return { dataAvailable: true, snapshotAt: snapshot.generatedAt, ...page(items, args) };
    };

  return {
    name: "urus-cs",
    version: "1.0.0",
    tokenEnv: "URUS_CS_MCP_TOKEN",
    tools: [
      {
        name: "urus_cs_summary",
        description:
          "Ringkasan Urus CS dari snapshot terakhir: status CS Airin, produk publik/belum didukung, FAQ, bahan belajar, tiket, jumlah chat WhatsApp.",
        inputSchema: noArgs,
        handler: async () => {
          const s = await read();
          if (!s) return { dataAvailable: false, note: NO_SNAPSHOT };
          const sum = (pick: (p: NonNullable<Snapshot["products"]>[number]) => number) =>
            s.products ? s.products.reduce((total, p) => total + pick(p), 0) : null;
          return {
            dataAvailable: true,
            snapshotAt: s.generatedAt,
            note: "Data berasal dari snapshot, bukan kondisi langsung. Nilai null berarti tidak terbaca. Produk internal tidak disertakan.",
            cs: s.cs,
            inbox: s.inbox ?? null,
            accounts: countStatus(s.accounts),
            products: s.products ? s.products.length : null,
            archivedProducts: s.products ? s.products.filter((p) => p.archived === true).length : null,
            categories: s.categories ?? null,
            faqs: sum((p) => p.faqCount),
            airinFaqs: sum((p) => p.airinFaqCount),
            learnedFaqs: sum((p) => p.learnedFaqCount),
            learnedMaterials: sum((p) => p.learnedCount + p.reference.addedCount),
            tickets: countStatus(s.tickets),
          };
        },
      },
      {
        name: "urus_cs_accounts",
        description: "Status WhatsApp CS Airin dari snapshot.",
        inputSchema: pageArgs,
        handler: listTool((s) => s.accounts),
      },
      {
        name: "urus_cs_products",
        description: "Folder produk: kategori, status arsip, FAQ, ukuran referensi, judul bahan belajar, dan angka chat dari snapshot, tanpa isi referensi atau data sensitif.",
        inputSchema: pageArgs,
        handler: listTool((s) => s.products),
      },
      {
        name: "urus_cs_materials",
        description: "Bahan belajar per folder produk: judul, ukuran, dan apakah dipakai CS Airin, tanpa isi.",
        inputSchema: pageArgs,
        handler: listTool((s) =>
          s.products && s.products.flatMap((p) => (p.materials || []).map((m) => ({ folderId: p.id, folder: p.name, ...m })))
        ),
      },
      {
        name: "urus_cs_tickets",
        description: "Tiket eskalasi (pelanggan disamarkan, tanpa isi pesan) dari snapshot.",
        inputSchema: pageArgs,
        handler: listTool((s) => s.tickets),
      },
    ],
  };
}
