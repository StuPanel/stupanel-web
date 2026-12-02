"use client";

/** WhatsApp templates live in Settings → Messages, for owners and for managers given them (Faisal 2-DEC-2026). Old links land there. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function WhatsAppPage() {
  const router = useRouter();
  useEffect(() => { router.replace("/settings?pane=whatsapp"); }, [router]);
  return null;
}
