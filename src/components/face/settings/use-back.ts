"use client";
/** Back in the Face Search settings goes one place back, never out at once: a page → where Settings was opened → the tab before it. */
import type { PageId } from "./model";

/** On a computer no page chosen means the first one, so both are the same place. */
export function samePage(a: PageId | null, b: PageId | null, first: PageId) {
  if (a === b) return true;
  const none = window.matchMedia("(min-width: 1024px)").matches ? first : null;
  return (a ?? none) === (b ?? none);
}
