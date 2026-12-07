"use client";

/** One music selection: a program's (by the program's id) or a client-only one (by its own id). */
import { use } from "react";
import { SelectionWorkspace } from "@/components/music/selection-workspace";

export default function MusicSelectionOne({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SelectionWorkspace id={id} />;
}
