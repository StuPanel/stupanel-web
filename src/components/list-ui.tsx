"use client";

import { SearchField } from "@/components/ui/apple";

/** DESIGN_SYSTEM §6: every list page has a search pill that filters live. */
/** The list search: StuPanel's one search box (see SearchField). */
export function SearchPill({ value, onChange, placeholder = "Search…" }: {
  value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return <SearchField value={value} onChange={onChange} placeholder={placeholder} />;
}

/** DESIGN_SYSTEM §6: loading = skeleton shimmer, not a lone spinner. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="bg-white rounded-[18px] p-4 flex items-center gap-3 shadow-sm">
          <div className="sp-skel w-10 h-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="sp-skel h-3.5 w-2/5 rounded-full" />
            <div className="sp-skel h-3 w-3/5 rounded-full" />
          </div>
          <div className="sp-skel h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Case-insensitive match of a query against any of the given fields. */
export function matches(q: string, ...fields: (string | number | null | undefined)[]) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return fields.some(f => f != null && String(f).toLowerCase().includes(s));
}
