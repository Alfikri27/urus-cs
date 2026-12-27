// Menyamarkan nilai yang tampak seperti token/kunci sebelum teks repo dikirim ke AI atau disimpan.
export function scrubSecrets(text: string): string {
  return String(text || "")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, "[disamarkan]")
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+)/g, "[disamarkan]")
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"']+:[^\s/@"']+@[^\s"']+/gi, "[disamarkan]")
    .replace(/\b([A-Za-z0-9_-]*(?:password|passwd|secret|token|api[_-]?key|apikey|client[_-]?key|private[_-]?key)[A-Za-z0-9_-]*)(["']?\s*[:=]\s*)(["'`]?)[^\s"'`,;}<]{6,}\3/gi, "$1$2[disamarkan]");
}

export const isSecretPath = (p: string) =>
  /(^|\/)\.env|secret|token|credential|password|service[-_]?account|id_rsa|\.(pem|key|p12|pfx|jks)$|(^|\/)(node_modules|secrets?)\//i.test(p);

// Data pribadi dari tangkapan layar percakapan tidak boleh ikut masuk bahan belajar.
export function scrubPersonal(text: string): string {
  return String(text || "")
    .replace(/\b(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?\+?\d{8,15}\S*/gi, "[nomor dihapus]")
    .replace(/(?<![\w.,])(?:\+\d{1,3}|62|0)[\s.-]?\(?8\d{1,3}\)?(?:[\s.-]?\d){5,10}(?!\d)/g, "[nomor dihapus]")
    .replace(/(?<![\w.,])\+(?:\d[\s.-]?){9,14}\d(?!\d)/g, "[nomor dihapus]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email dihapus]");
}
