import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import nextConfig from "../../next.config";

test("_headers aset statis sama dengan next.config.ts", async () => {
  const [rule] = await nextConfig.headers!();
  const lines = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith("#"));
  const paths = lines.filter((line) => !/^\s/.test(line));
  // /* akan menggandakan header pada halaman yang dilayani Worker.
  assert.deepEqual(paths, ["/_next/static/*"]);
  const actual = lines.filter((line) => /^\s/.test(line)).map((line) => line.trim());
  const expected = rule.headers.map(({ key, value }) => `${key}: ${value}`);
  assert.deepEqual(actual.sort(), [...expected, "Cache-Control: public, max-age=31536000, immutable"].sort());
  const csp = rule.headers.find((header) => header.key === "Content-Security-Policy")?.value;
  assert.match(csp ?? "", /frame-ancestors 'none'/);
});
