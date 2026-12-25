"use client";
import { CloudOff } from "lucide-react";
import { EmptyState } from "./apple";

/** A list or page that could not be read (no internet, a busy server): says so and offers another try. Never "nothing here". */
export function CouldNotLoad({ what, onRetry }: { /** "your galleries" */ what: string; onRetry: () => void }) {
  return <div role="alert"><EmptyState icon={CloudOff} title={`Could not load ${what}`} text="Please check your internet and try again."
    action={<button type="button" onClick={onRetry} className="h-11 px-5 rounded-full bg-[#17151F] text-white text-sm font-semibold">Try again</button>} /></div>;
}
