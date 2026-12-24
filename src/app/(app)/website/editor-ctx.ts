"use client";
import { createContext, useContext } from "react";

/** What every settings screen can use: the place beside the page's title (Add button), and the short note at the bottom with Undo. */
export const EditorCtx = createContext<{ slot: HTMLElement | null; /** A note; with `undo` it offers to take the last change back */ say: (text: string, undo?: boolean) => void }>({ slot: null, say: () => {} });
export const useEditor = () => useContext(EditorCtx);
