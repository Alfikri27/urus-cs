import assert from "node:assert/strict";
import { test } from "node:test";
import { isImageMessage, mediaDataUrl, mediaFailureNote, mediaPath } from "./chat-media";
import { isAllowedProxy } from "./server/bridge";

const chat = "a".repeat(24);
const msg = "0123456789abcdef";

test("path media hanya dari id yang valid", () => {
  assert.equal(mediaPath(chat, msg), `/api/data/chats/${chat}/${msg}/media`);
  assert.equal(mediaPath(chat, "../send"), null);
  assert.equal(mediaPath("x", msg), null);
});

test("allowlist proxy: hanya GET media dengan format id yang pas", () => {
  assert.ok(isAllowedProxy("GET", `chats/${chat}/${msg}/media`));
  assert.ok(!isAllowedProxy("POST", `chats/${chat}/${msg}/media`));
  for (const path of [
    `chats/${chat}/${msg}`,
    `chats/${chat}/${msg}0/media`,
    `chats/${chat}/${msg.toUpperCase()}/media`,
    `chats/${chat}/${msg}/media/x`,
    `chats/${chat}a/${msg}/media`,
  ]) assert.ok(!isAllowedProxy("GET", path), path);
});

test("jawaban media divalidasi: mimetype dan base64", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp", "image/gif"]) {
    assert.equal(mediaDataUrl({ ok: true, mimetype: type, data: "QUJD" }), `data:${type};base64,QUJD`);
  }
  for (const bad of [
    null,
    { ok: false, mimetype: "image/png", data: "QUJD" },
    { ok: true, mimetype: "image/svg+xml", data: "QUJD" },
    { ok: true, mimetype: "text/html", data: "QUJD" },
    { ok: true, mimetype: "image/png", data: "" },
    { ok: true, mimetype: "image/png", data: "QUJ" },
    { ok: true, mimetype: "image/png", data: 'QU"D' },
    { ok: true, mimetype: "image/png" },
  ]) assert.equal(mediaDataUrl(bad), null);
});

test("catatan gagal: bridge lama/timeout vs gambar tidak tersedia", () => {
  // Bridge lama muncul sebagai 502 dari proxy.
  for (const status of [502, 504, 0, 200]) assert.match(mediaFailureNote(status, true), /belum bisa dimuat.*pratinjau kecil/);
  for (const status of [404, 410, 422]) assert.match(mediaFailureNote(status, true), /tidak bisa diambil/);
  assert.doesNotMatch(mediaFailureNote(502, false), /pratinjau/);
});

test("hanya pesan gambar yang bisa dibuka", () => {
  assert.ok(isImageMessage({ label: "[Gambar]" }));
  assert.ok(isImageMessage({ label: "", thumb: "QUJD" }));
  assert.ok(!isImageMessage({ label: "[Video]", thumb: "QUJD" }));
  assert.ok(!isImageMessage({ label: "" }));
});
