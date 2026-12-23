/** A likely typo in a common email address ("gmial.com", "gmail.con") → the fixed address, else "". */
const MAIL_DOMAINS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com", "ymail.com"];
/** Real ones that only look like a typo. */
const REAL = new Set(["mail.com", "email.com", "me.com", "gmx.com", "aol.com", "yahoo.co.uk", "yahoo.co.in", "yahoo.in", "yahoo.ca", "hotmail.co.uk", "live.co.uk"]);
export function emailFix(v: string) {
  const m = /^([^\s@]+)@([^\s@]+)$/.exec(v.trim().toLowerCase());
  if (!m) return "";
  const [, user, dom] = m;
  if (MAIL_DOMAINS.includes(dom) || REAL.has(dom)) return "";
  const dist = (a: string, b: string) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  let best = "", bestD = 3;
  for (const k of MAIL_DOMAINS) { const x = dist(dom, k); if (x < bestD) { best = k; bestD = x; } }
  // "gmail" with no ending, or one or two letters off a common address.
  if (!best && /^(gmail|gmal|gmial|gamil|yahoo|hotmail|outlook)$/.test(dom)) best = dom.startsWith("g") ? "gmail.com" : `${dom}.com`;
  return best ? `${user}@${best}` : "";
}
