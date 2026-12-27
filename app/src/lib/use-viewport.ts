"use client";

import { useEffect, useState, type CSSProperties } from "react";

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
