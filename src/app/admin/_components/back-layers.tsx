"use client";

/**
 * Admin panel: the phone's Back button closes what is open on top (a pop-up, a side panel, the menu)
 * instead of leaving the page for the dashboard (Faisal 4-DEC-2026).
 *
 * The admin pages draw their pop-ups in a few different ways, so this watches the page for any full-screen layer
 * (`fixed inset-0`, or a modal dialog) and gives each one a history step (see lib/back-stack). Back closes the
 * top one the way a person would: a tap on its dimmed area, else its ✕ / Cancel / Close button, else Esc.
 */
import { useEffect } from "react";
import { pushLayer } from "@/lib/back-stack";

const LAYER = '.fixed.inset-0, [role="dialog"][aria-modal="true"]';

/** The layers on screen, one per group (a backdrop and its box are siblings, so they count as one). */
function groups(root: HTMLElement): Map<Element, HTMLElement[]> {
  const out = new Map<Element, HTMLElement[]>();
  for (const el of root.querySelectorAll<HTMLElement>(LAYER)) {
    // A layer inside another layer is part of it (the box inside its own backdrop).
    if (el.parentElement?.closest(LAYER)) continue;
    if (getComputedStyle(el).display === "none") continue; // e.g. the phone menu's shade on a computer
    const key = el.parentElement ?? el;
    out.set(key, [...(out.get(key) ?? []), el]);
  }
  return out;
}

const gone = (els: HTMLElement[]) => els.every(e => !e.isConnected);

function closeGroup(els: HTMLElement[]) {
  // 1. The dimmed area (or the box itself when it closes on a tap outside its content).
  for (const el of els) { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); }
  setTimeout(() => {
    if (gone(els)) return;
    // 2. Its own close button.
    for (const el of els) {
      const b = [...el.querySelectorAll<HTMLButtonElement>("button")].find(x => /^(close|cancel|not now|not yet)\b/i.test((x.getAttribute("aria-label") || x.textContent || "").trim()));
      if (b) { b.click(); return; }
    }
    // 3. Esc.
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  }, 30);
}

export function AdminBackLayers() {
  useEffect(() => {
    const root = document.body;
    const open = new Map<Element, { els: HTMLElement[]; done: () => void }>();
    let queued = false;
    const sync = () => {
      queued = false;
      const now = groups(root);
      // Closed by the page itself (✕, Save, a tap): drop its step.
      for (const [key, g] of open) {
        if (!now.has(key) || gone(g.els)) { g.done(); open.delete(key); }
      }
      // Newly opened: one Back step each.
      for (const [key, els] of now) {
        const had = open.get(key);
        if (had) { had.els = els; continue; }
        const entry = { els, done: () => {} };
        entry.done = pushLayer(() => { open.delete(key); closeGroup(entry.els); });
        open.set(key, entry);
      }
    };
    const mo = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(sync); } });
    mo.observe(root, { childList: true, subtree: true });
    sync();
    return () => { mo.disconnect(); for (const g of open.values()) g.done(); open.clear(); };
  }, []);
  return null;
}
