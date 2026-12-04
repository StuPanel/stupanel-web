import type { Metadata, Viewport } from "next";
import AdminShell from "./admin-shell";

/** The admin panel installs as its own app ("StuPanel Admin") on a phone or computer (Faisal 4-DEC-2026). */
export const metadata: Metadata = {
  title: { default: "StuPanel Admin", template: "%s | StuPanel Admin" },
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "SP Admin", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#17151F", viewportFit: "cover" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
