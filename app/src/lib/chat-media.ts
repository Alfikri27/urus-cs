// Gambar asli pesan chat: path endpoint, validasi jawaban bridge, dan catatan bila gagal.

export const MEDIA_ROUTE = /^chats\/[a-f0-9]{24}\/[a-f0-9]{16}\/media$/;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** null bila id tidak sesuai format, sehingga tidak perlu meminta apa pun. */
export function mediaPath(chatId: string, messageId: string): string | null {
  const path = `chats/${chatId}/${messageId}/media`;
  return MEDIA_ROUTE.test(path) ? `/api/data/${path}` : null;
}

/** Hanya gambar yang lolos jadi data URL; selain itu null. */
export function mediaDataUrl(response: unknown): string | null {
  const { ok, mimetype, data } = (response || {}) as Record<string, unknown>;
  if (ok !== true || typeof mimetype !== "string" || !IMAGE_TYPES.includes(mimetype)) return null;
  if (typeof data !== "string" || data.length % 4 !== 0 || !BASE64.test(data)) return null;
  return `data:${mimetype};base64,${data}`;
}

export function isImageMessage(message: { label: string; thumb?: string }): boolean {
  return message.label === "[Gambar]" || (!message.label && Boolean(message.thumb));
}

/**
 * 404/410/422 dari bridge baru = gambarnya memang tidak bisa diambil. Bridge lama, timeout, dan jaringan
 * putus datang sebagai 502/504/0 (unreachable) dan bisa dicoba lagi nanti.
 */
export function mediaFailureNote(status: number, hasThumb: boolean): string {
  const reason = [404, 410, 422].includes(status) ? "Gambar asli sudah tidak bisa diambil." : "Gambar asli belum bisa dimuat.";
  return hasThumb ? `${reason} Yang tampil hanya pratinjau kecil.` : reason;
}
