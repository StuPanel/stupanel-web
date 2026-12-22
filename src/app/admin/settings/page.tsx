"use client";

/** /admin/settings: the list on a phone (drawn by the layout); on a computer the first part opens beside it. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SettingsHome() {
  const router = useRouter();
  useEffect(() => { if (window.matchMedia("(min-width: 1024px)").matches) router.replace("/admin/settings/menu"); }, [router]);
  return null;
}
