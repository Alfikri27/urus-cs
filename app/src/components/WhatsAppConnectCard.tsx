"use client";

// Status koneksi WhatsApp di server bridge, plus panel tautkan (scan QR / kode 8 karakter).
// QR dan kode tautan bersifat rahasia: hanya disimpan di state, tidak dicatat di mana pun.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { api } from "@/lib/client";
import { formatShortTime } from "@/lib/cs-utils";

interface WaConnect {
  ok: boolean;
  host?: string;
  listenerActive?: boolean;
  updatedAt?: string;
  loggedIn?: boolean;
  state?: "connected" | "qr" | "pairing" | "expired" | "loading";
  qrDataUrl?: string;
  pairingCode?: string;
  error?: string;
}

interface Props {
  /** Dipanggil sekali saat WhatsApp berubah dari belum terhubung menjadi terhubung. */
  onConnected: () => void;
  /** Status dari cs-stats; bila berubah, koneksi diperiksa ulang. */
  statsConnected: boolean | null | undefined;
  /** Ditampilkan selama info koneksi belum tersedia (mis. bridge belum mendukung). */
  fallback: React.ReactNode;
}

const HOSTS: Record<string, string> = { vps: "VPS Biznet", "cpu-box": "CPU Box" };
const errorText = (err: unknown) => (err instanceof Error ? err.message : "Gagal memproses.");

export default function WhatsAppConnectCard({ onConnected, statsConnected, fallback }: Props) {
  const [info, setInfo] = useState<WaConnect | null>(null);
  const [loadError, setLoadError] = useState("");
  // Bertambah setiap pemeriksaan selesai, untuk menjadwalkan pemeriksaan berikutnya.
  const [checks, setChecks] = useState(0);
  const [busy, setBusy] = useState<"" | "refresh" | "pair">("");
  const [method, setMethod] = useState<"qr" | "phone">("qr");
  const [phone, setPhone] = useState("");
  const [actionError, setActionError] = useState("");
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");

  // Jawaban lama diabaikan bila sudah ada permintaan yang lebih baru.
  const sequence = useRef(0);
  const inFlight = useRef(false);
  const waiting = useRef(false);

  const apply = useCallback(
    (next: WaConnect) => {
      setLoadError("");
      // Jawaban tanpa loggedIn berarti WhatsApp Web di server tidak bisa dibaca.
      setInfo(next);
      if (next.loggedIn === false) waiting.current = true;
      if (next.loggedIn === true) {
        setActionError("");
        setPhone("");
        if (waiting.current) {
          waiting.current = false;
          onConnected();
        }
      }
    },
    [onConnected]
  );

  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const id = ++sequence.current;
    try {
      const next = await api<WaConnect>("/api/data/wa-connect");
      if (id === sequence.current) apply(next);
    } catch (err) {
      if (id === sequence.current) setLoadError(errorText(err));
    } finally {
      inFlight.current = false;
      setChecks((n) => n + 1);
    }
  }, [apply]);

  useEffect(() => {
    void check();
  }, [check, statsConnected]);

  // Terhubung: berhenti. Menunggu ditautkan: tiap 5 detik. Belum terbaca: lebih jarang.
  const loggedIn = info?.loggedIn;
  useEffect(() => {
    if (loggedIn === true || busy) return;
    const delay = loggedIn === false ? 5_000 : 30_000;
    const timer = setTimeout(() => void check(), delay);
    return () => clearTimeout(timer);
  }, [checks, loggedIn, busy, check]);

  async function act(kind: "refresh" | "pair") {
    setBusy(kind);
    setActionError("");
    setCopied("");
    const id = ++sequence.current;
    try {
      const next = await api<WaConnect>(`/api/data/wa-connect/${kind}`, kind === "pair" ? { phone } : {});
      if (id !== sequence.current) return;
      if (next.ok === false) setActionError(next.error || "Permintaan gagal diproses.");
      else apply(next);
    } catch (err) {
      if (id === sequence.current) setActionError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code.replace(/-/g, ""));
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
  }

  if (!info) {
    return (
      <div className="space-y-1">
        {fallback}
        {loadError && <p className="px-1 text-xs break-words text-cocoa-600">Info koneksi WhatsApp belum tersedia: {loadError}</p>}
      </div>
    );
  }

  const linking = info.loggedIn === false;
  const host = HOSTS[info.host || ""];
  const autoReply = info.loggedIn === true && info.listenerActive === true;
  const title = info.loggedIn === true ? "WhatsApp Terhubung" : linking ? "Belum Terhubung / Scan QR" : "Status WhatsApp belum terbaca";
  const tone = info.loggedIn === true ? (autoReply ? "bg-emerald-600" : "bg-amber-500") : linking ? "bg-red-600" : "bg-amber-500";
  const qr = info.state === "qr" && info.qrDataUrl?.startsWith("data:image/") ? info.qrDataUrl : "";
  const code = info.state === "pairing" ? info.pairingCode || "" : "";
  const validPhone = /^[1-9]\d{7,14}$/.test(phone);

  const refreshButton = (
    <button
      type="button"
      onClick={() => void act("refresh")}
      disabled={Boolean(busy)}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-sm font-semibold text-cocoa-800 hover:bg-cream-100 disabled:opacity-60"
    >
      <RefreshCw className={`h-4 w-4 shrink-0 ${busy === "refresh" ? "animate-spin" : ""}`} />
      {busy === "refresh" ? "Memuat ulang..." : "Muat Ulang QR"}
    </button>
  );

  return (
    <section className="rounded-xl border border-cream-200 bg-white px-3 py-2.5" data-testid="wa-status">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone}`} />
        <p className="text-sm font-bold text-cocoa-900">{title}</p>
        {host && (
          <span className="rounded-full bg-cocoa-600 px-2 py-0.5 text-[11px] font-semibold text-white" data-testid="wa-host">
            {host}
          </span>
        )}
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${autoReply ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950"}`}>
          {autoReply ? "Auto-reply aktif" : "Auto-reply standby"}
        </span>
        {info.updatedAt && <span className="text-xs text-cocoa-600">diperbarui {formatShortTime(info.updatedAt)}</span>}
      </div>

      {info.loggedIn === undefined && (
        <p className="mt-1.5 text-xs break-words text-cocoa-600">
          {info.error || "WhatsApp Web di server belum bisa dibaca."} Diperiksa ulang otomatis.
        </p>
      )}
      {loadError && <p className="mt-1.5 text-xs break-words text-red-800">Gagal memperbarui: {loadError}</p>}

      {linking && (
        <div className="mx-auto mt-3 max-w-sm space-y-3 border-t border-cream-200 pt-3" data-testid="wa-link-panel">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-cream-100 p-1" role="tablist" aria-label="Cara menautkan WhatsApp">
            {(["qr", "phone"] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={method === id}
                onClick={() => setMethod(id)}
                className={`rounded-lg px-2 py-2 text-xs leading-tight font-semibold ${method === id ? "bg-white text-cocoa-900 shadow-sm" : "text-cocoa-600"}`}
              >
                {id === "qr" ? "Scan QR" : "Tautkan dengan Nomor HP (Kode 8 Karakter)"}
              </button>
            ))}
          </div>

          {actionError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs break-words text-red-800">
              <p>{actionError}</p>
              {method === "phone" && (
                <button type="button" onClick={() => setMethod("qr")} className="mt-1.5 font-bold underline">
                  Coba scan QR saja
                </button>
              )}
            </div>
          )}

          {method === "qr" ? (
            <>
              <div className="rounded-2xl border border-cream-200 bg-white p-5">
                <div className="mx-auto flex aspect-square w-full max-w-64 items-center justify-center">
                  {qr ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qr} alt="Kode QR untuk menautkan WhatsApp" className="h-full w-full [image-rendering:pixelated]" />
                  ) : (
                    <p className="text-center text-sm text-cocoa-600">
                      {info.state === "expired"
                        ? "QR kedaluwarsa. Tekan Muat Ulang QR."
                        : info.state === "pairing"
                          ? "Sedang memakai kode 8 karakter. Tekan Muat Ulang QR untuk kembali ke QR."
                          : "Memuat WhatsApp Web..."}
                    </p>
                  )}
                </div>
              </div>
              <p className="text-center text-xs text-cocoa-600">
                Di HP CS: buka WhatsApp → Perangkat tertaut → Tautkan perangkat, lalu arahkan kamera ke QR ini.
              </p>
              {refreshButton}
            </>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (validPhone && !busy) void act("pair");
              }}
            >
              <label className="block text-xs font-semibold text-cocoa-800">
                Nomor WhatsApp CS
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 15))}
                  placeholder="628xxxxxxxxxx"
                  className="mt-1 w-full rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-base font-normal text-cocoa-900"
                />
              </label>
              {phone.startsWith("0") && <p className="text-xs text-red-800">Awali dengan kode negara (62), bukan 0.</p>}
              <button
                type="submit"
                disabled={!validPhone || Boolean(busy)}
                className="w-full rounded-xl bg-cocoa-600 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy === "pair" ? "Meminta kode, tunggu sebentar..." : "Minta Kode 8 Karakter"}
              </button>
              {code && busy !== "pair" && (
                <div className="space-y-2 rounded-2xl border border-cream-300 bg-cream-50 p-3 text-center">
                  <p className="font-mono text-3xl font-bold tracking-widest whitespace-nowrap text-cocoa-900" data-testid="wa-pairing-code">
                    {code}
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyCode(code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cream-300 bg-white px-3 py-1.5 text-xs font-semibold text-cocoa-800"
                  >
                    {copied === "ok" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === "ok" ? "Tersalin" : "Salin"}
                  </button>
                  {copied === "fail" && <p className="text-xs text-red-800">Tidak bisa menyalin otomatis. Ketik kodenya manual.</p>}
                  <p className="text-xs text-cocoa-600">
                    Buka WhatsApp di HP → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon → masukkan kode di atas.
                  </p>
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </section>
  );
}
