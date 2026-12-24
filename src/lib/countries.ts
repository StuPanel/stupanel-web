/**
 * Countries a studio can pick when it starts (Faisal 2-DEC-2026). Picking one sets the studio's
 * currency, phone code, time zone, tax name and the usual ways clients pay; all can be changed later
 * in Settings. `name` is what is saved as the studio's country.
 */
export type Country = {
  code: string; name: string; dial: string; currency: string; tz: string; tzLabel: string;
  tax: string; pay: string; phone: string;
};

/**
 * The number without its country code, however it was typed or filled in: "01712…", "+880 1712…", "8801712…" and
 * "008801712…" all give "1712…". A local number that happens to start with the same digits is left alone.
 */
export function localPhone(dial: string, typed: string): string {
  const code = dial.replace(/\D/g, "");
  let d = typed.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith(code) && (typed.trim().startsWith("+") || d.length - code.length >= 9)) d = d.slice(code.length);
  return d.replace(/^0+/, "");
}

export const COUNTRIES: Country[] = [
  { code: "BD", name: "Bangladesh", dial: "+880", currency: "BDT", tz: "Asia/Dhaka", tzLabel: "Dhaka, GMT+6", tax: "VAT", pay: "bKash, Nagad, Rocket, bank", phone: "1XXXXXXXXX" },
  { code: "IN", name: "India", dial: "+91", currency: "INR", tz: "Asia/Kolkata", tzLabel: "Kolkata, GMT+5:30", tax: "GST", pay: "UPI, bank, card", phone: "9XXXXXXXXX" },
  { code: "PK", name: "Pakistan", dial: "+92", currency: "PKR", tz: "Asia/Karachi", tzLabel: "Karachi, GMT+5", tax: "Sales tax", pay: "JazzCash, Easypaisa, bank", phone: "3XXXXXXXXX" },
  { code: "NP", name: "Nepal", dial: "+977", currency: "NPR", tz: "Asia/Kathmandu", tzLabel: "Kathmandu, GMT+5:45", tax: "VAT", pay: "eSewa, Khalti, bank", phone: "98XXXXXXXX" },
  { code: "LK", name: "Sri Lanka", dial: "+94", currency: "LKR", tz: "Asia/Colombo", tzLabel: "Colombo, GMT+5:30", tax: "VAT", pay: "Bank, card", phone: "7XXXXXXXX" },
  { code: "BT", name: "Bhutan", dial: "+975", currency: "BTN", tz: "Asia/Thimphu", tzLabel: "Thimphu, GMT+6", tax: "Sales tax", pay: "Bank, mBoB", phone: "17XXXXXX" },
  { code: "MV", name: "Maldives", dial: "+960", currency: "MVR", tz: "Indian/Maldives", tzLabel: "Malé, GMT+5", tax: "GST", pay: "Bank, card", phone: "7XXXXXX" },
  { code: "AE", name: "United Arab Emirates", dial: "+971", currency: "AED", tz: "Asia/Dubai", tzLabel: "Dubai, GMT+4", tax: "VAT", pay: "Card, bank", phone: "5XXXXXXXX" },
  { code: "SA", name: "Saudi Arabia", dial: "+966", currency: "SAR", tz: "Asia/Riyadh", tzLabel: "Riyadh, GMT+3", tax: "VAT", pay: "mada, card, bank", phone: "5XXXXXXXX" },
  { code: "QA", name: "Qatar", dial: "+974", currency: "QAR", tz: "Asia/Qatar", tzLabel: "Doha, GMT+3", tax: "VAT", pay: "Card, bank", phone: "3XXXXXXX" },
  { code: "KW", name: "Kuwait", dial: "+965", currency: "KWD", tz: "Asia/Kuwait", tzLabel: "Kuwait, GMT+3", tax: "VAT", pay: "KNET, card, bank", phone: "5XXXXXXX" },
  { code: "OM", name: "Oman", dial: "+968", currency: "OMR", tz: "Asia/Muscat", tzLabel: "Muscat, GMT+4", tax: "VAT", pay: "Card, bank", phone: "9XXXXXXX" },
  { code: "BH", name: "Bahrain", dial: "+973", currency: "BHD", tz: "Asia/Bahrain", tzLabel: "Manama, GMT+3", tax: "VAT", pay: "BenefitPay, card, bank", phone: "3XXXXXXX" },
  { code: "MY", name: "Malaysia", dial: "+60", currency: "MYR", tz: "Asia/Kuala_Lumpur", tzLabel: "Kuala Lumpur, GMT+8", tax: "SST", pay: "DuitNow, FPX, card", phone: "1XXXXXXXX" },
  { code: "SG", name: "Singapore", dial: "+65", currency: "SGD", tz: "Asia/Singapore", tzLabel: "Singapore, GMT+8", tax: "GST", pay: "PayNow, card, bank", phone: "8XXXXXXX" },
  { code: "ID", name: "Indonesia", dial: "+62", currency: "IDR", tz: "Asia/Jakarta", tzLabel: "Jakarta, GMT+7", tax: "VAT", pay: "Bank, e-wallet, card", phone: "8XXXXXXXXX" },
  { code: "TH", name: "Thailand", dial: "+66", currency: "THB", tz: "Asia/Bangkok", tzLabel: "Bangkok, GMT+7", tax: "VAT", pay: "PromptPay, bank, card", phone: "8XXXXXXXX" },
  { code: "PH", name: "Philippines", dial: "+63", currency: "PHP", tz: "Asia/Manila", tzLabel: "Manila, GMT+8", tax: "VAT", pay: "GCash, bank, card", phone: "9XXXXXXXXX" },
  { code: "VN", name: "Vietnam", dial: "+84", currency: "VND", tz: "Asia/Ho_Chi_Minh", tzLabel: "Ho Chi Minh City, GMT+7", tax: "VAT", pay: "Bank, card", phone: "9XXXXXXXX" },
  { code: "MM", name: "Myanmar", dial: "+95", currency: "MMK", tz: "Asia/Yangon", tzLabel: "Yangon, GMT+6:30", tax: "Commercial tax", pay: "KBZPay, bank", phone: "9XXXXXXXX" },
  { code: "CN", name: "China", dial: "+86", currency: "CNY", tz: "Asia/Shanghai", tzLabel: "Beijing, GMT+8", tax: "VAT", pay: "WeChat Pay, Alipay, bank", phone: "1XXXXXXXXXX" },
  { code: "JP", name: "Japan", dial: "+81", currency: "JPY", tz: "Asia/Tokyo", tzLabel: "Tokyo, GMT+9", tax: "Consumption tax", pay: "Bank, card", phone: "90XXXXXXXX" },
  { code: "KR", name: "South Korea", dial: "+82", currency: "KRW", tz: "Asia/Seoul", tzLabel: "Seoul, GMT+9", tax: "VAT", pay: "Bank, card", phone: "10XXXXXXXX" },
  { code: "AF", name: "Afghanistan", dial: "+93", currency: "AFN", tz: "Asia/Kabul", tzLabel: "Kabul, GMT+4:30", tax: "Sales tax", pay: "Bank, cash", phone: "7XXXXXXXX" },
  { code: "TR", name: "Turkey", dial: "+90", currency: "TRY", tz: "Europe/Istanbul", tzLabel: "Istanbul, GMT+3", tax: "VAT", pay: "Bank, card", phone: "5XXXXXXXXX" },
  { code: "EG", name: "Egypt", dial: "+20", currency: "EGP", tz: "Africa/Cairo", tzLabel: "Cairo, GMT+2", tax: "VAT", pay: "Vodafone Cash, bank, card", phone: "1XXXXXXXXX" },
  { code: "NG", name: "Nigeria", dial: "+234", currency: "NGN", tz: "Africa/Lagos", tzLabel: "Lagos, GMT+1", tax: "VAT", pay: "Bank transfer, card", phone: "8XXXXXXXXX" },
  { code: "KE", name: "Kenya", dial: "+254", currency: "KES", tz: "Africa/Nairobi", tzLabel: "Nairobi, GMT+3", tax: "VAT", pay: "M-Pesa, bank, card", phone: "7XXXXXXXX" },
  { code: "ZA", name: "South Africa", dial: "+27", currency: "ZAR", tz: "Africa/Johannesburg", tzLabel: "Johannesburg, GMT+2", tax: "VAT", pay: "EFT, card", phone: "7XXXXXXXX" },
  { code: "GB", name: "United Kingdom", dial: "+44", currency: "GBP", tz: "Europe/London", tzLabel: "London, GMT+0", tax: "VAT", pay: "Card, bank transfer", phone: "7XXXXXXXXX" },
  { code: "IE", name: "Ireland", dial: "+353", currency: "EUR", tz: "Europe/Dublin", tzLabel: "Dublin, GMT+0", tax: "VAT", pay: "Card, bank transfer", phone: "8XXXXXXXX" },
  { code: "DE", name: "Germany", dial: "+49", currency: "EUR", tz: "Europe/Berlin", tzLabel: "Berlin, GMT+1", tax: "VAT", pay: "Bank transfer, card, PayPal", phone: "15XXXXXXXXX" },
  { code: "FR", name: "France", dial: "+33", currency: "EUR", tz: "Europe/Paris", tzLabel: "Paris, GMT+1", tax: "VAT", pay: "Card, bank transfer", phone: "6XXXXXXXX" },
  { code: "IT", name: "Italy", dial: "+39", currency: "EUR", tz: "Europe/Rome", tzLabel: "Rome, GMT+1", tax: "VAT", pay: "Card, bank transfer", phone: "3XXXXXXXXX" },
  { code: "ES", name: "Spain", dial: "+34", currency: "EUR", tz: "Europe/Madrid", tzLabel: "Madrid, GMT+1", tax: "VAT", pay: "Bizum, card, bank", phone: "6XXXXXXXX" },
  { code: "NL", name: "Netherlands", dial: "+31", currency: "EUR", tz: "Europe/Amsterdam", tzLabel: "Amsterdam, GMT+1", tax: "VAT", pay: "iDEAL, card, bank", phone: "6XXXXXXXX" },
  { code: "SE", name: "Sweden", dial: "+46", currency: "SEK", tz: "Europe/Stockholm", tzLabel: "Stockholm, GMT+1", tax: "VAT", pay: "Swish, card, bank", phone: "7XXXXXXXX" },
  { code: "US", name: "United States", dial: "+1", currency: "USD", tz: "America/New_York", tzLabel: "New York, GMT−5", tax: "Sales tax", pay: "Card, Zelle, bank", phone: "2XXXXXXXXX" },
  { code: "CA", name: "Canada", dial: "+1", currency: "CAD", tz: "America/Toronto", tzLabel: "Toronto, GMT−5", tax: "GST", pay: "Interac, card, bank", phone: "4XXXXXXXXX" },
  { code: "AU", name: "Australia", dial: "+61", currency: "AUD", tz: "Australia/Sydney", tzLabel: "Sydney, GMT+10", tax: "GST", pay: "Bank transfer, card", phone: "4XXXXXXXX" },
  { code: "NZ", name: "New Zealand", dial: "+64", currency: "NZD", tz: "Pacific/Auckland", tzLabel: "Auckland, GMT+12", tax: "GST", pay: "Bank transfer, card", phone: "2XXXXXXXX" },
];

export const COUNTRY_BY_CODE = new Map(COUNTRIES.map(c => [c.code, c]));
export const countryByName = (name?: string | null) => COUNTRIES.find(c => c.name.toLowerCase() === (name ?? "").trim().toLowerCase());

/** Currency signs; others show their code ("QAR 5,000"). */
export const CURRENCY_SIGN: Record<string, string> = {
  BDT: "৳", INR: "₹", PKR: "Rs", NPR: "Rs", LKR: "Rs", USD: "$", CAD: "$", AUD: "$", NZD: "$", SGD: "$", GBP: "£", EUR: "€",
  MYR: "RM", JPY: "¥", CNY: "¥", KRW: "₩", PHP: "₱", THB: "฿", TRY: "₺", NGN: "₦", ZAR: "R", IDR: "Rp", VND: "₫",
};
