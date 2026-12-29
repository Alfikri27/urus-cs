"use client";

// Satu sumber data chat inbox untuk daftar dan badge navigasi, tanpa polling ganda.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { EscalationTicket, InboxChat } from "@/lib/types";
import type { InboxFolderMeta } from "@/lib/inbox-counts";

const FAST_MS = 20_000;
const SLOW_MS = 60_000;

export function useInboxData(fast: boolean, refreshKey = 0) {
  const [chats, setChats] = useState<InboxChat[] | null>(null);
  const [ticketsWithoutChat, setTicketsWithoutChat] = useState<EscalationTicket[]>([]);
  const [folders, setFolders] = useState<InboxFolderMeta[]>([]);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const queued = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) {
      queued.current = true;
      return;
    }
    busy.current = true;
    try {
      const data = await api<{
        chats: InboxChat[];
        ticketsWithoutChat?: EscalationTicket[];
        folders?: Array<InboxFolderMeta & { waiting?: number }>;
      }>("/api/data/chats");
      setChats(data.chats);
      setTicketsWithoutChat(data.ticketsWithoutChat || []);
      setFolders((data.folders || []).map((folder) => ({ id: folder.id, name: folder.name })));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat.");
    } finally {
      busy.current = false;
      if (queued.current) {
        queued.current = false;
        void load();
      }
    }
  }, []);

  useEffect(() => {
    void load();
    const ms = fast ? FAST_MS : SLOW_MS;
    const run = () => {
      if (document.visibilityState !== "visible") return;
      void load();
    };
    const timer = setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [load, fast, refreshKey]);

  return { chats, ticketsWithoutChat, folders, error, reload: load, setChats };
}
