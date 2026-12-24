"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { setStudioCurrency } from "@/lib/format";
import { setStudioCountry } from "@/lib/phone";

export interface UserProfile {
  id?: string;
  firstName: string;
  lastName?: string;
  role: string;
  avatarUrl?: string | null;
  email: string;
  emailVerified: boolean;
  impersonatedBy?: string | null;
  /** Manager only: areas the owner allowed. */
  permissions?: string[];
  company: { name: string; sessionTimeoutMinutes?: number; onboardingCompleted?: boolean };
}

interface AuthContextValue {
  user: UserProfile | null;
  ready: boolean;
  emailVerified: boolean;
  companyLogo: string;
  companyName: string;
  /** Studio currency code, e.g. "BDT", "USD". */
  currency: string;
  setCompanyLogo: (url: string) => void;
  setCompanyName: (name: string) => void;
  refetchUser: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  ready: false,
  emailVerified: true,
  companyLogo: "",
  companyName: "",
  currency: "BDT",
  setCompanyLogo: () => {},
  setCompanyName: () => {},
  refetchUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [companyLogo, setCompanyLogo] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [currency, setCurrency] = useState("BDT");

  const load = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token) { setReady(true); return; }
    try {
      const [meRes, compRes] = await Promise.all([
        apiFetch(`${API}/auth/me`),
        apiFetch(`${API}/companies/me`),
      ]);
      if (meRes.ok) {
        const data = await meRes.json();
        setUser(data);
      }
      if (compRes.ok) {
        const comp = await compRes.json();
        setCompanyLogo(comp.logoUrl ?? "");
        if (comp.name)   setCompanyName(comp.name);
        setStudioCurrency(comp.currency);
        setStudioCountry(comp.country);
        setCurrency(comp.currency || "BDT");
      }
    } catch {
      // network error — don't crash, just proceed
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    load();

    // Update logo from branding settings page
    function onBranding(e: Event) {
      const d = (e as CustomEvent).detail;
      if (d && "logoUrl" in d) setCompanyLogo(d.logoUrl ?? ""); // null/"" = logo removed
      if (d?.companyName) setCompanyName(d.companyName);
      if (d?.currency) { setStudioCurrency(d.currency); setCurrency(d.currency); }
      if (d && "country" in d) setStudioCountry(d.country);
    }
    window.addEventListener("branding-updated", onBranding);
    return () => window.removeEventListener("branding-updated", onBranding);
  }, [load]);

  return (
    <AuthContext.Provider value={{
      user,
      ready,
      emailVerified: user?.emailVerified ?? true,
      companyLogo,
      companyName,
      currency,
      setCompanyLogo,
      setCompanyName,
      refetchUser: load,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
