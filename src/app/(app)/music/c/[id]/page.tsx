"use client";

/** Old address of a client-only music selection: it now opens on the Music Selection page (7-DEC-2026). */
import { use, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ClientOnlyMusicOld({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  useEffect(() => { router.replace(`/music-selection/${id}`); }, [id, router]);
  return <div className="sp-skel h-40 rounded-[22px]" />;
}
