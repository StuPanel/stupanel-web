"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";
import { API_URL as API } from "@/lib/api";


function VerifyEmailContent() {
  const params = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  // Signed in on this device already → the app; otherwise the sign-in page is next.
  const [signedIn, setSignedIn] = useState(false);
  const next = signedIn ? "/dashboard" : "/login";

  useEffect(() => {
    const here = !!localStorage.getItem("access_token");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSignedIn(here);
    const token = params.get("token");
    if (!token) {
      setStatus("error");
      setMessage("Invalid verification link.");
      return;
    }

    fetch(`${API}/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          setStatus("success");
          setTimeout(() => router.replace(here ? "/dashboard" : "/login"), 3000);
        } else {
          setStatus("error");
          setMessage(data.message || "Verification failed. Link may be expired.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Something went wrong. Please try again.");
      });
  }, [params, router]);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-[#E4E0EC] p-10 max-w-md w-full text-center">
      {status === "loading" && (
        <>
          <Loader2 className="w-14 h-14 text-[#7D5CEF] animate-spin mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-[#17151F]">Verifying your email...</h1>
          <p className="text-[#6B6680] mt-2 text-sm">Please wait a moment.</p>
        </>
      )}

      {status === "success" && (
        <>
          <CheckCircle className="w-14 h-14 text-[#1F8A5B] mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-[#17151F]">Your email is verified</h1>
          <p className="text-[#6B6680] mt-2 text-sm">{signedIn ? "Opening your studio…" : "Now sign in and set up your studio."}</p>
          <button onClick={() => router.replace(next)}
            className="mt-6 inline-flex items-center justify-center h-11 bg-[#7D5CEF] text-white text-sm font-semibold px-7 rounded-lg hover:bg-[#5B3FD0] transition-colors">
            {signedIn ? "Open my studio" : "Sign in"}
          </button>
        </>
      )}

      {status === "error" && (
        <>
          <XCircle className="w-14 h-14 text-[#C2304F] mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-[#17151F]">This link didn&apos;t work</h1>
          <p className="text-[#6B6680] mt-2 text-sm">{message}</p>
          {!signedIn && <p className="text-[#6B6680] mt-2 text-sm">Sign in with your email and password. If your email still needs verifying, you can get a new link there.</p>}
          <button
            onClick={() => router.replace(next)}
            className="mt-6 inline-flex items-center justify-center h-11 bg-[#7D5CEF] text-white text-sm font-semibold px-7 rounded-lg hover:bg-[#5B3FD0] transition-colors"
          >
            {signedIn ? "Go to my studio" : "Go to sign in"}
          </button>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen bg-[#F7F5FB] flex items-center justify-center p-4 sp-shell">
      <Suspense
        fallback={
          <div className="bg-white rounded-2xl shadow-sm border border-[#E4E0EC] p-10 max-w-md w-full text-center">
            <Loader2 className="w-14 h-14 text-[#7D5CEF] animate-spin mx-auto mb-4" />
            <h1 className="text-xl font-semibold text-[#17151F]">Loading...</h1>
          </div>
        }
      >
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}
