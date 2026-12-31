// Kolom "Jeda balasan" di Pengaturan. Aturannya sama dengan validasi server (publik/manage.mjs di bridge).
export const DEFAULT_DELAY_SEC = 5;
export const MAX_DELAY_SEC = 120;

/** Teks ketikan -> detik (bilangan bulat 0..120), atau null bila tidak valid. */
export function parseSeconds(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_DELAY_SEC ? n : null;
}

export function checkDelay(delayText: string, jitterText: string) {
  const delay = parseSeconds(delayText);
  // Acak boleh dikosongkan (= 0).
  const jitter = jitterText.trim() ? parseSeconds(jitterText) : 0;
  const delayError = delay === null ? `Isi angka bulat 0 sampai ${MAX_DELAY_SEC} detik.` : "";
  let jitterError = "";
  if (jitter === null) jitterError = `Isi angka bulat 0 sampai ${MAX_DELAY_SEC} detik.`;
  else if (delay !== null && jitter > delay) jitterError = "Acak tidak boleh lebih besar dari jeda balasan.";
  return { delay, jitter, delayError, jitterError };
}

export const describeDelay = (delay: number, jitter: number) =>
  delay === 0 ? "Jeda balasan: mati (dibalas langsung)." : `Jeda balasan: ${delay} detik${jitter ? `, acak ±${jitter} detik` : ""}.`;
