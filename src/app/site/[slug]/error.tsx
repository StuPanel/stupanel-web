"use client";
/** The page could not be loaded (the server did not answer twice). It tries again by itself once. */
import { useEffect } from "react";
import { SitePlain } from "@/components/site/site-plain";

export default function SiteTrouble() {
  useEffect(() => {
    const at = "sp_site_again";
    try {
      if (Date.now() - Number(sessionStorage.getItem(at) || 0) < 60_000) return;
      sessionStorage.setItem(at, String(Date.now()));
    } catch { return; }
    const t = setTimeout(() => window.location.reload(), 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <SitePlain title="This page did not load" text="Something went wrong for a moment. Please try again.">
      <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 22, minHeight: 46, padding: "0 28px", border: 0, borderRadius: 999, background: "#2A2622", color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer" }}>Try again</button>
    </SitePlain>
  );
}
