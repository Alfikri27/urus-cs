// Penyamaran data pribadi dan rahasia. Dipakai skrip snapshot dan server MCP.

const RULES = [
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/@]+:[^\s/@]+@\S+/gi, "[rahasia]"],
  [/\bAIza[0-9A-Za-z_-]{10,}/g, "[rahasia]"],
  [/\b(?:sk|pk|rk|ghp|gho|xox[abp])[-_][0-9A-Za-z_-]{10,}/g, "[rahasia]"],
  [/\bBearer\s+[0-9A-Za-z._~+/=-]{8,}/gi, "[rahasia]"],
  [/\b(password|passwd|kata sandi|sandi|pin|otp|token|api[ _-]?key|secret)(\s*[:=]\s*)\S+/gi, "$1$2[rahasia]"],
  [/\b\d{5,}(?::\d+)?@(?:s\.whatsapp\.net|c\.us|g\.us|lid)\b/gi, "[kontak]"],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
  // Deret 8 digit atau lebih (telepon, rekening, NIK), boleh berpemisah spasi/titik/strip.
  // Harga berpemisah ribuan (150.000.000) dibiarkan.
  [
    /\+?\(?\d(?:[\s().-]{0,2}\d){7,}/g,
    (match) => (/^[1-9]\d{0,2}(\.\d{3})+$/.test(match) ? match : "[nomor]"),
  ],
];

/**
 * ID internal (mis. berbasis timestamp) dipertahankan kecuali tampak memuat nomor telepon.
 * @param {unknown} value @returns {string}
 */
export function safeId(value) {
  const id = typeof value === "string" ? value.slice(0, 80) : "";
  const plain = /^[\w-]+$/.test(id) && !/(?<!\d)(?:0|62)8\d{7,}/.test(id);
  return plain ? id : scrubText(id, 80);
}

/** @param {unknown} value @param {number} [max] @returns {string} */
export function scrubText(value, max = 500) {
  let text = typeof value === "string" ? value : "";
  for (const [pattern, replacement] of RULES) {
    text = text.replace(/** @type {RegExp} */ (pattern), /** @type {string} */ (replacement));
  }
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Hanya menyisakan dua digit terakhir. @param {unknown} value @returns {string} */
export function maskPhone(value) {
  const digits = String(value ?? "").split("@")[0].split(":")[0].replace(/\D/g, "");
  return digits ? `***${digits.slice(-2)}` : "";
}

/** Hanya menyisakan huruf pertama. @param {unknown} value @returns {string} */
export function maskName(value) {
  const first = Array.from(String(value ?? "").trim())[0];
  if (!first) return "";
  return /\p{L}/u.test(first) ? `${first}***` : "***";
}
