"use client";

/** What to say when a change was asked for and no clear answer came: it may or may not have happened. */
import type { Answer } from "@/lib/saver";
import { saidNo } from "@/lib/open-send";

export const went = (r: Answer) => r.status >= 200 && r.status < 300;
/** The server's own words when it said no; otherwise what the page says. */
export const whyNot = (r: Answer, unknown: string) => saidNo(r.status) || r.status === 401 || r.status === 429 ? r.message || "That did not work. Try again." : unknown;
