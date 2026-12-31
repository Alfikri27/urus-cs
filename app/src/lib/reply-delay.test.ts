import test from "node:test";
import assert from "node:assert/strict";
import { checkDelay, describeDelay, parseSeconds } from "./reply-delay";

test("jeda balasan: hanya bilangan bulat 0..120", () => {
  assert.deepEqual(["0", "5", " 120 "].map(parseSeconds), [0, 5, 120]);
  for (const bad of ["", "121", "-1", "1.5", "5 detik", "1e2", "1000"]) assert.equal(parseSeconds(bad), null, bad);
});

test("acak: kosong = 0, tidak boleh melebihi jeda, pesan galat berbahasa Indonesia", () => {
  assert.deepEqual(checkDelay("5", ""), { delay: 5, jitter: 0, delayError: "", jitterError: "" });
  assert.match(checkDelay("5", "6").jitterError, /tidak boleh lebih besar/);
  assert.match(checkDelay("0", "1").jitterError, /tidak boleh lebih besar/);
  assert.match(checkDelay("200", "0").delayError, /0 sampai 120/);
  assert.match(checkDelay("5", "x").jitterError, /0 sampai 120/);
});

test("ringkasan untuk konfirmasi simpan", () => {
  assert.equal(describeDelay(0, 0), "Jeda balasan: mati (dibalas langsung).");
  assert.equal(describeDelay(8, 2), "Jeda balasan: 8 detik, acak ±2 detik.");
});
