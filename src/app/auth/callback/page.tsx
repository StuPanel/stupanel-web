"use client";

import { managerStartsInMember } from "@/components/layout/panel-switch";
import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setAccessTokenCookie } from "@/lib/auth-cookie";
import { takeAfterLogin } from "@/lib/studio-session";
import { isSupportToken, startSupportTab } from "@/lib/support-tab";

function CallbackHandler() {
  const params = useSearchParams();

  useEffect(() => {
    // Team "login as studio" passes the token in the #hash (never sent to any server)
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const pick = (k: string) => hash.get(k) ?? params.get(k);
    const token = pick("token");
    const onboarding = pick("onboarding");
    const isNewUser = pick("isNewUser");
    const role = pick("role") ?? "owner";
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);

    if (!token) {
      window.location.href = "/login?error=google_failed";
      return;
    }

    // A support visit stays in this tab: the person's own studio sign-in is not touched.
    if (isSupportToken(token)) { startSupportTab(token); window.location.href = "/dashboard"; return; }

    localStorage.setItem("access_token", token);
    localStorage.setItem("user_role", role);
    localStorage.setItem("sp_signin_at", String(Date.now())); // a new sign-in (components/setup-nudge)
    setAccessTokenCookie(token);

    // Came from an invite link → back there to accept it. From an email link → that page (not for a brand-new studio).
    const after = takeAfterLogin();
    if (after && (after.startsWith("/invite/") || after === "/app-login" || after === "/own-studio")) { window.location.href = after; return; }
    if (after && isNewUser !== "true" && onboarding !== "true" && (role !== "staff" || after.startsWith("/member/"))) { window.location.href = after; return; }

    if (role === "staff" || managerStartsInMember()) {
      window.location.href = "/member/dashboard";
      return;
    }

    // New Google user → collect password, phone, company name first
    if (isNewUser === "true") {
      window.location.href = "/complete-profile";
      return;
    }

    if (onboarding === "true") {
      window.location.href = "/onboarding";
    } else {
      window.location.href = "/dashboard";
    }
  }, [params]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F5FB]">
      <div className="text-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#7D5CEF] mx-auto mb-3" />
        <p className="text-[#4A4658] text-sm">Signing you in...</p>
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5FB]">
        <Loader2 className="w-8 h-8 animate-spin text-[#7D5CEF]" />
      </div>
    }>
      <CallbackHandler />
    </Suspense>
  );
}
