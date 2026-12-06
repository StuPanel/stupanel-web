"use client";

import { MusicLibrary } from "@/components/music/music-library";
import { ClientOnlyMusic } from "@/components/music/client-only-music";

/** Music Library (studio side). */
export default function MusicLibraryPage() {
  return <MusicLibrary afterHeader={<ClientOnlyMusic />} />;
}
