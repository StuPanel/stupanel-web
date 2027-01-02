/** Time zone and phone number of a new studio, from the country it chose and the device it is opened on. */
import { COUNTRIES, localPhone, type Country } from "@/lib/countries";

/** Countries with several time zones: one zone for all of them would be wrong for many. */
const MANY = new Set(["US", "CA", "AU", "ID"]);

/** Every time zone of a country, when the browser knows them. */
function zonesOf(code: string): string[] | null {
  try {
    const l = new Intl.Locale(`und-${code}`) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };
    const z = l.getTimeZones?.() ?? l.timeZones;
    return Array.isArray(z) && z.length ? z : null;
  } catch { return null; }
}
export const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } };

/** Two names for the same clock all year ("Asia/Calcutta" and "Asia/Kolkata"). */
function sameClock(a: string, b: string) {
  const at = (tz: string, month: number) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(Date.UTC(2027, month, 15, 12));
  try { return at(a, 0) === at(b, 0) && at(a, 6) === at(b, 6); } catch { return false; }
}

/**
 * The device's own time zone when it is one of the chosen country's; otherwise the country's main one. Someone who sets
 * up a studio for another country never gets the time of where they are now.
 */
export function zoneFor(c: Country, device = deviceZone(), here: string | null = null, zones = zonesOf(c.code)): string {
  if (!device || sameClock(device, c.tz)) return c.tz;
  if (zones) return zones.includes(device) ? device : c.tz;
  return here === c.code && MANY.has(c.code) ? device : c.tz;
}
/** "Los Angeles time" when it is not the country's main zone. */
export const zoneLabel = (c: Country, tz: string) => (tz === c.tz ? c.tzLabel : `${tz.split("/").pop()!.replace(/_/g, " ")} time`);

/** Every phone code once, in the order of the countries. */
export const DIALS = [...new Set(COUNTRIES.map(c => c.dial))];
/** The code a saved number starts with ("+8801712…" → "+880"), or "". */
export const dialIn = (phone: string) => (phone.trim().startsWith("+") ? [...DIALS].sort((a, b) => b.length - a.length).find(d => phone.replace(/[\s-]/g, "").startsWith(d)) ?? "" : "");
/** The whole number: one that was typed with its own "+code" keeps that code. */
export function wholePhone(dial: string, typed: string): string {
  const own = dialIn(typed);
  if (typed.trim().startsWith("+") && !own) { const d = typed.replace(/\D/g, ""); return d.length > 5 ? `+${d}` : ""; }
  if (own) dial = own;
  const local = localPhone(dial, typed);
  return local ? `${dial}${local}` : "";
}
