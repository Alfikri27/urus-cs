import React from "react";

export interface DashboardSettings {
  airin: {
    csName: string;
    autoReplyFaq: boolean;
    holdingReplyEnabled: boolean;
    webhookEnabled: boolean;
    webhookHost: string | null;
    waitingMessage: string;
  };
  archivedWorker: { waitingMessage?: string; ownerWaNumber?: string; autoReplyPaused?: boolean };
}

const onOff = (v: boolean | undefined) => (v ? "Aktif" : "Mati");

function Rows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="divide-y divide-cream-200 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
          <dt className="shrink-0 text-cocoa-600 sm:w-48">{label}</dt>
          <dd className="min-w-0 break-words text-cocoa-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Hanya baca: mengubah perilaku CS Airin tidak dilakukan dari dashboard.
export default function SimpleSettings({ settings }: { settings: DashboardSettings }) {
  const { airin, archivedWorker } = settings;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-cream-200 bg-white p-4 sm:p-5">
        <h2 className="text-base font-bold text-cocoa-900">{airin.csName} (aktif)</h2>
        <p className="mb-2 text-xs text-cocoa-600">Hanya baca. Ubah di komputer CS.</p>
        <Rows
          rows={[
            ["Balasan FAQ otomatis", onOff(airin.autoReplyFaq)],
            ["Balasan penahan", onOff(airin.holdingReplyEnabled)],
            ["Kirim eskalasi (webhook)", airin.webhookEnabled ? `Aktif ke ${airin.webhookHost || "alamat tidak valid"}` : "Mati"],
            ["Pesan saat cek ke admin", airin.waitingMessage],
          ]}
        />
      </section>
      <section className="rounded-2xl border border-cream-200 bg-white p-4 sm:p-5">
        <h2 className="text-base font-bold text-cocoa-900">Arsip pengaturan worker lama</h2>
        <p className="mb-2 text-xs text-cocoa-600">Disimpan sebagai catatan; tidak berlaku untuk CS Airin.</p>
        <Rows
          rows={[
            ["Jeda balasan otomatis", onOff(archivedWorker.autoReplyPaused)],
            ["Pesan tunggu", archivedWorker.waitingMessage || "-"],
            ["Nomor WA pemilik", archivedWorker.ownerWaNumber || "-"],
          ]}
        />
      </section>
    </div>
  );
}
