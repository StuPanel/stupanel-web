"use client";
/**
 * A bar that stays at the top while the page scrolls (tabs under the app's top bar, the studio's bar on client pages).
 * It has no background in its own place; the moment the page runs under it, it gets the same solid bar as the app's
 * top bar (`.sp-stuck` in globals.css). Give it its `sticky top-…` classes as usual.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function StuckBar({ as: Tag = "div", className, children, ...rest }: { as?: "div" | "header" | "nav" } & React.HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const look = () => {
      frame = 0;
      const s = getComputedStyle(el);
      const on = s.position === "sticky" && window.scrollY > 6 && el.getBoundingClientRect().top <= (parseFloat(s.top) || 0) + 1;
      el.toggleAttribute("data-stuck", on);
    };
    const ask = () => { frame ||= requestAnimationFrame(look); };
    look();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); };
  }, []);
  return <Tag ref={ref as React.Ref<never>} className={cn("sp-stuck", className)} {...rest}>{children}</Tag>;
}
