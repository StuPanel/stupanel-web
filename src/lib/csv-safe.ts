/** A typed word that Excel would run as a formula ("=…") is saved as plain text. Numbers, and phone numbers, stay as they are. */
export function csvSafe(v: string | number | null | undefined) {
  const t = String(v ?? "");
  return typeof v === "string" && /^[=+\-@\t\r]/.test(t) && !/^\+?[\d ()-]+$/.test(t) ? `'${t}` : t;
}
