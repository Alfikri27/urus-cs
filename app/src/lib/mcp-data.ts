// Definisi tool MCP Urus CS. Sumber data: snapshot tersamar (worker tidak terjangkau dari Vercel).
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

const NO_SNAPSHOT = "Snapshot data worker belum tersedia di deployment ini.";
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
          "Ringkasan Urus CS dari snapshot terakhir: status worker, akun WA, produk, FAQ, koreksi, tiket, langganan.",
        inputSchema: noArgs,
        handler: async () => {
          const s = await read();
          if (!s) return { dataAvailable: false, note: NO_SNAPSHOT };
          const sum = (pick: (p: NonNullable<Snapshot["products"]>[number]) => number) =>
            s.products ? s.products.reduce((total, p) => total + pick(p), 0) : null;
          return {
            dataAvailable: true,
            snapshotAt: s.generatedAt,
            note: "Data berasal dari snapshot, bukan kondisi langsung. Nilai null berarti tidak terbaca.",
            worker: s.worker,
            accounts: countStatus(s.accounts),
            products: s.products ? s.products.length : null,
            faqs: sum((p) => p.faqCount),
            learnedFaqs: sum((p) => p.learnedFaqCount),
            corrections: s.correctionCount,
            tickets: countStatus(s.tickets),
            replyLogs: s.logs,
            subscription: s.subscription,
          };
        },
      },
      {
        name: "urus_cs_accounts",
        description: "Daftar akun WhatsApp (nomor disamarkan) dari snapshot.",
        inputSchema: pageArgs,
        handler: listTool((s) => s.accounts),
      },
      {
        name: "urus_cs_products",
        description: "Daftar produk dan FAQ manual dari snapshot, tanpa prompt atau data sensitif.",
        inputSchema: pageArgs,
        handler: listTool((s) => s.products),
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
