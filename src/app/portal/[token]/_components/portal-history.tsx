"use client";

/** Every payment and everything the studio gave back, newest first, a page at a time: for Money, and for one program. */
import { studioDate } from "@/lib/studio-clock";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle, Loader2, RotateCcw } from "lucide-react";
import { API_URL as API } from "@/lib/api";
import { askPortal } from "@/lib/portal-part";
import { isRec, nums } from "@/lib/use-section";
import { NotFresh, NotLoaded } from "@/components/ui/section-state";
import { money } from "./portal-data";
import { DocRow, RowList } from "./portal-ui";

type Row = { id: string; kind: "payment" | "refund"; amount: number; currency: string; date: string; bookingId: string | null; method?: string | null; reference?: string | null };
type Page = { rows: Row[]; next: string | null };
const readPage = (v: unknown): Page | null => (isRec(v) && Array.isArray(v.rows) && v.rows.every(r => nums(r, ["amount"]) && typeof r.id === "string" && typeof r.date === "string" && typeof r.currency === "string")
  && (v.next === null || typeof v.next === "string") ? v as unknown as Page : null);

/** `stamp` goes up when the portal was read again: then the list is too, as far as it was open. */
function useHistory(token: string, booking: string | undefined, stamp: number) {
  const [got, setGot] = useState<(Page & { pages: number }) | null>(null);
  const [state, setState] = useState<"busy" | "ready" | "failed" | "more" | "more-failed">("busy");
  const asking = useRef<AbortController | null>(null), have = useRef<(Page & { pages: number }) | null>(null);
  const ask = useCallback(async (more: boolean) => {
    asking.current?.abort();
    const mine = new AbortController(), old = have.current;
    asking.current = mine; setState(more ? "more" : "busy");
    const url = (after: string | null) => `${API}/public/portal/${token}/payments?${new URLSearchParams({ ...(after ? { after } : {}), ...(booking ? { booking } : {}) })}`;
    let rows: Row[] = more && old ? old.rows : [], next: string | null = more && old ? old.next : null, pages = more && old ? old.pages : 0;
    const want = more ? pages + 1 : Math.max(1, old?.pages ?? 1);
    do {
      const { data } = await askPortal(url(next), token, readPage, mine);
      if (asking.current !== mine) return;
      if (!data) { asking.current = null; setState(more ? "more-failed" : "failed"); return; }
      const known = new Set(rows.map(r => r.id));
      rows = [...rows, ...data.rows.filter(r => !known.has(r.id))]; next = data.next; pages++;
    } while (next && pages < want);
    asking.current = null; have.current = { rows, next, pages }; setGot(have.current); setState("ready");
  }, [token, booking]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void ask(false); return () => { asking.current?.abort(); asking.current = null; }; }, [ask, stamp]);
  return { got, state, retry: () => void ask(false), more: () => void ask(true) };
}

const words = (s: string) => s.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

export function PaymentHistory({ token, booking, stamp, names, empty }: {
  token: string; /** Only this program. */ booking?: string; stamp: number;
  /** Program names, when the list is about all of them. */ names?: Map<string, string>;
  /** What to say when there is nothing. Left out: then nothing is shown at all. */ empty?: string;
}) {
  const { got, state, retry, more } = useHistory(token, booking, stamp);
  if (!got) return state === "failed" ? <NotLoaded what="Your payments did not load." onRetry={retry} /> : <div role="status" aria-label="Loading your payments" className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#8A8599]" aria-hidden="true" /></div>;
  return (
    <>
      {state === "failed" && <NotFresh className="mx-4 sm:mx-5 mb-3" what="Your payments could not be loaded again. This list is from before." onRetry={retry} />}
      {got.rows.length === 0 ? empty && <p className="px-4 sm:px-5 pb-4 text-[13.5px] text-[#6B6680]">{empty}</p> : (
        <RowList>
          {got.rows.map(r => {
            const where = names && r.bookingId ? names.get(r.bookingId) : null;
            return r.kind === "payment"
              ? <DocRow key={r.id} icon={CheckCircle} tone="green" title={`${money(r.amount, r.currency)} received`} sub={[studioDate(r.date), where, r.method ? words(r.method) : null, !names && r.reference ? `Ref ${r.reference}` : null].filter(Boolean).join(" · ")} />
              : <DocRow key={r.id} icon={RotateCcw} title={`${money(r.amount, r.currency)} given back to you`} sub={[studioDate(r.date), where].filter(Boolean).join(" · ")} />;
          })}
        </RowList>
      )}
      {(got.next || state === "more-failed") && (
        <div className="px-4 sm:px-5 py-3 border-t border-[#F2EFF8] flex flex-wrap items-center gap-3">
          {state === "more-failed" && <p role="alert" className="text-[13.5px] text-[#9C2340] flex-1 basis-[200px]">The older payments did not load.</p>}
          <button type="button" onClick={more} disabled={state === "more" || state === "busy"} className="h-11 px-5 rounded-full bg-[#F1EFF6] hover:bg-[#E8E4F2] text-[14px] font-semibold text-[#17151F] inline-flex items-center gap-2 disabled:opacity-60">
            {state === "more" && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}{state === "more-failed" ? "Try again" : "Show older payments"}
          </button>
        </div>
      )}
    </>
  );
}
