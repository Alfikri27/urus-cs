// Bentuk ringkasan /api/data/deepseek-balance dan labelnya. Mata uang ditampilkan apa adanya, tanpa konversi.
export interface DeepSeekAmount {
  currency: string;
  total: string;
}

export type DeepSeekBalance =
  | { status: "ok"; available: boolean; balances: DeepSeekAmount[]; fetchedAt: string }
  | { status: "not_connected" }
  | { status: "error" };

export function formatBalance({ currency, total }: DeepSeekAmount): string {
  const value = Number(total).toFixed(2);
  return currency === "USD" ? `$${value}` : `${currency} ${value}`;
}

export function deepSeekChipLabel(balance: DeepSeekBalance | null, failed = false): string {
  if (!balance) return failed ? "DeepSeek: gangguan" : "DeepSeek: memuat";
  if (balance.status === "not_connected") return "DeepSeek: belum terhubung";
  if (balance.status === "error") return "DeepSeek: gangguan";
  if (!balance.available) return "DeepSeek: tidak tersedia";
  // USD didahulukan; tanpa USD dipakai mata uang pertama, dengan kodenya sendiri.
  const main = balance.balances.find((b) => b.currency === "USD") || balance.balances[0];
  return main ? `DeepSeek: ${formatBalance(main)}` : "DeepSeek: tersedia";
}
