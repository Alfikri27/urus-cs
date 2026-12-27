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
        <div key={label} className="flex items-baseline gap-3 py-2">
          <dt className="w-2/5 shrink-0 text-cocoa-600 sm:w-56">{label}</dt>
          <dd className="min-w-0 flex-1 break-words text-cocoa-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Hanya baca: mengubah perilaku CS Airin tidak dilakukan dari dashboard.
// Arsip pengaturan worker lama (archivedWorker) tetap tersimpan, hanya tidak ditampilkan.
export default function SimpleSettings({ settings }: { settings: DashboardSettings }) {
  const { airin } = settings;
  return (
    <section className="rounded-2xl border border-cream-200 bg-white px-3 py-3 sm:px-4" data-testid="settings">
      <h2 className="text-base font-bold text-cocoa-900">{airin.csName}</h2>
      <p className="mb-1 text-xs text-cocoa-600">Di halaman ini hanya bisa dilihat. Untuk mengubah, lakukan di komputer CS.</p>
      <Rows
        rows={[
          ["Jawab pertanyaan umum otomatis", onOff(airin.autoReplyFaq)],
          ["Pesan \"mohon tunggu\"", onOff(airin.holdingReplyEnabled)],
          ["Teruskan pertanyaan sulit ke admin", onOff(airin.webhookEnabled)],
          ["Balasan saat dicek ke admin", airin.waitingMessage],
        ]}
      />
    </section>
  );
}
