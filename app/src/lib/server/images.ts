// Lampiran dari pemilik (gambar, PDF, teks, audio) hanya diteruskan ke Gemini dari memori; tidak pernah disimpan di server.
export const MAX_IMAGES = 3; // batas jumlah semua lampiran
export const MAX_IMAGE_BYTES = 1_000_000; // browser sudah mengompres di bawah ini
export const MAX_PDF_BYTES = 5_000_000;
export const MAX_TEXT_FILE_BYTES = 512_000;
export const MAX_AUDIO_BYTES = 4_000_000;

export interface ChatImage {
  mimeType:
    | "image/jpeg" | "image/png" | "image/webp"
    | "application/pdf"
    | "text/plain" | "text/csv" | "text/markdown"
    | "audio/mpeg" | "audio/ogg" | "audio/wav" | "audio/mp4";
  data: string;
  name?: string;
}

type Rule = { max: number; valid: (b: Buffer) => boolean };

const image = (valid: Rule["valid"]): Rule => ({ max: MAX_IMAGE_BYTES, valid });
const text: Rule = { max: MAX_TEXT_FILE_BYTES, valid: () => true };
const audio: Rule = { max: MAX_AUDIO_BYTES, valid: () => true };

const RULES: Record<ChatImage["mimeType"], Rule> = {
  "image/jpeg": image((b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff),
  "image/png": image((b) => b.subarray(0, 4).toString("latin1") === "\x89PNG"),
  "image/webp": image((b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP"),
  "application/pdf": { max: MAX_PDF_BYTES, valid: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  "text/plain": text,
  "text/csv": text,
  "text/markdown": text,
  "audio/mpeg": audio,
  "audio/ogg": audio,
  "audio/wav": audio,
  "audio/mp4": audio,
};

/** null = ada lampiran yang tidak sah (jenis, isi, ukuran, atau jumlah). */
export function parseImages(value: unknown): ChatImage[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_IMAGES) return null;
  const out: ChatImage[] = [];
  for (const item of value as Array<Partial<ChatImage> | null>) {
    const mimeType = item?.mimeType as ChatImage["mimeType"];
    const data = item?.data;
    if (!Object.hasOwn(RULES, mimeType) || typeof data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
    const bytes = Buffer.from(data, "base64");
    const rule = RULES[mimeType];
    if (!bytes.length || bytes.length > rule.max || !rule.valid(bytes)) return null;
    const name = typeof item?.name === "string" ? item.name.slice(0, 120) : "";
    out.push(name ? { mimeType, data, name } : { mimeType, data });
  }
  return out;
}
