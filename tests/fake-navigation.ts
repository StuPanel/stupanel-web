/** next/navigation for the page tests: one made-up address, and every place a page went to. */
import { useSyncExternalStore } from "react";
let at = new URL("http://localhost/"), params = at.searchParams;
const told = new Set<() => void>();
export const went: string[] = [];
export function goTo(href: string) { at = new URL(href, at); params = at.searchParams; told.forEach(f => f()); }
const go = (href: string) => { went.push(href); goTo(href); };
const router = { push: go, replace: go, refresh() {}, back() {} };
const listen = (f: () => void) => { told.add(f); return () => { told.delete(f); }; };
export const useSearchParams = () => useSyncExternalStore(listen, () => params);
export const useRouter = () => router;
export const usePathname = () => "/";
/** What the address of the page says ("/photo-selection/<id>"). */
let inPath: Record<string, string> = {};
export const setPath = (p: Record<string, string>) => { inPath = p; };
export const useParams = () => inPath;
