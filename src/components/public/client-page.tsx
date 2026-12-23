import { LeaveInAppBrowser } from "@/components/leave-in-app-browser";

/**
 * Around every page a client opens from a link. `sp-client` makes the quiet grey words a little darker there
 * (globals.css): clients of every age read these on a phone, often outdoors.
 */
export function ClientPage({ children }: { children: React.ReactNode }) {
  return <div className="sp-client contents"><LeaveInAppBrowser />{children}</div>;
}
