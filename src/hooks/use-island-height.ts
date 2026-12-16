"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";

export function useIslandHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [canAnimate, setCanAnimate] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Measure the layout height independently of the island's entrance scale.
    const read = () => el.offsetHeight;

    setHeight(read());

    const observer = new ResizeObserver(() => {
      setHeight(read());
    });
    observer.observe(el);

    const frame = window.requestAnimationFrame(() => {
      if (!prefersReducedMotion()) setCanAnimate(true);
    });

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return { ref, height, canAnimate: canAnimate && !prefersReducedMotion() };
}
