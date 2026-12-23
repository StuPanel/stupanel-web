"use client";
/**
 * The words of the website for every part of it: the studio's own wording, Bangla or the usual English (site-words.ts).
 * Until the studio changes fonts or words everything comes out exactly as plain text, so nothing about the page moves.
 */
import { createContext, useContext, useMemo } from "react";
import { hasBangla } from "@/lib/site-fonts";
import { lookWide, typeOf, typeOn, type TypeView } from "@/lib/site-type";
import { KIND_BN, wordOf, type WordVars } from "@/lib/site-words";
import type { SiteData } from "./site-view";

/** A title's size: the look's, times the studio's, never wider than the page (--lw: its longest word, only when fonts or words were changed). */
export const TITLE = (size: string) => `min(calc(${size}*var(--zt,1)),calc((var(--cw,100vw - 56px))/var(--lw,.01)))`;

type Words = {
  lang?: string;
  /** A word of the website by its key; null when the studio left it out. */
  w: (key: string, vars?: WordVars) => React.ReactNode;
  /** The same as plain text (inside form boxes, tooltips). */
  s: (key: string, vars?: WordVars) => string;
  /** The studio's own text: Bangla letters are never spread apart or cut. `field` = where it is edited (preview). */
  t: (text: string, field?: string) => React.ReactNode;
  /** An event's name or tag: the usual ones (Holud, Wedding…) in Bangla on a Bangla website. */
  k: (text: string) => string;
  /** Keeps a title's longest word inside the page. */
  fit: (text: string) => React.CSSProperties;
  type: TypeView | null;
};
const plain: Words = { w: (k, v) => wordOf({}, k, v), s: (k, v) => wordOf({}, k, v), t: x => x, k: x => x, fit: () => ({}), type: null };
const Ctx = createContext<Words>(plain);
export const useWords = () => useContext(Ctx);

/** `edit`: inside the editor's preview while its Words tab is open; every text can be pressed to change it. */
export function useWordsOf(data: SiteData, edit?: boolean): Words {
  const { content: c, theme, fonts: own } = data;
  return useMemo(() => {
    const on = typeOn(c), type = typeOf(theme, c, own), usual = lookWide(theme, c.style);
    const wrap = (text: string, key?: string): React.ReactNode => {
      const bn = on && hasBangla(text);
      if (!text || (!bn && !(edit && key))) return text;
      return <span className={[bn ? "bnw" : "", edit && key ? "edw" : ""].filter(Boolean).join(" ")} data-w={edit ? key : undefined}>{text}</span>;
    };
    return {
      lang: c.lang, type,
      w: (k, v) => wrap(wordOf(c, k, v), k) || null,
      s: (k, v) => wordOf(c, k, v),
      t: (text, field) => wrap(text, field && (field.startsWith("w:") ? field.slice(2) : `c:${field}`)),
      k: text => (c.lang === "bn" && KIND_BN[text]) || text,
      fit: text => {
        const wide = Math.max(1, ...text.split(/\s+/).filter(Boolean).map(type?.wide ?? usual));
        // A look as it came: only a word too long for the narrow place beside the photo ("Photographed") is set smaller.
        if (!type && wide <= 7) return {};
        return { ["--lw" as string]: String(Math.round(wide * 106) / 100) };
      },
    };
  }, [c, theme, own, edit]);
}
export const WordsProvider = Ctx.Provider;
