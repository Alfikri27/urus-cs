// Server MCP generik (JSON-RPC 2.0 lewat HTTP): discovery GET dan POST, keduanya ber-Bearer.
import { createHash, timingSafeEqual } from "node:crypto";

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

export interface McpServerDef {
  name: string;
  version: string;
  tokenEnv: string;
  tools: McpTool[];
}

const PROTOCOL_VERSION = "2025-03-26";
const SUPPORTED_VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18"];
const MAX_BATCH = 20;

type RpcId = string | number | null;

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function rpcResult(id: RpcId, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id: RpcId, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

export function handleMcpGet(def: McpServerDef, req: Request): Response {
  if (!isAuthorized(req, process.env[def.tokenEnv])) return unauthorized();
  return reply({
    name: def.name,
    version: def.version,
    transport: "http",
    tools: def.tools.map((tool) => tool.name),
  });
}

function unauthorized(): Response {
  return reply(rpcError(null, -32001, "Unauthorized"), 401);
}

function isAuthorized(req: Request, expected: string | undefined): boolean {
  if (!expected) return false;
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
  if (!match) return false;
  // Bandingkan hash agar panjang selalu sama dan waktu perbandingan konstan.
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(match[1].trim()), digest(expected.trim()));
}

async function handleMessage(def: McpServerDef, message: unknown) {
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return rpcError(null, -32600, "Invalid Request");
  }
  const { jsonrpc, id, method, params } = message as {
    jsonrpc?: unknown;
    id?: RpcId;
    method?: unknown;
    params?: Record<string, unknown>;
  };
  if (jsonrpc !== "2.0" || typeof method !== "string") {
    return rpcError(id ?? null, -32600, "Invalid Request");
  }
  // Notifikasi (tanpa id) tidak dibalas.
  if (id === undefined) return null;

  if (method === "initialize") {
    const requested = String(params?.protocolVersion || "");
    return rpcResult(id, {
      protocolVersion: SUPPORTED_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: def.name, version: def.version },
    });
  }
  if (method === "ping") return rpcResult(id, {});
  if (method === "tools/list") {
    return rpcResult(id, {
      tools: def.tools.map(({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
        annotations: { readOnlyHint: true },
      })),
    });
  }
  if (method === "tools/call") {
    const tool = def.tools.find((item) => item.name === params?.name);
    if (!tool) return rpcError(id, -32602, "Tool tidak dikenal");
    try {
      const args = (params?.arguments || {}) as Record<string, unknown>;
      const data = await tool.handler(args);
      return rpcResult(id, { content: [{ type: "text", text: JSON.stringify(data) }] });
    } catch {
      // Detail galat sengaja tidak diteruskan ke klien.
      return rpcResult(id, {
        isError: true,
        content: [{ type: "text", text: "Tool gagal dijalankan" }],
      });
    }
  }
  return rpcError(id, -32601, "Method tidak dikenal");
}

export async function handleMcpPost(def: McpServerDef, req: Request): Promise<Response> {
  if (!isAuthorized(req, process.env[def.tokenEnv])) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply(rpcError(null, -32700, "Parse error"), 400);
  }

  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > MAX_BATCH) {
      return reply(rpcError(null, -32600, "Invalid Request"), 400);
    }
    const results = (await Promise.all(body.map((item) => handleMessage(def, item)))).filter(Boolean);
    return results.length ? reply(results) : new Response(null, { status: 202 });
  }

  const result = await handleMessage(def, body);
  return result ? reply(result) : new Response(null, { status: 202 });
}
