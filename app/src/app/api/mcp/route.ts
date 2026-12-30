import { createUrusCsMcp } from "@/lib/mcp-data";
import { handleMcpGet, handleMcpPost } from "@/lib/mcp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const server = createUrusCsMcp();

export function GET(req: Request) {
  return handleMcpGet(server, req);
}

export function POST(req: Request) {
  return handleMcpPost(server, req);
}
