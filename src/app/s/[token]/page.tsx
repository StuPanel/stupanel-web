"use client";

/**
 * Direct link to choose album photos — no access code. The same chooser as the client
 * portal, so whatever is chosen or sent here shows in the portal too (and the other way round).
 * The link opens only this one selection.
 */
import { LinkFailed } from "@/components/public/link-failed";
import { use, useCallback, useMemo, useState } from "react";
import { LayoutGrid, Link2Off } from "lucide-react";
import { useBrandColor, useStudioLook } from "@/lib/use-studio-look";
import { linkPhotoApi } from "@/lib/select-api";
import type { ClientGallery } from "@/lib/photos";
import { Chooser } from "@/app/portal/[token]/_components/portal-photos";
import { PortalLink, type LinkBrand } from "@/components/public/portal-link";
import { PublicMessage } from "@/components/public/public-shell";

export default function PhotoLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const api = useMemo(() => linkPhotoApi(token), [token]);
  const [brand, setBrand] = useState<LinkBrand | null>(null);
  const loaded = useCallback((g: ClientGallery) => setBrand((g as ClientGallery & { brand?: LinkBrand }).brand ?? null), []);
  const accent = useBrandColor();
  // The link page takes the studio's look once its data is here (the hidden mark turns the theme colours on).
  useStudioLook(brand ? brand.backdrop ?? null : undefined);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  if (failed) return <LinkFailed kind="selection" token={token}><PublicMessage icon={Link2Off} tone="red" title="This link is not working" text="Please ask the studio for a new one." /></LinkFailed>;
  return (<>
    <span className="sp-shell hidden" aria-hidden="true" />
    <Chooser api={api} brand={accent} onLoaded={loaded} onFailed={fail}
      failText="This link is not working. Please ask the studio for a new one."
      after={brand?.portalUrl ? <PortalLink url={brand.portalUrl} icon={LayoutGrid} /> : null} />
  </>);
}
