"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { mediaDataUrl, mediaFailureNote, mediaPath } from "@/lib/chat-media";

/** Layar penuh: pratinjau tampil dulu, lalu diganti gambar asli. Tombol back HP hanya menutup gambar. */
export default function ImageViewer({ chatId, messageId, thumb, onClose }: { chatId: string; messageId: string; thumb?: string; onClose: () => void }) {
  const [full, setFull] = useState("");
  const [note, setNote] = useState("");
  const [zoomed, setZoomed] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const hasThumb = Boolean(thumb);

  // Lewat history agar entri yang didorong ikut terbuang; dijaga supaya ketukan ganda tidak mundur dua kali.
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (window.history.state?.urusViewer) window.history.back();
    else onCloseRef.current();
  }, []);

  useEffect(() => {
    mounted.current = true;
    // State lama disalin agar router tetap mengenali entri ini.
    if (!window.history.state?.urusViewer) window.history.pushState({ ...window.history.state, urusViewer: true }, "");
    const onPop = () => onCloseRef.current();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    closeButton.current?.focus();
    return () => {
      mounted.current = false;
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      // Tertutup tanpa lewat close/back (mis. pesannya keluar dari daftar): buang entri history-nya.
      setTimeout(() => {
        if (!mounted.current && !closing.current && window.history.state?.urusViewer) window.history.back();
      });
    };
  }, [close]);

  useEffect(() => {
    let active = true;
    const path = mediaPath(chatId, messageId);
    void (path ? api<unknown>(path) : Promise.reject(new Error("id")))
      .then((res) => {
        const url = mediaDataUrl(res);
        if (!active) return;
        if (url) setFull(url);
        else setNote(mediaFailureNote(200, hasThumb));
      })
      .catch((err) => {
        if (active) setNote(mediaFailureNote(err instanceof ApiError ? err.status : 0, hasThumb));
      });
    return () => {
      active = false;
    };
  }, [chatId, messageId, hasThumb]);

  const src = full || (thumb ? `data:image/jpeg;base64,${thumb}` : "");

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Gambar" data-testid="image-viewer" className="fixed inset-0 z-[60] flex flex-col bg-black/95 text-white">
      <div className="flex shrink-0 justify-end p-2 pt-[calc(8px+env(safe-area-inset-top,0px))]">
        <button ref={closeButton} type="button" onClick={close} aria-label="Tutup gambar" className="grid h-11 w-11 place-items-center rounded-full bg-white/15">
          <X className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
      <div
        className="flex min-h-0 flex-1 overflow-auto overscroll-contain [touch-action:pan-x_pan-y_pinch-zoom]"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt="Gambar dari chat"
            data-full={full ? "true" : undefined}
            onDoubleClick={() => setZoomed((z) => !z)}
            onError={() => {
              if (!full) return;
              setFull("");
              setNote(mediaFailureNote(200, hasThumb));
            }}
            className={`m-auto object-contain select-none ${zoomed ? "w-[250%] max-w-none" : full ? "max-h-full max-w-full" : "h-full max-w-full"}`}
          />
        )}
      </div>
      <p role="status" className="min-h-12 shrink-0 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] text-center text-xs">
        {note || (full ? "Ketuk dua kali untuk perbesar." : "Memuat gambar asli...")}
      </p>
    </div>,
    document.body
  );
}
