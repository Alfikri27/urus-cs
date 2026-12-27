// Bahan untuk folder yang tidak dipakai CS Airin disimpan bridge sebagai blok bertanda di productReference.

const MARK = "### Referensi tambahan: ";

export interface ReferenceBlock {
  title: string;
  meta: string;
  text: string;
}

export function splitReferences(reference: string): { base: string; blocks: ReferenceBlock[] } {
  const [base, ...rest] = String(reference || "").split(new RegExp(`^${MARK}`, "m"));
  return {
    base: base.trim(),
    blocks: rest.map((chunk) => {
      const [title = "", meta = "", ...body] = chunk.split("\n");
      return { title: title.trim(), meta: meta.replace(/^\(|\)$/g, ""), text: body.join("\n").trim() };
    }),
  };
}
