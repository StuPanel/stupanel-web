"use client";

/**
 * Settings → Menu: each person on the admin team puts their own side menu in order (inside a group and the groups
 * themselves), hides what they don't use, and picks the phone buttons. The same idea as a studio's Settings → Menu.
 * It changes only what they see; what they may open still follows their role.
 */
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { askConfirm, notify } from "@/components/feedback";
import { ADMIN_ALWAYS, ADMIN_ITEMS, adminMenu, adminPhone, toChoice, type ShownGroup } from "@/lib/admin-menu";
import { can, getPlatformUser, pfetch, updatePlatformUser, type PlatformUser } from "@/lib/platform-api";
import { Btn, Page } from "../../_components/staff-kit";

const moveBtn = "w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-25 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";

export default function AdminMenuPage() {
  const [me, setMe] = useState<PlatformUser | null>(() => getPlatformUser());
  // Quick clicks are saved one after the other, so an older answer never wins over a newer choice.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const last = useRef(0);
  if (!me) return <Page title="Menu"><div className="h-40" /></Page>;

  const groups = adminMenu(me);
  const phone = adminPhone(me).map(i => i.id);

  function put(menu: PlatformUser["menu"]) {
    const cur = getPlatformUser() ?? me!;
    const next = { ...cur, menu };
    setMe(next); updatePlatformUser(next); // the menu beside this page changes at once
    const mine = ++last.current;
    queue.current = queue.current.then(async () => {
      if (mine !== last.current) return; // a newer choice is waiting
      try { await pfetch("/me/menu", { method: "PUT", json: { menu } }); }
      catch (e) {
        if (mine !== last.current) return;
        notify((e as Error).message || "Could not save the menu.", { error: true });
        const real = await pfetch<PlatformUser>("/me").catch(() => null);
        if (real && mine === last.current) { setMe(real); updatePlatformUser(real); }
      }
    });
  }
  const save = (g: ShownGroup[], p: string[] = me.menu?.phone ?? []) => put(toChoice(g, p, me.menu));
  const copy = () => groups.map(g => ({ ...g, items: [...g.items] }));
  const moveGroup = (gi: number, d: -1 | 1) => { const n = copy(); [n[gi], n[gi + d]] = [n[gi + d], n[gi]]; save(n); };
  const moveItem = (gi: number, ii: number, d: -1 | 1) => { const n = copy(); const it = n[gi].items; [it[ii], it[ii + d]] = [it[ii + d], it[ii]]; save(n); };
  const setHidden = (gi: number, ii: number, hidden: boolean) => { const n = copy(); n[gi].items[ii] = { ...n[gi].items[ii], hidden }; save(n); };
  const setPhone = (slot: number, id: string) => {
    const n = [...phone]; const other = n.indexOf(id);
    if (other >= 0) n[other] = n[slot]; // picking one that is already there swaps the two
    n[slot] = id; save(groups, n);
  };
  const reset = async () => {
    if (await askConfirm({ title: "Go back to the usual menu?", message: "Hidden pages come back, and the order and phone buttons go back to how they were.", confirmLabel: "Reset" })) put(null);
  };
  const options = ADMIN_ITEMS.filter(i => can(me, i.perm));

  return (
    <Page title="Menu" sub="Put your menu in your own order and hide what you don't use. Only you see the change; the rest of the team keeps their own menu."
      right={<Btn variant="ghost" onClick={reset} disabled={!me.menu}><RotateCcw className="w-3.5 h-3.5" />Reset</Btn>}>
      <div className="space-y-5">
        <div className="gap-5 xl:columns-2 [&>section]:mb-5 [&>section]:break-inside-avoid">
        {groups.map((g, gi) => {
          const name = g.label || "Top of the menu";
          return (
            <section key={g.id}>
              <div className="flex items-center gap-1 pl-1 pr-3 mb-1">
                <h2 className="flex-1 text-sm font-semibold text-slate-300">{name}</h2>
                <button type="button" className={moveBtn} disabled={gi === 0} onClick={() => moveGroup(gi, -1)} aria-label={`Move the group ${name} up`}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" className={moveBtn} disabled={gi === groups.length - 1} onClick={() => moveGroup(gi, 1)} aria-label={`Move the group ${name} down`}><ArrowDown className="w-4 h-4" /></button>
              </div>
              <div className="bg-slate-800 border border-slate-700 rounded-xl divide-y divide-slate-700/60 overflow-hidden">
                {g.items.map((it, ii) => {
                  const locked = ADMIN_ALWAYS.includes(it.id);
                  return (
                    <div key={it.id} className="flex items-center gap-1 pl-4 pr-3 min-h-[56px]">
                      <it.icon className={cn("w-4 h-4 mr-2 flex-shrink-0", it.hidden ? "text-slate-600" : "text-indigo-400")} />
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-sm font-medium truncate", it.hidden ? "text-slate-400" : "text-white")}>{it.label}</p>
                        {(locked || it.hidden) && <p className="text-xs text-slate-400">{locked ? "Always shown" : "Hidden"}</p>}
                      </div>
                      <button type="button" className={moveBtn} disabled={ii === 0} onClick={() => moveItem(gi, ii, -1)} aria-label={`Move ${it.label} up`}><ArrowUp className="w-4 h-4" /></button>
                      <button type="button" className={moveBtn} disabled={ii === g.items.length - 1} onClick={() => moveItem(gi, ii, 1)} aria-label={`Move ${it.label} down`}><ArrowDown className="w-4 h-4" /></button>
                      <button type="button" role="switch" aria-checked={!it.hidden} aria-label={`Show ${it.label} in the menu`} disabled={locked} onClick={() => setHidden(gi, ii, !it.hidden)}
                        className={cn("relative w-11 h-6 ml-1 rounded-full transition-colors flex-shrink-0 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400", it.hidden ? "bg-slate-600" : "bg-emerald-500")}>
                        <span className={cn("absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform", !it.hidden && "translate-x-5")} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        </div>
        <p className="text-xs text-slate-400">Settings, My account and Log out always stay under the menu. A hidden page still opens from links and from the Dashboard.</p>

        <section>
          <h2 className="text-sm font-semibold text-slate-300 pl-1 mb-2">Phone buttons</h2>
          <div className="bg-slate-800 border border-slate-700 rounded-xl grid sm:grid-cols-2">
            {phone.map((id, slot) => (
              <label key={slot} className="flex items-center justify-between gap-3 px-4 min-h-[56px]">
                <span className="text-sm text-white">Button {slot + 1}</span>
                <select value={id} onChange={e => setPhone(slot, e.target.value)}
                  className="h-10 max-w-[60%] rounded-lg bg-slate-900 border border-slate-600 px-3 text-sm text-white outline-none focus:border-indigo-400">
                  {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2">More is always the last button and opens the whole menu.</p>
        </section>
      </div>
    </Page>
  );
}
