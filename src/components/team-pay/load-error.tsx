"use client";

import { WifiOff } from "lucide-react";
import { EmptyState, MainButton } from "@/components/ui/apple";

/** A list that did not load must never look like "nobody is owed". */
export function LoadError({ onRetry, what }: { onRetry: () => void; what?: string }) {
  return <EmptyState icon={WifiOff} title={what ?? "Couldn't load this"} text="Check your internet and try again." action={<MainButton onClick={onRetry}>Try again</MainButton>} />;
}
