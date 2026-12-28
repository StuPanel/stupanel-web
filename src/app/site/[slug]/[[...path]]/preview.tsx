"use client";

/** The studio's draft website, as visitors would see it. Asks the API as the signed-in studio. */
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { API_URL as API, apiFetch } from "@/lib/api";
import { SiteView, type SiteData, type SitePageName } from "@/components/site/site-view";
import { ownPath, partAt, partEl } from "./preview-parts";

type Own = { name?: string; phone: string; email: string; address: string; city?: string };
/** Inside the editor the draft is kept while walking from page to page, so the next page is there at once (this window only). */
let kept: { data: SiteData; base: Own | null } | null = null;
/** A part of the page to bring into view once that page is open. */
let next: string | null = null;
/** The page the editor knows is open here. */
let known: string | null = null;
const inside = () => typeof window !== "undefined" && window.parent !== window;
const tell = (m: object) => window.parent.postMessage(m, window.location.origin);

export function SitePreview({ page, albumId, storyId, offerId }: { page: SitePageName; albumId?: string; storyId?: string; offerId?: string }) {
  const [data, setData] = useState<SiteData | null>(() => (inside() ? kept?.data ?? null : null));
  const [bad, setBad] = useState(false);
  /** The editor changed what opens the website: play it again. */
  const [opened, setOpened] = useState(0);
  /** Contact details the server fills from the studio's settings when the website's own boxes are empty. */
  const base = useRef<Own | null>(null);
  useEffect(() => {
    let on = true;
    if (inside() && kept) { base.current = kept.base; return; }
    apiFetch(`${API}/site/preview`).then(async r => {
      if (!on) return;
      if (!r.ok) return setBad(true);
      const d = (await r.json()) as SiteData & { own?: Own };
      base.current = d.own ?? { phone: d.content.phone, email: d.content.email, address: d.content.address, city: d.content.city };
      setData(d);
    }).catch(() => on && setBad(true));
    return () => { on = false; };
  }, []);
  useEffect(() => { if (inside()) document.documentElement.classList.add("sg-framed"); }, []);
  useEffect(() => { if (data && inside()) kept = { data, base: base.current }; }, [data]);
  /** The editor's Words tab is open: a press on a text opens its box there instead of following a link. */
  const [edit, setEdit] = useState(false);
  const router = useRouter();
  const at = usePathname();
  useEffect(() => {
    if (!edit) return;
    const press = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-w]");
      if (!el) return;
      e.preventDefault(); e.stopPropagation();
      window.parent.postMessage({ type: "sg-word", key: el.getAttribute("data-w") }, window.location.origin);
    };
    window.addEventListener("click", press, true);
    return () => window.removeEventListener("click", press, true);
  }, [edit]);
  /** The text whose box is open in the editor: marked here, and brought into view (on its own page when it is elsewhere). */
  const [mark, setMark] = useState<{ key: string; page: string } | null>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "sg-show") return;
      const { key, page: to } = e.data as { key: string; page: string };
      if (/^[A-Za-z0-9:]{1,40}$/.test(key) && /^[a-z-]{0,20}$/.test(to)) setMark({ key, page: to });
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  const slug = data?.slug;
  const path = slug ? ownPath(at, slug) : "";

  /** A page of the website is being edited: pressing a part (or a text) opens its settings beside it. */
  const [pick, setPick] = useState(false);
  useEffect(() => {
    if (!pick) return;
    let hot: Element | null = null;
    const heat = (el: Element | null) => { if (el === hot) return; hot?.removeAttribute("data-hot"); hot = el; el?.setAttribute("data-hot", ""); };
    const over = (e: MouseEvent) => { const f = partAt(e.target as Element, path); heat(f?.text ?? f?.el ?? null); };
    const out = () => heat(null);
    const press = (e: MouseEvent) => {
      const f = partAt(e.target as Element, path);
      if (!f) return;
      e.preventDefault(); e.stopPropagation();
      // A headline is one piece for each word: the box stands under all of it.
      const key = f.text?.getAttribute("data-w"), rs = key ? [...f.el.querySelectorAll(`[data-w="${CSS.escape(key)}"]`)].map(x => x.getBoundingClientRect()).filter(r => r.width) : [];
      const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top));
      tell({ type: "sg-part", id: f.id, text: rs.length ? { key, x, y, w: Math.max(...rs.map(r => r.right)) - x, h: Math.max(...rs.map(r => r.bottom)) - y } : null });
    };
    const roll = () => { heat(null); tell({ type: "sg-moved" }); };
    window.addEventListener("mouseover", over); document.documentElement.addEventListener("mouseleave", out); window.addEventListener("click", press, true); window.addEventListener("wheel", roll, { passive: true });
    return () => { heat(null); window.removeEventListener("mouseover", over); document.documentElement.removeEventListener("mouseleave", out); window.removeEventListener("click", press, true); window.removeEventListener("wheel", roll); };
  }, [pick, path]);
  // Esc pressed while the website has the keyboard: the editor closes its enlarged view.
  useEffect(() => {
    if (!inside()) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".sg .ab, .sg .mnu.on, .sg .lb")) tell({ type: "sg-esc" }); };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  // The editor opens another page: go there and bring the part into view.
  const has = !!data;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    const show = (part: string | null, smooth: boolean) => {
      const el = part ? partEl(part) : null;
      if (!part || part === "first") window.scrollTo({ top: 0, behavior: "instant" });
      else if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 40), behavior: smooth ? "smooth" : "instant" });
    };
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "sg-go" || !slug) return;
      const to = String(e.data.page ?? ""), part = typeof e.data.part === "string" ? e.data.part : null;
      if (!/^[A-Za-z0-9/_-]{0,120}$/.test(to)) return;
      if (to === path) return show(part, true);
      next = part; known = to;
      router.replace(`/site/${slug}${to ? `/${to}` : ""}?preview=1`);
    };
    window.addEventListener("message", on);
    let t: ReturnType<typeof setTimeout> | null = null;
    if (has && next) { const part = next; next = null; t = setTimeout(() => show(part, false), 120); }
    return () => { window.removeEventListener("message", on); if (t) clearTimeout(t); };
  }, [slug, path, router, has]);
  // Someone walked to another page here: the editor's menu follows.
  useEffect(() => {
    if (!has || !inside()) return;
    // Ask the editor for the newest draft (changes then come as they are made, without a reload).
    const first = known === null;
    if (asked.current !== path) { asked.current = path; tell({ type: "sg-ready", first }); }
    if (known === path) return;
    known = path;
    if (!first) tell({ type: "sg-at", page: path });
  }, [has, path]);
  useEffect(() => {
    if (!mark || !slug) return;
    const t = setTimeout(() => {
      const el = [...document.querySelectorAll<HTMLElement>(`[data-w="${mark.key}"]`)].find(x => x.getClientRects().length && !x.closest(".mnu,.stk"));
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 60 || r.bottom > window.innerHeight - 60) el.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      const root = `/site/${slug}`;
      if (at.replace(root, "").replace(/^\//, "") !== mark.page) router.replace(`${root}${mark.page ? `/${mark.page}` : ""}?preview=1`);
    }, 80);
    return () => clearTimeout(t);
  }, [mark, slug, at, router]);
  useEffect(() => {
    const yt = (v?: string | null) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(v || "")?.[1] ?? null;
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "sg-draft") return;
      if (e.data.reopen) {
        // Normally played once in a visit.
        try { sessionStorage.removeItem("sg-in"); } catch { /* storage off */ }
        setOpened(n => n + 1);
      }
      // The logo of one place is being changed: bring that place into view. The bar comes when a visitor scrolls up a little.
      const look = e.data.look as unknown;
      if (look === "header") window.scrollTo({ top: 0, behavior: "instant" });
      else if (look === "footer") setTimeout(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }), 60);
      else if (look === "bar" && !document.querySelector(".sg .stk.on")) {
        window.scrollTo({ top: 900, behavior: "instant" });
        setTimeout(() => window.scrollTo({ top: 860, behavior: "instant" }), 80);
      }
      const m = e.data as { brand?: SiteData["brand"]; theme: string; content: SiteData["content"]; photos: SiteData["photos"]; fonts?: SiteData["fonts"]; styleOk: boolean; edit?: boolean; pick?: boolean };
      setEdit(!!m.edit); setPick(!!m.pick);
      setData(d => {
        if (!d) return d;
        const b = base.current;
        const c = m.content;
        return {
          ...d, brand: m.brand, studio: { ...d.studio, name: m.brand?.name?.text || b?.name || d.studio.name }, fonts: m.styleOk ? m.fonts : [], theme: m.theme || d.theme, photos: { ...d.photos, ...m.photos },
          content: {
            ...c,
            phone: c.phone || b?.phone || "", email: c.email || b?.email || "", address: c.address || b?.address || "", city: c.city?.trim() || b?.city || "",
            filmId: yt(c.filmUrl), style: m.styleOk ? c.style : {}, fonts: m.styleOk ? c.fonts : undefined, tracking: undefined,
            // What is only half written is not on the website, so it is not in the preview either (the server does the same).
            films: (c.films ?? []).map(f => ({ ...f, id: yt(f.url) ?? "" })).filter(f => f.id),
            reviews: c.reviews.filter(x => x.text.trim()), faqs: (c.faqs ?? []).filter(x => x.q.trim() && x.a.trim()),
            stories: (c.stories ?? []).filter(x => x.title.trim() && x.text.trim()), albums: c.albums.filter(a => a.title.trim() || a.photos.length),
            offers: (c.offers ?? []).filter(o => o.name.trim()).map(o => ({
              ...o, filmId: yt(o.film), days: o.days.filter(x => x.name.trim()), gets: o.gets.filter(x => x.t.trim()), extras: o.extras.filter(x => x.name.trim()),
              facts: o.facts.filter(x => x.v.trim() || x.l.trim()), faqs: o.faqs.filter(x => x.q.trim() && x.a.trim()),
            })),
          },
        };
      });
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  if (bad) return <p style={{ padding: 40, textAlign: "center", font: "500 16px system-ui" }}>The preview could not load. Open it again from the Website page.</p>;
  if (!data) return <div style={{ minHeight: "100dvh", background: "#17151F" }} aria-busy="true" />;
  return <>{pick && <style>{`.sg [data-hot]{outline:3px solid #0B7F60!important;outline-offset:-3px;cursor:pointer!important}.sg.sg span[data-hot]{outline:2px solid #0B7F60!important;outline-offset:3px;border-radius:3px;background:rgba(11,127,96,.1)!important}.sg [data-hot] *{cursor:pointer!important}.sg .edw:not([data-hot]){outline:none!important;background:none!important}`}</style>}{edit && mark && <style>{`.sg .edw[data-w="${mark.key}"]{outline:2px solid #7D5CEF!important;background:rgba(125,92,239,.12)}`}</style>}<SiteView key={`${page}-${albumId ?? ""}-${storyId ?? ""}-${offerId ?? ""}-${opened}`} data={data} preview edit={edit || pick} page={page} albumId={albumId} storyId={storyId} offerId={offerId} /></>;
}
