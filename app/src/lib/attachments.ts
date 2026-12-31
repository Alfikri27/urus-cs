// Lampiran non-gambar di chat: dibaca apa adanya sebagai base64 (tanpa kompresi). Server memeriksa ulang.
export const FILE_ACCEPT =
  "image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv,audio/mpeg,audio/ogg,audio/wav,audio/mp4,.pdf,.txt,.csv,.md,.mp3,.ogg,.opus,.wav,.m4a";

const PDF = { mimeType: "application/pdf", maxBytes: 5_000_000, limit: "5 MB" };
const text = (mimeType: string) => ({ mimeType, maxBytes: 512_000, limit: "512 KB" });
const audio = (mimeType: string) => ({ mimeType, maxBytes: 4_000_000, limit: "4 MB" });

// Diutamakan menurut ekstensi: Windows sering melaporkan .csv sebagai Excel dan .md tanpa jenis.
const BY_EXTENSION = {
  pdf: PDF,
  txt: text("text/plain"),
  csv: text("text/csv"),
  md: text("text/markdown"),
  mp3: audio("audio/mpeg"),
  ogg: audio("audio/ogg"),
  opus: audio("audio/ogg"),
  wav: audio("audio/wav"),
  m4a: audio("audio/mp4"),
};

export function attachmentKind(file: { name: string; type: string }) {
  const extension = file.name.toLowerCase().split(".").pop() || "";
  if (Object.hasOwn(BY_EXTENSION, extension)) return BY_EXTENSION[extension as keyof typeof BY_EXTENSION];
  return Object.values(BY_EXTENSION).find((kind) => kind.mimeType === file.type) || null;
}

export interface PickedFile {
  mimeType: string;
  data: string;
  name: string;
  preview?: undefined;
}

export async function readAttachment(file: File): Promise<PickedFile> {
  const kind = attachmentKind(file);
  if (!kind) throw new Error(`"${file.name}" tidak didukung. Pakai gambar, PDF, TXT, CSV, MD, atau audio.`);
  if (!file.size) throw new Error(`"${file.name}" kosong.`);
  if (file.size > kind.maxBytes) throw new Error(`"${file.name}" terlalu besar (maks ${kind.limit}).`);
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`"${file.name}" gagal dibaca.`));
    reader.readAsDataURL(file);
  });
  return { mimeType: kind.mimeType, data: url.slice(url.indexOf(",") + 1), name: file.name.slice(0, 120) };
}
