/**
 * Which country this visitor is opening StuPanel from, so sign-up can suggest it (Faisal 2-DEC-2026).
 * Vercel adds the country to every request; nothing is stored and no other service is asked.
 * Only a suggestion: VPNs and travel can make it wrong, and the person picks their own country.
 */
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const c = (req.headers.get("x-vercel-ip-country") ?? "").toUpperCase();
  return NextResponse.json({ country: /^[A-Z]{2}$/.test(c) ? c : null }, { headers: { "cache-control": "no-store" } });
}
