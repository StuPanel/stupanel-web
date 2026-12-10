/**
 * Payment accounts (Faisal 10-DEC-2026): one list — the studio's accounts — is both where money comes in
 * and how clients pay. The API sends it as `payAccounts` (accounts/pay-accounts.ts); every client page
 * shows it from there, so a change in Settings → Payment accounts shows everywhere at once.
 */
export type PayAccount = {
  id: string; provider: string; title: string; how: string; kind: string | null; number: string;
  accountName: string | null; bankName: string | null; branch: string | null; routing: string | null;
  qrUrl: string | null; payLink: string | null; note: string | null; isMain: boolean;
};

/** A studio account as Settings and Accounts edit it (GET /accounts). */
export type StudioAccount = {
  id: string; name: string; type: string; kind?: string | null; accountNumber?: string | null; accountName?: string | null;
  bankName?: string | null; branch?: string | null; routingNumber?: string | null; showToClients?: boolean;
  qrUrl?: string | null; payLink?: string | null; clientNote?: string | null;
  openingBalance: number; balance: number; isDefault: boolean; isActive: boolean; sortOrder?: number;
};

export const PROVIDERS = [
  { id: "bkash", label: "bKash", mark: "bK", bg: "#E2136E", fg: "#FFFFFF", mobile: true },
  { id: "nagad", label: "Nagad", mark: "N", bg: "#EC1C24", fg: "#FFFFFF", mobile: true },
  { id: "rocket", label: "Rocket", mark: "R", bg: "#8C3494", fg: "#FFFFFF", mobile: true },
  { id: "upay", label: "Upay", mark: "U", bg: "#0E4DA4", fg: "#FFD200", mobile: true },
  { id: "bank", label: "Bank", mark: "", bg: "#E3F4EE", fg: "#0B7F60", mobile: false },
  { id: "cash", label: "Cash", mark: "", bg: "#E6F4EC", fg: "#1C7A4A", mobile: false },
  { id: "other", label: "Other", mark: "", bg: "#EEF4F2", fg: "#4A6762", mobile: false },
] as const;
export const providerOf = (id?: string | null) => PROVIDERS.find(p => p.id === id) ?? PROVIDERS[PROVIDERS.length - 1];
export const isMobile = (id?: string | null) => !!providerOf(id).mobile;

export const MOBILE_KINDS = [
  { id: "personal", label: "Personal", sub: "Send Money" },
  { id: "merchant", label: "Merchant", sub: "Payment · QR" },
  { id: "agent", label: "Agent", sub: "Cash In" },
] as const;
export const BANK_KINDS = [
  { id: "current", label: "Current" },
  { id: "savings", label: "Savings" },
] as const;
export const kindLabel = (k?: string | null) => [...MOBILE_KINDS, ...BANK_KINDS].find(x => x.id === k)?.label ?? "";

/** "01866364168" → "01866-364168" (mobile numbers only; anything else as it is). */
export function showNumber(n?: string | null): string {
  const d = (n ?? "").replace(/\D/g, "");
  if (/^01\d{9}$/.test(d)) return `${d.slice(0, 5)}-${d.slice(5)}`;
  // Rocket: the mobile number and one more digit — 01866-364168-9
  return /^01\d{10}$/.test(d) ? `${d.slice(0, 5)}-${d.slice(5, 11)}-${d.slice(11)}` : (n ?? "");
}

/** The words a client copies for a bank account. */
export function bankText(a: PayAccount): string {
  return [a.accountName && `Name: ${a.accountName}`, `Account: ${a.number}`, a.bankName && `Bank: ${a.bankName}`, a.branch && `Branch: ${a.branch}`, a.routing && `Routing: ${a.routing}`]
    .filter(Boolean).join("\n");
}
