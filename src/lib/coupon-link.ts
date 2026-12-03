"use client";
/**
 * Coupon links (Faisal 3-DEC-2026): app.stupanel.com/billing?coupon=EID25 fills the code in by itself.
 * The code is kept in this browser for 14 days, so it survives signing in or making an account first.
 */
const KEY = "sp_coupon";
const KEEP = 14 * 864e5;

export function keepCouponCode(code: string) {
  const c = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 50);
  if (!c) return;
  try { localStorage.setItem(KEY, JSON.stringify({ c, at: Date.now() })); } catch { /* private window */ }
}

export function savedCouponCode(): string {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { c?: string; at?: number } | null;
    if (!v?.c || !v.at || Date.now() - v.at > KEEP) return "";
    return v.c;
  } catch { return ""; }
}

export function forgetCouponCode() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export const daysText = (d: number) => (d % 30 === 0 && d >= 30 ? `${d / 30} month${d === 30 ? "" : "s"}` : `${d} day${d === 1 ? "" : "s"}`);
