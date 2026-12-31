// Uji pemilihan DeepSeek/Gemini dengan respons tiruan; tidak memanggil API mana pun.
import test from "node:test";
import assert from "node:assert/strict";
import { usageRecord, type UsageRecord } from "./server/gemini-usage";
import { askGemini, DEEPSEEK_URL, type TeachInput } from "./server/teach";

const input: TeachInput = { message: "halo", history: [{ role: "assistant", text: "Hai." }], products: [], sources: [], draft: null };
const answer = JSON.stringify({ action: "answer", reply: "Baik." });
const geminiOk = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: answer }] } }] }));
const deepseekOk = (content: string) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50, prompt_cache_hit_tokens: 99 },
    })
  );

function withKey(t: { after: (fn: () => void) => void }) {
  const before = { key: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL };
  process.env.DEEPSEEK_API_KEY = "ds-uji";
  delete process.env.DEEPSEEK_MODEL;
  t.after(() => {
    for (const [name, value] of [["DEEPSEEK_API_KEY", before.key], ["DEEPSEEK_MODEL", before.model]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
}

function fake(deepseek: () => Response) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return url === DEEPSEEK_URL ? deepseek() : geminiOk();
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

test("giliran teks memakai DeepSeek dan mencatat pemakaian", async (t) => {
  withKey(t);
  const { calls, fetchImpl } = fake(() => deepseekOk(answer));
  const seen: UsageRecord[] = [];
  const result = await askGemini(input, "", fetchImpl, Date.now() + 30_000, (r) => seen.push(r));
  assert.equal(result?.reply, "Baik.");
  assert.deepEqual(calls.map((c) => c.url), [DEEPSEEK_URL]);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer ds-uji");
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.model, "deepseek-chat");
  assert.deepEqual(body.messages.map((m: { role: string }) => m.role), ["system", "assistant", "user"]);
  assert.equal(seen.length, 1);
  assert.deepEqual(
    [seen[0].kind, seen[0].model, seen[0].promptTokenCount, seen[0].candidatesTokenCount, seen[0].cachedContentTokenCount, seen[0].totalTokenCount],
    ["web-chat", "deepseek-chat", 40, 10, 40, 50]
  );
  assert.equal(usageRecord({ usage: {} }, "deepseek-chat"), null);
});

test("DeepSeek gagal atau jawabannya rusak jatuh ke Gemini", async (t) => {
  withKey(t);
  const failures = [
    () => new Response("sibuk", { status: 503 }),
    () => deepseekOk("bukan json"),
    (): Response => { throw new Error("timeout"); },
  ];
  for (const failure of failures) {
    const { calls, fetchImpl } = fake(failure);
    const result = await askGemini(input, "kunci-uji", fetchImpl, Date.now() + 30_000);
    assert.equal(result?.reply, "Baik.");
    assert.equal(calls.length, 2);
    assert.match(calls[1].url, /generativelanguage/);
  }
  const { calls, fetchImpl } = fake(failures[0]);
  assert.equal(await askGemini(input, "", fetchImpl, Date.now() + 30_000), null);
  assert.equal(calls.length, 1);
});

test("giliran bergambar selalu ke Gemini walau key DeepSeek ada", async (t) => {
  withKey(t);
  const { calls, fetchImpl } = fake(() => deepseekOk(answer));
  const images = [{ mimeType: "image/png", data: "aGFsbw==" }] as TeachInput["images"];
  assert.ok(await askGemini({ ...input, images }, "kunci-uji", fetchImpl, Date.now() + 30_000));
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /generativelanguage/);
});
