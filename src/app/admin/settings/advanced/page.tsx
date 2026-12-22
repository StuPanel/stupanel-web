import { redirect } from "next/navigation";

/** The raw list of stored keys is gone (22-DEC-2026): every setting has its own place in Settings. */
export default function AdvancedRedirect() { redirect("/admin/settings"); }
