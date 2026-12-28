import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultFolderCategory,
  folderCategoryTabs,
  foldersInCategory,
  type Folder,
} from "./folders";
import type { Category, ProductProfile } from "./types";

const cats: Category[] = [
  { id: "jualan", name: "Jualan", system: true },
  { id: "internal", name: "Internal", system: true },
];

const folder = (key: string, extra: Partial<Folder> & { categoryId?: string; archived?: boolean } = {}): Folder => {
  const { categoryId, archived, ...rest } = extra;
  const product =
    rest.product === null
      ? null
      : ({
          id: key,
          name: key,
          description: "",
          systemPrompt: "",
          productReference: "",
          autoReplies: [],
          updatedAt: "",
          categoryId,
          archived,
        } as ProductProfile);
  return { key, name: key, kind: product ? "product" : "unknown", stats: null, ...rest, product };
};

test("tombol kategori selalu memuat Jualan, Internal, tambahan, dan Lainnya", () => {
  assert.deepEqual(
    folderCategoryTabs(cats).map((t) => t.id),
    ["jualan", "internal", "lainnya"]
  );
  assert.deepEqual(
    folderCategoryTabs([...cats, { id: "promo", name: "Promo", system: false }]).map((t) => [t.id, t.name]),
    [
      ["jualan", "Jualan"],
      ["internal", "Internal"],
      ["promo", "Promo"],
      ["lainnya", "Lainnya"],
    ]
  );
  assert.deepEqual(
    folderCategoryTabs([]).map((t) => t.id),
    ["jualan", "internal", "lainnya"]
  );
});

test("folder tanpa kategori cocok dan kelompok sistem masuk Lainnya", () => {
  const active = [
    folder("absenku", { categoryId: "jualan" }),
    folder("sidiq", { categoryId: "internal" }),
    folder("yatim", { categoryId: "hilang" }),
    folder("tanpa-id", {}),
    folder("unknown", { product: null }),
  ];
  assert.deepEqual(
    foldersInCategory(active, "jualan", cats).map((f) => f.key),
    ["absenku"]
  );
  assert.deepEqual(
    foldersInCategory(active, "internal", cats).map((f) => f.key),
    ["sidiq"]
  );
  assert.deepEqual(
    foldersInCategory(active, "lainnya", cats).map((f) => f.key),
    ["yatim", "tanpa-id", "unknown"]
  );
  const extra = [...cats, { id: "promo", name: "Promo", system: false }];
  const withPromo = [...active, folder("iklan", { categoryId: "promo" })];
  assert.deepEqual(
    foldersInCategory(withPromo, "promo", extra).map((f) => f.key),
    ["iklan"]
  );
  assert.deepEqual(
    foldersInCategory(withPromo, "lainnya", extra).map((f) => f.key),
    ["yatim", "tanpa-id", "unknown"]
  );
});

test("default kategori Jualan, atau kategori pertama yang berisi item", () => {
  const tabs = folderCategoryTabs(cats);
  assert.equal(defaultFolderCategory(tabs, { jualan: 4, internal: 1, lainnya: 1 }), "jualan");
  assert.equal(defaultFolderCategory(tabs, { jualan: 0, internal: 1, lainnya: 1 }), "internal");
  assert.equal(defaultFolderCategory(tabs, { jualan: 0, internal: 0, lainnya: 2 }), "lainnya");
  assert.equal(defaultFolderCategory(tabs, { jualan: 0, internal: 0, lainnya: 0 }), "jualan");
});
