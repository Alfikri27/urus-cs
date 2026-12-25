import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ENV_PATH = path.resolve(__dirname, "..", "secrets", "gemini.env");

export function resolveEnvPath(customPath) {
  if (customPath) return path.resolve(customPath);
  if (process.env.URUS_CS_GEMINI_ENV_PATH) {
    return path.resolve(process.env.URUS_CS_GEMINI_ENV_PATH);
  }
  return DEFAULT_ENV_PATH;
}

function parseEnvContent(raw) {
  const result = {};
  if (!raw) return result;
  const lines = String(raw).split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1).trim();
    }
    if (key) result[key] = val;
  }
  return result;
}

/**
 * Internal helper — NEVER expose return value to HTTP responses or logs.
 */
export function getGeminiApiKey(customPath) {
  const envPath = resolveEnvPath(customPath);
  try {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const parsed = parseEnvContent(content);
      const fromFile = parsed.GEMINI_API_KEY || parsed.GOOGLE_API_KEY || "";
      if (fromFile.trim()) return fromFile.trim();
    }
  } catch {
    // Ignore file read errors and fallback to process.env
  }

  // Only fallback to process.env when not isolated to a custom test path
  if (!customPath) {
    const fromEnv = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
    if (fromEnv.trim()) return fromEnv.trim();
  }
  return "";
}

export function hasGeminiKey(customPath) {
  return Boolean(getGeminiApiKey(customPath));
}

export function saveGeminiApiKey(key, customPath) {
  const cleaned = String(key || "").trim();
  if (!cleaned || cleaned.length < 8) {
    throw new Error("API key tidak valid atau terlalu pendek.");
  }
  const envPath = resolveEnvPath(customPath);
  const dir = path.dirname(envPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(envPath, `GEMINI_API_KEY=${cleaned}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  return { ok: true, hasGeminiKey: true };
}

export function deleteGeminiApiKey(customPath) {
  const envPath = resolveEnvPath(customPath);
  try {
    if (fs.existsSync(envPath)) {
      fs.unlinkSync(envPath);
    }
  } catch {
    // Best-effort removal
  }
  return { ok: true, hasGeminiKey: hasGeminiKey(customPath) };
}
