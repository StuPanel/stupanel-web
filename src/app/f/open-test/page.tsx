"use client";
/**
 * A one-off check page (Faisal 19-DEC-2026): which way of leaving an app's own browser (imo, Messenger,
 * WhatsApp…) for Chrome really works on his phone. Each button tries one way; the page that opens in
 * Chrome says which number worked. No data is saved or sent anywhere.
 */
import { useEffect, useState, type CSSProperties } from "react";

const HOST = "app.stupanel.com";
const PATH = "/f/open-test";

function target(n: number) {
  return `https://${HOST}${PATH}?ok=${n}`;
}
function intentUrl(n: number, chrome: boolean) {
  const fallback = encodeURIComponent(target(n) + "&fb=1");
  return `intent://${HOST}${PATH}?ok=${n}#Intent;scheme=https;${chrome ? "package=com.android.chrome;" : ""}S.browser_fallback_url=${fallback};end`;
}

export default function OpenTest() {
  const [ua, setUa] = useState("");
  const [ok, setOk] = useState<string | null>(null);
  const [fb, setFb] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const read = setTimeout(() => { setUa(navigator.userAgent); setOk(sp.get("ok")); setFb(sp.get("fb") === "1"); }, 0);
    // Way 6: leave by itself, with no tap at all.
    const go = sp.get("auto") === "1" ? setTimeout(() => { window.location.href = intentUrl(6, true); }, 600) : undefined;
    return () => { clearTimeout(read); clearTimeout(go); };
  }, []);

  const app = /FB_IAB|FBAN|FBAV/.test(ua) ? "Facebook / Messenger" : /Instagram/.test(ua) ? "Instagram" : /imo/i.test(ua) ? "imo" : /WhatsApp/i.test(ua) ? "WhatsApp" : /Telegram/i.test(ua) ? "Telegram" : /; wv\)/.test(ua) ? "কোনো অ্যাপের ভেতরের ব্রাউজার" : /Chrome\//.test(ua) ? "Chrome" : "অন্য ব্রাউজার";

  const btn: CSSProperties = { display: "block", width: "100%", padding: "16px 14px", margin: "0 0 10px", borderRadius: 14, border: "1px solid #D9D4E6", background: "#fff", fontSize: 16, fontWeight: 600, color: "#17151F", textAlign: "left", textDecoration: "none" };

  if (ok) {
    return (
      <main style={{ minHeight: "100dvh", padding: 24, fontFamily: "system-ui, sans-serif", background: "#F4FBF7", color: "#0F3D2A" }}>
        <p style={{ fontSize: 64, margin: "40px 0 8px" }}>✓</p>
        <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>{ok} নম্বর কাজ করেছে</h1>
        <p style={{ fontSize: 16, margin: "0 0 16px" }}>এখন খোলা আছে: <b>{app}</b>{fb ? " (Chrome পাওয়া যায়নি, তাই অন্য পথে এসেছে)" : ""}</p>
        <p style={{ fontSize: 15 }}>Claude-কে শুধু লিখে পাঠান: &quot;{ok} নম্বর কাজ করেছে, অ্যাপ: …&quot;</p>
      </main>
    );
  }

  return (
    <main style={{ minHeight: "100dvh", padding: 20, fontFamily: "system-ui, sans-serif", background: "#F5F3FA", color: "#17151F" }}>
      <h1 style={{ fontSize: 22, margin: "8px 0 4px" }}>Chrome-এ খোলার পরীক্ষা</h1>
      <p style={{ fontSize: 14, color: "#4A4658", margin: "0 0 4px" }}>এখন খোলা আছে: <b>{app}</b></p>
      <p style={{ fontSize: 14, color: "#4A4658", margin: "0 0 18px" }}>একটা একটা করে চাপুন। যেটা চাপলে Chrome খুলে সবুজ ✓ দেখায়, সেই নম্বরটা লিখে রাখুন। তারপর ফিরে এসে পরেরটা চাপুন।</p>

      <a style={btn} href={intentUrl(1, true)}>১. Chrome-এ খুলুন (সরাসরি)</a>
      <a style={btn} href={intentUrl(2, false)}>২. ফোনের ব্রাউজারে খুলুন</a>
      <a style={btn} href={`googlechrome://navigate?url=${encodeURIComponent(target(3))}`}>৩. Chrome-এ খুলুন (অন্য পথ)</a>
      <a style={btn} href={target(4)} target="_blank" rel="noopener">৪. নতুন জায়গায় খুলুন</a>
      <button type="button" style={btn} onClick={() => { window.open(target(5), "_blank"); }}>৫. বাইরে খুলুন</button>
      <a style={btn} href={`${PATH}?auto=1`}>৬. নিজে থেকে চলে যাওয়া (চাপার পর কিছু না ছুঁয়ে ১ সেকেন্ড অপেক্ষা করুন)</a>

      <button type="button" style={{ ...btn, background: "#17151F", color: "#fff", textAlign: "center", marginTop: 16 }}
        onClick={async () => { try { await navigator.clipboard.writeText(ua); setCopied(true); } catch { setCopied(false); } }}>
        {copied ? "কপি হয়েছে" : "অ্যাপের তথ্য কপি করুন"}
      </button>
      <p style={{ fontSize: 12, color: "#6B6780", wordBreak: "break-all", marginTop: 8 }}>{ua}</p>
    </main>
  );
}
