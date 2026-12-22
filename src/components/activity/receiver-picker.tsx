"use client";

/** "Received by": who took the money. The person writing it down, unless another one is picked. Hidden when the studio is one person. */
import { useEffect, useState } from "react";
import { apiFetch, API_URL as API } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { Field, inputCls } from "@/components/ui/form-kit";

type Person = { id: string; name: string; role: "owner" | "manager" | "member" };
let cache: Person[] | null = null;

export function ReceiverPicker({ value, onChange, className }: { /** "" = me */ value: string; onChange: (id: string) => void; className?: string }) {
  const { user } = useAuth();
  const [people, setPeople] = useState<Person[]>(cache ?? []);
  useEffect(() => {
    let on = true;
    apiFetch(`${API}/payments/receivers`).then(r => (r.ok ? r.json() : [])).then(d => { if (on && Array.isArray(d)) { cache = d; setPeople(d); } }).catch(() => {});
    return () => { on = false; };
  }, []);
  if (people.length < 2) return null;
  const me = user?.id ?? "";
  const groups = [["Studio", people.filter(p => p.role !== "member")], ["Team", people.filter(p => p.role === "member")]] as const;
  const now = value || me;
  return (
    <Field label="Received by" hint="Who took the money from the client. Only your studio sees this." className={className}>{id => (
      <select id={id} value={now} onChange={e => onChange(e.target.value)} className={inputCls}>
        {!people.some(p => p.id === now) && <option value={now}>{value ? "Someone who left" : "Me"}</option>}
        {groups.map(([g, list]) => list.length > 0 && (
          <optgroup key={g} label={g}>{list.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === me ? " (me)" : ""}</option>)}</optgroup>
        ))}
      </select>
    )}</Field>
  );
}
