"use client";

/**
 * The inner pages of a studio's website (Portfolio, Films, Packages, About, Reviews, FAQ, Contact,
 * Privacy, Terms). They sit inside the same header and footer as Home and take every colour, font
 * and shape from the theme, so each look carries through the whole site.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FilmTheater } from "./site-film";
import { FILM_FRAME, aboutFrame, fitOf, placeOf, storyFrame } from "@/lib/site-frames";
import { parseLegal, standardLegal } from "./site-legal";
import { PackageBrowser } from "./site-packages";
import { readBuild, saveBuild } from "@/lib/site-pick";
import { OfferCards, OfferPage, bookChoices, liveOffers } from "./site-offers";
import { layoutOf } from "@/lib/site-style";
import { AlbumGrid, AutoArt, BookForm, StoryPic, addressLines, cropStyle, MonoAlbums, MonoRows, Ph, money, useKept, type SiteAlbum, type SiteData, type SiteMember, type SitePageName, type SiteTeamMember, type SiteCrop, type SitePhoto, Heading } from "./site-view";
import { areasOf, longDate, photoAlt, townOf } from "@/lib/site-seo";
import { MemberPage } from "./site-member";
import { TITLE, useWords } from "./words";

type Props = { page: SitePageName; data: SiteData; preview?: boolean; L: (path: string) => string; openAlbum: (a: SiteAlbum) => void; wa: string; thanks: () => void; storyId?: string; offerId?: string; member?: SiteMember; scan?: boolean };

/** The keys of each page's small line and title (site-words.ts). */
const TITLES: Record<Exclude<SitePageName, "home">, [string, string]> = {
  portfolio: ["portfolioLine", "portfolioTitle"], films: ["filmsLine", "filmsTitle"], packages: ["packLine", "packTitle"], about: ["aboutLine", "aboutPage"],
  reviews: ["revLine", "revTitle"], faq: ["faqLine", "faqTitle"], contact: ["contactLine", "contactTitle"], privacy: ["privacyLine", "privacyTitle"], terms: ["termsLine", "termsTitle"],
  stories: ["storyLine", "storyTitle"], "thank-you": ["thanksLine", "thanksTitle"], notfound: ["lostLine", "lostTitle"], member: ["teamLine", "teamTitle"],
};

/** FAQ: one answer open at a time; it slides open and closes again smoothly (height + fade), the + turns into a −. */
function FaqList({ faqs }: { faqs: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {faqs.map((f, i) => {
        const on = open === i;
        return (
          <div key={i} className={`fq rv${on ? " on" : ""}`}>
            <button type="button" className="fqq" aria-expanded={on} aria-controls={`fqa-${i}`} onClick={() => setOpen(on ? null : i)}>
              <span className="pf">{f.q}</span><span className="fqi" aria-hidden="true" />
            </button>
            <div id={`fqa-${i}`} className="fqa" role="region" aria-hidden={!on}>
              <div><p style={{ whiteSpace: "pre-line" }}>{f.a}</p></div>
            </div>
          </div>
        );
      })}
    </>
  );
}

/** `keys` / `subKey` = words of the website; `script` / `title` = the studio's own text (a story). */
function PageHead({ keys, script: own, title: ownTitle, subKey, whole }: { /** Gallery White has no small line: "Know" alone says nothing, so the line goes into the title ("Good to know") */ whole?: boolean; keys?: [string, string]; script?: string; title?: string; subKey?: string }) {
  const { w, s, t, fit } = useWords();
  const script = keys ? s(keys[0]) : own ?? "", title = keys ? s(keys[1]) : ownTitle ?? "", sub = subKey ? w(subKey) : null;
  // A long title (a story's name) is set smaller so it stays two or three lines on a phone.
  const long = title.length > 24;
  return (
    <div className="wrap pgh">
      {script && <div className="sc" style={{ fontSize: `calc(${long ? "clamp(30px, 3.4vw, 46px)" : "clamp(44px, 5vw, 70px)"}*var(--zs,1))`, lineHeight: 1 }}><span className="wr" style={{ animationDelay: ".1s" }}>{keys ? w(keys[0]) : t(script)}</span></div>}
      <h1 className="cz" style={{ margin: long ? "10px auto 0" : "4px 0 0", maxWidth: long ? 900 : undefined, fontSize: TITLE(long ? "clamp(24px, 3.6vw, 50px)" : "clamp(36px, 5.4vw, 80px)"), lineHeight: long ? 1.2 : 1.06, letterSpacing: long ? ".03em" : ".06em", textWrap: "balance", ...fit(title) }}>
        {whole && script && script.split(/\s+/).map((x, i) => <span key={`s${i}`}><span className="wd"><span style={{ animationDelay: ".2s" }}>{t(i ? x : x[0].toUpperCase() + x.slice(1), `w:${keys?.[0]}`)}</span></span>{" "}</span>)}
        {(whole && script ? title[0]?.toLowerCase() + title.slice(1) : title).split(/\s+/).map((x, i) => <span key={i}><span className="wd"><span style={{ animationDelay: `${0.25 + i * 0.12}s` }}>{t(x, keys ? `w:${keys[1]}` : undefined)}</span></span>{" "}</span>)}
      </h1>
      <div className="pgl" aria-hidden="true" />
      {sub && <p style={{ margin: "22px auto 0", maxWidth: 520 }}>{sub}</p>}
    </div>
  );
}

function Film({ id, title, poster, posterStyle, frame }: { id: string; title: string; poster?: string; posterStyle?: React.CSSProperties; frame?: number }) {
  return (
    <figure className="rv" style={{ margin: 0 }}>
      <FilmTheater id={id} title={title} poster={poster} posterStyle={posterStyle} frame={frame} />
      {title && <figcaption className="pf" style={{ marginTop: 16, fontSize: 19, fontStyle: "italic", textAlign: "center" }}>{title}</figcaption>}
    </figure>
  );
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("");

/** About page: the team, round portraits. Every look dresses it its own way in site.css (.tgrid). */
function Team({ team, photos, crops, mono, link }: { team: SiteTeamMember[]; photos: Record<string, SitePhoto>; crops?: Record<string, SiteCrop>; mono?: boolean; /** "Open a member's page on click" is on */ link?: (memberId: string) => string }) {
  const { w, t } = useWords();
  if (!team.length) return null;
  const card = (m: SiteTeamMember, copy?: boolean) => {
    const inner = <>
      <span className="tmo" aria-hidden="true">
        <span className="tmi">
          {m.photo && photos[m.photo]
            ? <Ph p={photos[m.photo]} alt={m.name} sizes="(max-width: 860px) 46vw, 260px" crop={{ c: crops?.[`team:${m.id}`], p: crops?.[`team:${m.id}`] }} />
            : <span className="tmn cz">{initials(m.name)}</span>}
        </span>
      </span>
      <span className="tmt">
        <span className="tmname pf">{m.name}</span>
        {m.role && <span className="tmrole cap">{t(m.role)}</span>}
      </span>
    </>;
    return (
      <li key={`${copy ? "b" : "a"}${m.id}`} className="tm" aria-hidden={copy || undefined}>
        {link && m.memberId
          ? <Link href={link(m.memberId)} className="tmlink" tabIndex={copy ? -1 : undefined} draggable={false}>{inner}</Link>
          : inner}
      </li>
    );
  };
  return (
    <section className={`tsec${mono ? " tmono" : ""}`} aria-label="Our team">
      <div className="wrap">
        {mono ? <div className="mhd"><h2 className="cz" style={{ margin: 0, fontSize: "clamp(28px,3vw,40px)", fontWeight: 600 }}>{w("teamTitle")}</h2></div>
          : <div style={{ textAlign: "center" }}><Heading k="team" /></div>}
      </div>
      <TeamRow count={team.length} render={copy => team.map(m => card(m, copy))} />
    </section>
  );
}

/**
 * One row of the team that drifts slowly sideways and loops, so a big team takes the room of one row.
 * It stops only while the mouse is on a team member or a finger holds one (Faisal 25-NOV: a click anywhere
 * else on the page no longer stops it), can be dragged by hand, and stays still
 * (centred) when everyone already fits.
 */
function TeamRow({ count, render }: { count: number; render: (copy: boolean) => React.ReactNode }) {
  const view = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [moving, setMoving] = useState(false);
  // Does one copy of the row fit the screen? If not, it moves (and a second copy follows it round).
  useEffect(() => {
    const v = view.current, t = track.current;
    if (!v || !t) return;
    const check = () => {
      const first = t.children[0] as HTMLElement | undefined, last = t.children[count - 1] as HTMLElement | undefined;
      if (!first || !last) return;
      const one = last.getBoundingClientRect().right - first.getBoundingClientRect().left;
      setMoving(one > v.clientWidth + 2);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(v);
    return () => ro.disconnect();
  }, [count, moving]);
  useEffect(() => {
    const v = view.current, t = track.current;
    if (!moving || !v || !t) { if (t) t.style.transform = ""; return; }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const speed = window.innerWidth < 861 ? 26 : 34; // px per second
    let x = 0, last = performance.now(), raf = 0, hold = false, hover = false, restart = 0;
    let drag: { at: number; x: number } | null = null;
    const width = () => {
      const a = t.children[0] as HTMLElement | undefined, b = t.children[count] as HTMLElement | undefined;
      return a && b ? b.offsetLeft - a.offsetLeft : t.scrollWidth / 2;
    };
    const wrap = () => { const w = width(); if (w > 0) { while (x <= -w) x += w; while (x > 0) x -= w; } };
    const frame = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      if (!reduce && !hold && !hover && !drag && now > restart) x -= (speed * dt) / 1000;
      wrap();
      t.style.transform = `translate3d(${x}px,0,0)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // Only a team member counts, not the empty space beside them.
    const onMember = (e: Event) => !!(e.target as Element | null)?.closest?.(".tm");
    const over = (e: MouseEvent) => { hover = onMember(e); }, leave = () => { hover = false; };
    let dragged = 0;
    const down = (e: PointerEvent) => { if (!onMember(e)) return; hold = true; dragged = 0; drag = { at: e.clientX, x }; };
    const move = (e: PointerEvent) => { if (drag) { dragged = Math.max(dragged, Math.abs(e.clientX - drag.at)); x = drag.x + (e.clientX - drag.at); } };
    // A drag that ends on a member is not a click on their page.
    const click = (e: MouseEvent) => { if (dragged > 6) { e.preventDefault(); e.stopPropagation(); } dragged = 0; };
    // Only when this row was held: a click somewhere else on the page must not pause it.
    const up = () => { if (!hold && !drag) return; hold = false; drag = null; restart = performance.now() + 1400; };
    const mq = window.matchMedia("(hover: hover)");
    if (mq.matches) { v.addEventListener("mouseover", over); v.addEventListener("mouseleave", leave); }
    v.addEventListener("pointerdown", down);
    v.addEventListener("click", click, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("mouseover", over); v.removeEventListener("mouseleave", leave);
      v.removeEventListener("pointerdown", down);
      v.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [moving, count]);
  return (
    <div ref={view} className={`trow${moving ? " moving" : ""}`}>
      <ul ref={track} className="tgrid">{render(false)}{moving && render(true)}</ul>
    </div>
  );
}


export function InnerPage(p: Props) {
  const live = useKept(p.data.slug);
  return <InnerBody key={live ? "kept" : "new"} {...p} live={live} />;
}

function InnerBody({ live, page, data, preview, L, openAlbum, wa, thanks, storyId, offerId, member, scan }: Props & { live: boolean }) {
  const { w, s, t, k, fit, lang } = useWords();
  // Films page: ten at a time.
  const [filmCount, setFilmCount] = useState(10);
  const { content: c, photos, packages, studio } = data;
  const addons = data.addons ?? [];
  // Build your own: one package and any add-ons; the choice travels to the booking form.
  const [pick, setPick] = useState(() => (live ? readBuild(data.slug).pkg : ""));
  const [extra, setExtra] = useState<string[]>(() => (live ? readBuild(data.slug).addons : []));
  const keep = (pkg: string, list: string[]) => saveBuild(data.slug, { pkg, addons: list });
  const [tag, setTag] = useState("");
  const offers = page === "contact" ? { list: liveOffers(data), cur: data.currency ?? "BDT" } : undefined;
  const [ask, setAsk] = useState(() => (live ? readBuild(data.slug, offers && { offers: offers.list, cur: offers.cur, dayName: d => d }).pkg : ""));
  const packagesHref = (o?: string) => L(o ? `/packages/${o}` : "/packages");
  if (page === "home") return null;
  if (page === "member") return member ? <MemberPage m={member} data={data} L={L} scan={!!scan} /> : null;
  const keys = TITLES[page];
  /** The gallery look has its own, plainer pages. */
  const mono = data.theme === "mono", grid = layoutOf(data.theme, c.style).albums;
  const askHref = (name: string) => `${L("/contact")}${preview ? "&" : "?"}package=${encodeURIComponent(name)}`;
  const cta = (
    <div className="wrap rv" style={{ textAlign: "center", paddingBottom: "clamp(70px,9vw,130px)" }}>
      <Link href={L("/contact")} className="cap gold shine btn">{w("bookDate")}</Link>
    </div>
  );

  if (page === "portfolio") {
    const tags = Array.from(new Set(c.albums.map(a => a.tag).filter(Boolean)));
    const list = c.albums.filter(a => !tag || a.tag === tag);
    if (mono) return (
      <section className="wrap" style={{ paddingBottom: "clamp(70px,9vw,130px)" }}>
        <div className="mhd">
          <h1 className="cz" style={fit(s("mWork"))}>{w("mWork")}</h1>
          {tags.length > 1 && <div className="mtabs">{["", ...tags].map(x => <button key={x} type="button" onClick={() => setTag(x)} aria-pressed={x === tag}>{x ? t(k(x)) : w("mAllWork")}</button>)}</div>}
        </div>
        {grid === "mosaic" ? <MonoAlbums L={L} key={tag} albums={list} photos={photos} crops={c.crop} onOpen={openAlbum} rows />
          : <AlbumGrid L={L} key={tag} kind={grid} className="pgrid" albums={list} photos={photos} crops={c.crop} onOpen={openAlbum} eager={4} count />}
        {list.length === 0 && <p>{w("soonAlbums")}</p>}
      </section>
    );
    return (
      <>
        <PageHead keys={keys} subKey="portfolioSub" />
        {tags.length > 1 && (
          <div className="cap wrap" style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", marginTop: 26 }}>
            {["", ...tags].map(x => <button key={x} type="button" className="tab cap" onClick={() => setTag(x)} aria-pressed={x === tag}>{x ? t(k(x)) : w("all")}</button>)}
          </div>
        )}
        <AlbumGrid L={L} key={tag} kind={grid} className="wrap pgrid" style={{ paddingTop: 46, paddingBottom: "clamp(70px,9vw,130px)" }} albums={list} photos={photos} crops={c.crop} onOpen={openAlbum} eager={4} count>
          {list.length === 0 && <p style={{ gridColumn: "1 / -1", textAlign: "center" }}>{w("soonAlbums")}</p>}
        </AlbumGrid>
        {cta}
      </>
    );
  }

  if (page === "films") {
    /** A film's own cover: the phone-size copy is plenty for the smaller cards. */
    const cov = (id: string | null | undefined, big: boolean) => { const p = id ? photos[id] : undefined; return p ? (big ? p.url : p.sm ?? p.url) : undefined; };
    const films = [...(c.filmId ? [{ id: c.filmId, title: c.filmTitle, poster: cov(c.filmPhoto, true), posterStyle: cropStyle(placeOf(c.crop, c.filmPhoto ? "film" : "filmf", FILM_FRAME.c)), frame: c.filmFrame }] : []),
      ...(c.films ?? []).filter(f => f.id !== c.filmId).map(f => ({ id: f.id, title: f.title, poster: cov(f.cover, false), posterStyle: cropStyle(placeOf(c.crop, `${f.cover ? "filmc" : "filmf"}:${f.id}`, FILM_FRAME.c)), frame: f.frame }))];
    return (
      <>
        <PageHead keys={keys} subKey="filmsSub" />
        <section className="wrap" style={{ paddingTop: 50, paddingBottom: "clamp(70px,9vw,130px)" }}>
          {films[0] && <div style={{ maxWidth: 1080, margin: "0 auto 60px" }}><Film {...films[0]} /></div>}
          <div className="g2 flg" style={{ gap: 40, alignItems: "start" }}>{films.slice(1, filmCount).map((f, i) => <Film key={`${f.id}-${i}`} {...f} />)}</div>
          {films.length > filmCount && (
            <div style={{ textAlign: "center", marginTop: 56 }}>
              <button type="button" className="cap ol" style={{ background: "transparent", color: "var(--ink)", fontFamily: "var(--fm,inherit)", cursor: "pointer" }} onClick={() => setFilmCount(n => n + 10)}>
                {w("filmsLoad", { n: films.length - filmCount })}
              </button>
            </div>
          )}
          {films.length === 0 && <p style={{ textAlign: "center" }}>{w("soonFilms")}</p>}
        </section>
        {cta}
      </>
    );
  }

  if (page === "packages" && offerId) {
    const o = (c.offers ?? []).find(x => x.id === offerId && (!x.hidden || preview));
    if (o) return <OfferPage key={o.id} o={o} data={data} L={L} preview={preview} wa={wa} />;
  }
  if (page === "packages" && liveOffers(data).length) {
    return (
      <>
        <PageHead keys={keys} subKey="packSub" />
        <section className="wrap" style={{ paddingTop: 30, paddingBottom: "clamp(60px,8vw,110px)", textAlign: "center" }}>
          <OfferCards data={data} L={L} />
        </section>
        <section className="ofaskw">
          <div className="ofask rv">
            <div>
              <p className="pf">{w("packBetween")}</p>
              <p>{w("packBetweenSub")}</p>
            </div>
            <div className="ofaskb">
              <Link href={L("/contact")} className="cap ol">{w("packOwn")}</Link>
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="cap gold shine btn">{w("packWa")}</a>}
            </div>
          </div>
        </section>
      </>
    );
  }
  if (page === "packages") {
    return (
      <>
        <PageHead keys={keys} subKey="packSub2" />
        <section className="wrap" style={{ paddingTop: 30, paddingBottom: "clamp(70px,9vw,130px)", textAlign: "center" }}>
          <PackageBrowser packages={packages} ask={p => <Link href={askHref(p.name)} onClick={() => saveBuild(data.slug, { pkg: p.name, addons: [] })} className="cap ul">{w("packageAsk")}</Link>} />
          {packages.length === 0 && <p>{w("soonPackages")}</p>}
          {packages.length > 0 && addons.length > 0 && (() => {
            const chosen = packages.find(p => p.name === pick);
            const cur = (chosen ?? packages[0]).currency;
            const total = (chosen?.price ?? 0) + addons.filter(a => extra.includes(a.name)).reduce((n, a) => n + a.price, 0);
            const toggle = (name: string) => { const list = extra.includes(name) ? extra.filter(x => x !== name) : [...extra, name]; setExtra(list); keep(pick, list); };
            return (
              <div id="build" style={{ marginTop: "clamp(70px,9vw,120px)" }}>
                <div className="sc sch rv">{w("lOwnLine")}</div>
                <h2 className="cz h2 rv" style={fit(s("lOwn"))}>{w("lOwn")}</h2>
                <div className="bld">
                  <div>
                    <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)", marginBottom: 12 }}>{w("lStep1")}</div>
                    {packages.map(p => (
                      <label key={p.id} className="opt"><input type="radio" name="sg-pkg" checked={pick === p.name} onChange={() => { setPick(p.name); keep(p.name, extra); }} />
                        <span><span className="pf" style={{ fontSize: 19 }}>{p.name}</span>{p.group && <span style={{ display: "block", fontSize: 12, color: "var(--mut)" }}>{p.group}</span>}</span><span className="pr">{money(p.price, p.currency)}</span></label>
                    ))}
                    <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)", margin: "30px 0 12px" }}>{w("lStep2")}</div>
                    {addons.map(a => (
                      <label key={a.id} className="opt"><input type="checkbox" checked={extra.includes(a.name)} onChange={() => toggle(a.name)} />
                        <span>{a.name}</span><span className="pr">+ {money(a.price, a.currency)}</span></label>
                    ))}
                  </div>
                  <div className="sum" aria-live="polite">
                    <div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--ond2)", marginBottom: 14 }}>{w("lYours")}</div>
                    <div className="row"><span>{chosen?.name ?? w("lNone")}</span><span>{chosen ? money(chosen.price, chosen.currency) : ""}</span></div>
                    {addons.filter(a => extra.includes(a.name)).map(a => <div className="row" key={a.id} style={{ opacity: 0.85 }}><span>{a.name}</span><span>{money(a.price, a.currency)}</span></div>)}
                    <div className="row tot"><span>{w("oTotal")}</span><span>{money(total, cur)}</span></div>
                    <p style={{ margin: "14px 0 22px", fontSize: 13, opacity: 0.75 }}>{w("lGuide")}</p>
                    <Link href={L("/contact")} className="cap gold shine btn" style={{ display: "block", textAlign: "center" }} onClick={() => keep(pick, extra)}>{w("lSend")}</Link>
                  </div>
                </div>
              </div>
            );
          })()}
          <p className="rv" style={{ margin: "56px auto 26px", maxWidth: 520 }}>{w("lCustom")}</p>
          <Link href={L("/contact")} className="cap ol">{w("lCustomBtn")}</Link>
        </section>
      </>
    );
  }

  if (page === "about" && mono) {
    const banner = c.aboutPhoto ? photos[c.aboutPhoto] : undefined;
    return (
      <>
        {banner && <div className="mban"><Ph p={banner} alt={`${studio.name} at work`} eager sizes="100vw" crop={fitOf(c.crop, "about", aboutFrame(data.theme))} /></div>}
        <section className="wrap mab">
          <h1 className="cz" style={fit(s("mAbout", { studio: studio.name }))}>{w("mAbout", { studio: studio.name })}</h1>
          <div>
            {c.aboutTitle && <p className="mlead">{t(c.aboutTitle, "aboutTitle")}</p>}
            {c.aboutText.split(/\n+/).filter(Boolean).map((x, i) => <p key={i}>{t(x, "aboutText")}</p>)}
            {(c.address || c.hours) && <p style={{ whiteSpace: "pre-line", color: "var(--mut)" }}>{[addressLines(c.address), c.hours].filter(Boolean).join("\n")}</p>}
            <p style={{ marginTop: 30 }}><Link href={L("/contact")} className="mlk">{w("book")}</Link></p>
          </div>
        </section>
        <Team team={c.team ?? []} photos={photos} crops={c.crop} mono link={c.teamClick && !preview ? (id => L(`/team/${id}`)) : undefined} />
      </>
    );
  }

  if (page === "about") {
    return (
      <>
        <PageHead keys={keys} />
        <section className="wrap g2 sec">
          <div className="rv">
            <h2 className="cz h2" style={{ marginBottom: 26, ...fit(c.aboutTitle) }}>{t(c.aboutTitle, "aboutTitle")}</h2>
            {c.aboutText.split(/\n+/).filter(Boolean).map((x, i) => <p key={i} style={{ margin: "0 0 18px", maxWidth: 480 }}>{t(x, "aboutText")}</p>)}
            {(c.address || c.hours) && <p style={{ margin: "26px 0 0", whiteSpace: "pre-line", color: "var(--mut)" }}>{[addressLines(c.address), c.hours].filter(Boolean).join("\n")}</p>}
            <Link href={L("/contact")} className="cap gold shine btn" style={{ marginTop: 30 }}>{w("talk")}</Link>
          </div>
          <div style={{ position: "relative", margin: "0 22px 22px 0" }}>
            <div className="frm" aria-hidden="true" style={{ position: "absolute", inset: 0, border: "1px solid var(--ac)", transform: "translate(22px, 22px)" }} />
            <div className="ph" style={{ position: "relative", aspectRatio: "4 / 4.6", overflow: "hidden" }}>
              {photos[c.aboutPhoto ?? ""] ? <Ph className="par" crop={fitOf(c.crop, "about", aboutFrame(data.theme))} p={photos[c.aboutPhoto ?? ""]} alt={`${studio.name} at work`} eager style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.15)" }} /> : <AutoArt name={studio.name} />}
            </div>
          </div>
        </section>
        {c.events.length > 0 && (
          <div aria-hidden="true" style={{ overflow: "hidden", padding: "0 0 60px" }}>
            <div className="mq cz out">{[...c.events, ...c.events, ...c.events, ...c.events].map((e, i) => <span key={i} className={i % 2 ? "fill" : undefined}>{t(k(e))}</span>)}</div>
          </div>
        )}
        <Team team={c.team ?? []} photos={photos} crops={c.crop} link={c.teamClick && !preview ? (id => L(`/team/${id}`)) : undefined} />
      </>
    );
  }

  if (page === "reviews") {
    return (
      <>
        <PageHead keys={keys} subKey="revSub" whole={mono} />
        <section style={{ background: "var(--panel)", marginTop: 56, padding: "clamp(60px,8vw,100px) 0" }}>
          <div className="wrap rvg">
            {c.reviews.map((r, i) => (
              <figure key={i} className="rvw rvc rv" style={{ margin: 0 }}>
                <span className="sc" aria-hidden="true" style={{ fontSize: 70, lineHeight: 0.6, display: "block", marginBottom: 8 }}>“</span>
                <blockquote className="pf" style={{ margin: "0 0 18px", fontSize: 19, fontStyle: "italic", lineHeight: 1.6 }}>{r.text}</blockquote>
                {r.name && <figcaption className="cap" style={{ fontSize: "calc(11px*var(--zm,1))" }}>{t(r.name)}</figcaption>}
              </figure>
            ))}
            {c.reviews.length === 0 && <p style={{ gridColumn: "1 / -1", textAlign: "center" }}>{w("soonReviews")}</p>}
          </div>
        </section>
        <div style={{ height: "clamp(60px,8vw,100px)" }} />
        {cta}
      </>
    );
  }

  if (page === "faq") {
    return (
      <>
        <PageHead keys={keys} subKey="faqSub" whole={mono} />
        <section className="wrap" style={{ maxWidth: 860, paddingTop: 50, paddingBottom: "clamp(60px,8vw,100px)" }}>
          <FaqList faqs={c.faqs ?? []} />
          {(c.faqs ?? []).length === 0 && <p style={{ textAlign: "center" }}>{w("soonFaq")}</p>}
        </section>
        {cta}
      </>
    );
  }

  if (page === "contact" && mono) {
    return (
      <section className="wrap" style={{ paddingTop: 20, paddingBottom: "clamp(70px,9vw,130px)" }}>
        <div className="mbk" id="book">
          <h1 className="cz" style={fit(s("mBooking"))}>{w("mBooking")}</h1>
          <p className="mbs">{w("mBookingSub")}</p>
          <BookForm slug={data.slug} preview={preview} packages={bookChoices(data)} kinds={data.content.events} ask={ask} setAsk={setAsk} wa={wa} bare onDone={thanks} offers={offers} packagesHref={packagesHref} />
        </div>
        <div className="mct">
          {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a>}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {c.email && <a href={`mailto:${c.email}`} style={{ overflowWrap: "anywhere" }}>{c.email}</a>}
          {c.address && <span style={{ whiteSpace: "pre-line" }}>{addressLines(c.address)}</span>}
          {c.hours && <span>{c.hours}</span>}
        </div>
      </section>
    );
  }

  if (page === "contact") {
    const areas = areasOf(c);
    return (
      <>
        <PageHead keys={keys} subKey="contactSub" />
        <section className="wrap" style={{ paddingTop: 50, paddingBottom: "clamp(70px,9vw,130px)" }}>
          <div className="ctg">
            <div style={{ background: "var(--card)", boxShadow: "0 30px 70px rgba(var(--sh),.16)", padding: "clamp(30px,5vw,56px) clamp(22px,4vw,56px)", textAlign: "center", borderTop: "4px solid var(--ac)" }} id="book">
              <BookForm slug={data.slug} preview={preview} packages={bookChoices(data)} kinds={data.content.events} ask={ask} setAsk={setAsk} wa={wa} bare onDone={thanks} offers={offers} packagesHref={packagesHref} />
            </div>
            <aside>
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="cap ol" style={{ display: "block", textAlign: "center", marginBottom: 34 }}>{w("waChat")}</a>}
              {c.phone && <><div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)" }}>{w("contactPhone")}</div><p style={{ margin: "4px 0 22px" }}><a className="ul" style={{ borderBottomWidth: 1 }} href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a></p></>}
              {c.email && <><div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)" }}>{w("contactEmail")}</div><p style={{ margin: "4px 0 22px", overflowWrap: "anywhere" }}><a className="ul" style={{ borderBottomWidth: 1 }} href={`mailto:${c.email}`}>{c.email}</a></p></>}
              {c.address && <><div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)" }}>{w("contactOffice")}</div><p style={{ margin: "4px 0 22px", whiteSpace: "pre-line" }}>{addressLines(c.address)}</p></>}
              {c.hours && <><div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)" }}>{w("contactHours")}</div><p style={{ margin: "4px 0 22px" }}>{c.hours}</p></>}
              {areas.length > 0 && <><div className="cap" style={{ fontSize: "calc(11px*var(--zm,1))", color: "var(--mut)" }}>{w("contactAreas")}</div><p style={{ margin: "4px 0 0" }}>{t([townOf(c), ...areas].filter(Boolean).join(", "))}</p></>}
            </aside>
          </div>
        </section>
      </>
    );
  }

  if (page === "stories") {
    const list = c.stories ?? [];
    const story = storyId ? list.find(x => x.id === storyId) : undefined;
    if (story) {
      return (
        <>
          <PageHead script={longDate(story.date, lang) || s("storyOne")} title={story.title} />
          <article className="wrap" style={{ paddingTop: 50, paddingBottom: "clamp(70px,9vw,130px)" }}>
            {story.cover && photos[story.cover] && <div className="stcov" style={{ maxWidth: 1080, margin: "0 auto 50px", aspectRatio: "16 / 9", overflow: "hidden" }}><Ph p={photos[story.cover]} alt={photoAlt(story.title, studio.name, undefined, lang)} eager crop={fitOf(c.crop, `story:${story.id}`, storyFrame(data.theme, "page"))} sizes="(max-width: 860px) 92vw, 1080px" style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>}
            <div className="art">{story.text.split(/\n+/).filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}</div>
            <div style={{ textAlign: "center", marginTop: 40 }}><Link href={L("/stories")} className="cap ul">{w("storiesAll")}</Link></div>
          </article>
          {cta}
        </>
      );
    }
    if (mono) return (
      <section className="wrap" style={{ paddingBottom: "clamp(70px,9vw,130px)" }}>
        <div className="mhd"><h1 className="cz" style={fit(s("storyTitle"))}>{w("storyTitle")}</h1></div>
        <MonoRows stories={list} photos={photos} crops={c.crop} L={L} />
        {list.length === 0 && <p>{w("soonStories")}</p>}
      </section>
    );
    return (
      <>
        <PageHead keys={keys} subKey="storySub" />
        <section className="wrap stg" style={{ paddingTop: 56, paddingBottom: "clamp(70px,9vw,130px)" }}>
          {list.map((x, i) => (
            <Link key={x.id} href={L(`/stories/${x.id}`)} className="stc" style={{ ["--i" as string]: Math.min(i, 8) }}>
              <div className="im"><StoryPic p={photos[x.cover ?? ""]} title={x.title} sizes="(max-width: 860px) 92vw, 33vw" crop={fitOf(c.crop, `story:${x.id}`, storyFrame(data.theme, "list"))} /></div>
              {x.date && <div className="cap" style={{ fontSize: "calc(10.5px*var(--zm,1))", color: "var(--mut)" }}>{t(longDate(x.date, lang))}</div>}
              <h2 className="pf" style={{ margin: "6px 0 8px", fontSize: 26, fontWeight: 400, lineHeight: 1.25 }}>{x.title}</h2>
              <p style={{ margin: 0 }}>{x.text.replace(/\s+/g, " ").slice(0, 130)}{x.text.length > 130 ? "…" : ""}</p>
            </Link>
          ))}
          {list.length === 0 && <p style={{ gridColumn: "1 / -1", textAlign: "center" }}>{w("soonStories")}</p>}
        </section>
      </>
    );
  }

  if (page === "thank-you" || page === "notfound") {
    const ok = page === "thank-you";
    return (
      <section className="wrap" style={{ textAlign: "center", paddingTop: "clamp(60px,9vw,120px)", paddingBottom: "clamp(90px,12vw,170px)" }}>
        {ok && (
          <svg width="84" height="84" viewBox="0 0 74 74" fill="none" aria-hidden="true" style={{ margin: "0 auto 22px", display: "block" }}>
            <circle className="okc" style={{ strokeDasharray: 230, strokeDashoffset: 230 }} cx="37" cy="37" r="36" stroke="var(--ac)" strokeWidth="1" /><path className="okc" d="M22 38l10 10 20-22" stroke="var(--ac)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {s(keys[0]) && <div className="sc" style={{ fontSize: "calc(clamp(44px, 5vw, 70px)*var(--zs,1))", lineHeight: 1 }}><span className="wr" style={{ animationDelay: ".1s" }}>{w(keys[0])}</span></div>}
        <h1 className="cz" style={{ margin: "4px 0 22px", fontSize: TITLE("clamp(36px, 5.4vw, 80px)"), lineHeight: 1.06, letterSpacing: ".06em", ...fit(s(keys[1])) }}><span className="wd"><span style={{ animationDelay: ".3s" }}>{w(keys[1])}</span></span></h1>
        <p style={{ margin: "0 auto 34px", maxWidth: 480 }}>
          {ok ? (preview ? "This is the preview, so nothing was sent. Visitors see this page after they send the form." : w("thanksText", { studio: studio.name }))
            : w("lostText")}
        </p>
        <div style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap" }}>
          {ok && wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="cap gold shine btn">{w("waChat")}</a>}
          <Link href={L("")} className="cap ol">{w("backHome")}</Link>
          {c.albums.length > 0 && <Link href={L("/portfolio")} className="cap ol">{w("seeAlbums")}</Link>}
        </div>
      </section>
    );
  }

  // Privacy and Terms: the studio's own words (Website → Terms & privacy), else plain words true for every studio site.
  const own = (page === "privacy" ? c.privacyText : c.termsText)?.trim();
  const blocks = parseLegal(own || standardLegal(page === "privacy" ? "privacy" : "terms", studio.name, lang));
  return (
    <>
      <PageHead keys={keys} />
      <section className="wrap lgl" style={{ maxWidth: 760, paddingTop: 50, paddingBottom: "clamp(70px,9vw,130px)" }}>
        {blocks.map((b, i) =>
          b.kind === "h" ? <h2 key={i} className="pf rv">{b.text}</h2>
          : b.kind === "ul" ? <ul key={i} className="rv">{b.items.map((t, k) => <li key={k}>{t}</li>)}</ul>
          : <p key={i} className="rv" style={{ whiteSpace: "pre-line" }}>{b.text}</p>)}
      </section>
    </>
  );
}
