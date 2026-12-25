import { AlbumOpening } from "@/components/public/album-opening";

/** A Face Search link opens straight into its dark welcome, not the app's light loading screen. */
export default function Loading() {
  return <AlbumOpening solid text="Opening your photos" />;
}
