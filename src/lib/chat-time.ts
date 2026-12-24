const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();

/** When a message was written, short. By the calendar: last evening's message is "Yesterday" this morning. */
export function chatTime(iso: string) {
  const d = new Date(iso);
  const days = Math.round((midnight(new Date()) - midnight(d)) / 86400000);
  if (days <= 0) return d.toLocaleTimeString("en-BD", { hour: "2-digit", minute: "2-digit", hour12: true });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString("en-BD", { weekday: "short" });
  return `${d.getDate()} ${MON[d.getMonth()]}`;
}

/** The first sentence of an API error, or the usual words. */
export async function saidBy(r: Response, usual: string) {
  const d = await r.json().catch(() => ({}));
  const m = Array.isArray(d?.message) ? d.message[0] : d?.message;
  return typeof m === "string" && m ? m : usual;
}
