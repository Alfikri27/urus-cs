"use client";

import React, { useState } from "react";
import { api } from "@/lib/client";

export default function LoginForm({ configured }: { configured: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { email, password });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
      setBusy(false);
    }
  }

  const field =
    "mt-1 w-full rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2.5 text-base text-cocoa-900 outline-none focus:border-caramel-500 focus:bg-white";

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-cream-200 bg-white p-6 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-urus-cs.svg" alt="" className="h-12 w-12 rounded-xl" />
        <h1 className="mt-4 text-lg font-bold text-cocoa-900">Masuk ke Urus CS</h1>
        <p className="mt-1 text-sm text-cocoa-600">Khusus pemilik usaha.</p>
        {!configured && (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Login belum aktif. Isi URUS_CS_ADMIN_EMAIL, URUS_CS_ADMIN_PASSWORD, dan URUS_CS_SESSION_SECRET
            (minimal 16 karakter) di server.
          </p>
        )}
        <label className="mt-4 block text-sm font-medium text-cocoa-800">
          Email
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </label>
        <label className="mt-3 block text-sm font-medium text-cocoa-800">
          Kata sandi
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy || !configured} className="mt-5 w-full rounded-xl bg-cocoa-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cocoa-800 disabled:opacity-60">
          {busy ? "Memeriksa..." : "Masuk"}
        </button>
      </form>
    </main>
  );
}
