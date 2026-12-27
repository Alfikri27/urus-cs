// Gambar dari pemilik hanya diteruskan ke Gemini dari memori; tidak pernah disimpan di server.
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 1_000_000; // browser sudah mengompres di bawah ini

export interface ChatImage {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  data: string;
}

const MAGIC: Record<ChatImage["mimeType"], (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 4).toString("latin1") === "\x89PNG",
  "image/webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};

/** null = ada gambar yang tidak sah (jenis, isi, ukuran, atau jumlah). */
export function parseImages(value: unknown): ChatImage[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_IMAGES) return null;
  const out: ChatImage[] = [];
  for (const item of value as Array<Partial<ChatImage> | null>) {
    const mimeType = item?.mimeType as ChatImage["mimeType"];
    const data = item?.data;
    if (!Object.hasOwn(MAGIC, mimeType) || typeof data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
    const bytes = Buffer.from(data, "base64");
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || !MAGIC[mimeType](bytes)) return null;
    out.push({ mimeType, data });
  }
  return out;
}
