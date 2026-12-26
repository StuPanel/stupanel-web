import { SitePlain } from "@/components/site/site-plain";

/** No website at this address (a visitor sees this, never someone who works in StuPanel). */
export default function SiteNotHere() {
  return <SitePlain title="This website isn't here" text="Please check the address. The studio may have changed it." />;
}
