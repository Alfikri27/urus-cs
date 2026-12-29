"use client";

import { useEffect, useLayoutEffect, useState, type CSSProperties, type RefObject } from "react";

/**
 * Panel layar penuh di HP harus mengikuti area yang benar-benar terlihat. Saat keyboard terbuka, iOS tidak
 * memperkecil halaman, hanya menggesernya, sehingga header dan isi panel terdorong keluar layar.
 */
export function useViewportStyle(maxWidth: number, active: boolean): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties>();
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const update = () =>
      setStyle(window.innerWidth < maxWidth ? { top: vv.offsetTop, height: vv.height, bottom: "auto" } : undefined);
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      setStyle(undefined);
    };
  }, [maxWidth, active]);
  return style;
}

const DESKTOP_MIN = 1024;
const INBOX_MIN_HEIGHT = 320;
// Tombol Tanya Gemini: bottom 76px + tinggi 44px + jarak 12px.
const INBOX_FAB_CLEARANCE = 132;

function readSafeAreaBottom(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--safe-bottom").trim();
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Di HP, tinggi inbox Chat diukur agar tepi bawahnya tetap di atas tombol Tanya Gemini.
 * Desktop tidak memakai tinggi ini.
 */
export function useMobileInboxHeight(ref: RefObject<HTMLElement | null>, active: boolean): number | undefined {
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    if (!active) {
      setHeight(undefined);
      return;
    }

    let frame = 0;
    const measure = () => {
      const el = ref.current;
      if (!el || window.innerWidth >= DESKTOP_MIN) {
        setHeight((prev) => (prev === undefined ? prev : undefined));
        return;
      }
      const vv = window.visualViewport;
      const viewTop = vv?.offsetTop ?? 0;
      const viewHeight = vv?.height ?? window.innerHeight;
      const limit = viewTop + viewHeight - INBOX_FAB_CLEARANCE - readSafeAreaBottom();
      // Posisi dokumen, supaya tinggi tidak ikut membesar saat halaman digulir.
      const topAtPageTop = el.getBoundingClientRect().top + window.scrollY;
      const next = Math.max(INBOX_MIN_HEIGHT, Math.floor(limit - topAtPageTop));
      setHeight((prev) => (prev === next ? prev : next));
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    measure();
    const observer = new ResizeObserver(schedule);
    const el = ref.current;
    if (el?.parentElement) observer.observe(el.parentElement);
    const gemini = document.querySelector('[data-testid="gemini-cost"]');
    if (gemini) observer.observe(gemini);
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [active, ref]);

  return height;
}
