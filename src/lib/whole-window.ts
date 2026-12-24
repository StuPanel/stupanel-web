"use client";
/** A page with its own menu and bar can take the whole window on a computer (beside the narrow StuPanel menu), like the Website editor. */
import { useLayoutEffect, useSyncExternalStore } from "react";

let on = 0;
const told = new Set<() => void>();
const say = () => told.forEach(f => f());
const listen = (f: () => void) => { told.add(f); return () => { told.delete(f); }; };

export const useIsWholeWindow = () => useSyncExternalStore(listen, () => on > 0, () => false);
export function useWholeWindow(want: boolean) {
  useLayoutEffect(() => { if (!want) return; on++; say(); return () => { on--; say(); }; }, [want]);
}
