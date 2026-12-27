// Perkecil foto/tangkapan layar di browser supaya muat batas unggah.
const MAX_CHARS = 900_000; // ±675 KB setelah base64

export interface PickedImage {
  mimeType: "image/jpeg";
  data: string;
  preview: string;
}

export async function compressImage(file: Blob): Promise<PickedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Gambar itu tidak bisa dibuka. Pakai JPG, PNG, atau tangkapan layar.");
  }
  try {
    for (const side of [1600, 1280, 1024, 800]) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.7, 0.55]) {
        const preview = canvas.toDataURL("image/jpeg", quality);
        if (preview.length <= MAX_CHARS) return { mimeType: "image/jpeg", data: preview.slice(preview.indexOf(",") + 1), preview };
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error("Gambar terlalu besar untuk diunggah.");
}
