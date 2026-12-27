// Membaca isi link pemilik menjadi teks polos. Bila tidak terbaca, bilang apa adanya.
import { bridgeFetch } from "./bridge";
import { FetchRejected, safeFetch, type SafeFetchResult } from "./safe-fetch";
import { isSecretPath, scrubSecrets } from "./scrub";

export const MAX_SOURCE_CHARS = 20_000;

export type SourceResult =
  | { ok: true; url: string; title: string; text: string; partial: boolean; note: string }
  | { ok: false; url: string; reason: string };

type Fetcher = (url: string, options?: { accept?: string; blockedHosts?: string[] }) => Promise<SafeFetchResult>;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const num = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return Number.isInteger(num) && num > 0 && num <= 0x10ffff ? String.fromCodePoint(num) : whole;
  });
}

export function htmlToText(html: string): { title: string; description: string; body: string } {
  const title = decodeEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").replace(/\s+/g, " ").trim();
  let description = "";
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (!/(name|property)\s*=\s*["'](og:)?description["']/i.test(tag)) continue;
    const content = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    description = decodeEntities(content?.[1] ?? content?.[2] ?? "").trim();
    if (description) break;
  }
  const body = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|head|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|div|li|tr|h[1-6]|section|article|header|footer)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n\s*/g, "\n")
    .trim();
  return { title, description, body };
}

function blockedHosts(): string[] {
  const hosts: string[] = [];
  for (const raw of [process.env.WA_CS_BRIDGE_URL || "https://wa-cs-9m4x.sabaksentral.com"]) {
    try {
      hosts.push(new URL(raw).hostname.toLowerCase());
    } catch {
      // abaikan nilai env yang rusak
    }
  }
  return hosts;
}

function statusReason(status: number): string {
  if (status === 401 || status === 403) return `Situs menolak akses (HTTP ${status}); kemungkinan perlu login atau privat.`;
  if (status === 404) return "Halaman tidak ditemukan atau privat (HTTP 404).";
  if (status === 429) return "Situs membatasi permintaan (HTTP 429). Coba lagi nanti.";
  return `Situs membalas HTTP ${status}.`;
}

const SOCIAL = /(^|\.)(instagram|facebook|fb|tiktok|x|twitter|threads|linkedin)\.(com|net|watch)$/i;

// Jawaban bridge CS Airin (gh CLI di komputer CS, hanya GET).
export type RepoReader = (query: { owner: string; repo: string; file: string; ref: string }) => Promise<Record<string, unknown>>;

const bridgeRepo: RepoReader = async (query) => {
  const res = await bridgeFetch(`/api/dashboard/github?${new URLSearchParams(query)}`, {}, 25_000);
  if (res.status !== 200) throw new Error("bridge github tidak tersedia");
  return res.data;
};

// Repo milik pemilik. null = bukan urusan akses pemilik / tidak tersedia, pakai jalur publik.
async function readOwnGithub(
  link: string,
  query: Parameters<RepoReader>[0],
  reader: RepoReader
): Promise<{ result: SourceResult | null; unavailable: boolean }> {
  let data: Record<string, unknown>;
  try {
    data = await reader(query);
  } catch {
    return { result: null, unavailable: true };
  }
  if (data.ok === true && typeof data.text === "string") {
    const files = Array.isArray(data.files) ? data.files.map(String) : [];
    const note = [
      data.private ? "Repo privat milik Anda berhasil dibaca (hanya-baca, lewat komputer CS)." : "Repo milik Anda dibaca (hanya-baca, lewat komputer CS).",
      files.length ? `Berkas: ${files.join(", ")}.` : "",
      data.partial ? "Batas ukuran: hanya sebagian isi repo yang dibaca." : "",
    ]
      .filter(Boolean)
      .join(" ");
    return {
      unavailable: false,
      result: {
        ok: true,
        url: link,
        title: `GitHub ${String(data.repo || `${query.owner}/${query.repo}`)}`,
        text: scrubSecrets(data.text).slice(0, MAX_SOURCE_CHARS),
        partial: data.partial === true,
        note,
      },
    };
  }
  const code = String(data.code || "");
  if (!["not_found", "forbidden", "empty", "blocked"].includes(code)) {
    return { result: null, unavailable: code !== "not_owned" };
  }
  const similar = Array.isArray(data.suggestions) ? data.suggestions.map((s) => `https://github.com/${String(s)}`) : [];
  const hint = similar.length ? ` Repo Anda yang namanya mirip (belum saya baca): ${similar.join(" , ")} . Kirim linknya bila itu yang dimaksud.` : "";
  return { unavailable: false, result: { ok: false, url: link, reason: `${String(data.error || "Repo tidak bisa dibaca.")}${hint}` } };
}

async function readGithub(url: URL, fetcher: Fetcher, reader: RepoReader): Promise<SourceResult | null> {
  const [owner, repo, kind, ref, ...rest] = url.pathname.split("/").filter(Boolean);
  if (!owner || !repo) return null;
  const name = repo.replace(/\.git$/, "");
  const link = url.toString();
  if (kind && kind !== "blob" && kind !== "tree") return null; // issues, wiki, dsb.: baca sebagai halaman biasa

  const file = kind === "blob" ? rest.join("/") : "";
  if (file && isSecretPath(file)) return { ok: false, url: link, reason: "Berkas rahasia/kunci tidak boleh dibaca." };
  const own = await readOwnGithub(link, { owner, repo: name, file, ref: kind ? ref || "" : "" }, reader);
  if (own.result) return own.result;
  const noAccess = own.unavailable ? " Akses repo privat lewat komputer CS sedang tidak tersedia." : "";

  if (kind === "blob" && ref && rest.length) {
    const raw = await fetcher(`https://raw.githubusercontent.com/${owner}/${name}/${ref}/${rest.join("/")}`, {
      accept: "text/plain",
    });
    if (raw.status !== 200) return { ok: false, url: link, reason: `Berkas GitHub tidak ditemukan atau repo privat.${noAccess}` };
    return { ok: true, url: link, title: `${owner}/${name}: ${rest.at(-1)}`, text: scrubSecrets(raw.text).slice(0, MAX_SOURCE_CHARS), partial: raw.text.length > MAX_SOURCE_CHARS, note: "" };
  }
  if (kind) return null;

  const api = `https://api.github.com/repos/${owner}/${name}`;
  const info = await fetcher(api, { accept: "application/vnd.github+json" });
  if (info.status !== 200) {
    return {
      ok: false,
      url: link,
      reason: info.status === 404 ? `Repo GitHub tidak ditemukan atau privat (bukan repo publik).${noAccess}` : statusReason(info.status),
    };
  }
  let meta: { private?: boolean; description?: string | null } = {};
  try {
    meta = JSON.parse(info.text);
  } catch {
    return { ok: false, url: link, reason: "Jawaban GitHub tidak bisa dibaca." };
  }
  if (meta.private) return { ok: false, url: link, reason: "Repo GitHub privat tidak dibaca." };
  const readme = await fetcher(`${api}/readme`, { accept: "application/vnd.github.raw+json" });
  const body = readme.status === 200 ? readme.text : "";
  if (!body && !meta.description) return { ok: false, url: link, reason: "Repo publik ini tidak punya README atau deskripsi." };
  const text = [meta.description ? `Deskripsi: ${meta.description}` : "", body].filter(Boolean).join("\n\n");
  return {
    ok: true,
    url: link,
    title: `GitHub ${owner}/${name}`,
    text: scrubSecrets(text).slice(0, MAX_SOURCE_CHARS),
    partial: !body || text.length > MAX_SOURCE_CHARS,
    note: body ? "Hanya README dan deskripsi repo yang dibaca." : "README tidak ada; hanya deskripsi repo.",
  };
}

export async function readSource(link: string, fetcher: Fetcher = safeFetch, repoReader: RepoReader = bridgeRepo): Promise<SourceResult> {
  const guarded: Fetcher = (target, options) => fetcher(target, { ...options, blockedHosts: blockedHosts() });
  try {
    const url = new URL(link);
    if (url.hostname.toLowerCase().replace(/^www\./, "") === "github.com") {
      const result = await readGithub(url, guarded, repoReader);
      if (result) return result;
    }

    const res = await guarded(link);
    if (res.status !== 200) return { ok: false, url: link, reason: statusReason(res.status) };
    if (/\/(accounts\/)?(log-?in|sign-?in|authwall|checkpoint)(\/|$|\?)/i.test(new URL(res.finalUrl).pathname)) {
      return { ok: false, url: link, reason: "Situs mengalihkan ke halaman login; isinya privat/terkunci." };
    }
    if (res.contentType && !/^(text\/|application\/(json|xhtml\+xml|xml))/.test(res.contentType)) {
      return { ok: false, url: link, reason: `Jenis berkas tidak bisa dibaca (${res.contentType.split(";")[0]}).` };
    }

    const isHtml = res.contentType.includes("html") || /^\s*<(!doctype|html)/i.test(res.text);
    const page = isHtml ? htmlToText(res.text) : { title: "", description: "", body: res.text.trim() };
    const social = SOCIAL.test(new URL(res.finalUrl).hostname);
    const thin = page.body.length < 200;

    if (social || (isHtml && thin)) {
      // Media sosial & halaman yang butuh JavaScript: hanya deskripsi publik yang bisa dipercaya.
      if (page.description.length < 30) {
        return {
          ok: false,
          url: link,
          reason: social
            ? "Media sosial ini tidak menampilkan isinya tanpa login. Salin teks/caption-nya ke chat."
            : "Halaman tidak berisi teks yang terbaca (mungkin butuh JavaScript atau login). Salin teksnya ke chat.",
        };
      }
      return {
        ok: true,
        url: link,
        title: page.title,
        text: `${page.title}\n${page.description}`.trim(),
        partial: true,
        note: "Hanya judul dan deskripsi publik yang terbaca, bukan seluruh isi.",
      };
    }
    if (!page.body) return { ok: false, url: link, reason: "Halaman kosong." };

    const text = [page.description, page.body].filter(Boolean).join("\n\n");
    const partial = res.truncated || text.length > MAX_SOURCE_CHARS;
    return { ok: true, url: link, title: page.title, text: text.slice(0, MAX_SOURCE_CHARS), partial, note: partial ? "Halaman panjang; hanya bagian awal yang dibaca." : "" };
  } catch (err) {
    return { ok: false, url: link, reason: err instanceof FetchRejected ? err.message : "Link tidak bisa dibaca." };
  }
}
